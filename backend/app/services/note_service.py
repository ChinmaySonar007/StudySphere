import json
import logging
import os
import re
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services.mindmap_service import (
    _extract_document_title,
    _load_ordered_passages,
    sanitize_document_text,
)
from app.services.rag_service import (
    call_gemini_api,
    call_grok_api,
    clean_chunk_text,
)

logger = logging.getLogger(__name__)


def _extract_heading_title(markdown_text: str, fallback: str) -> str:
    for line in (markdown_text or "").splitlines():
        trimmed = line.strip()
        if trimmed.startswith("# ") and len(trimmed) > 3:
            return trimmed[2:].strip()
    return fallback


def _build_structured_fallback_note(subject_title: str, passages: list[dict]) -> str:
    """
    Constructs a clean 5-section Academic Briefing Note directly from sanitized
    course material when an external LLM key is unavailable.
    """
    prose_items: list[tuple[str, str]] = []  # (sentence, citation)
    metric_items: list[tuple[str, str]] = []
    pillar_items: list[tuple[str, str, str]] = []  # (term, explanation, citation)
    seen = set()

    for p in passages:
        cit = f"p. {p['page']}"
        clean_raw = sanitize_document_text(p.get("raw") or p.get("text") or "")
        for sent in re.split(r"(?<=[.!?])\s+", clean_chunk_text(clean_raw)):
            s = sent.strip()
            if len(s) < 30 or s in seen:
                continue
            seen.add(s)
            prose_items.append((s, cit))

            if re.search(r"\b\d+(?:\.\d+)?\s*(?:%|ms|km|m|kg|GB|MB)\b|[<>≤≥=]", s):
                metric_items.append((s, cit))

            if ":" in s[:55]:
                term, desc = s.split(":", 1)
                term = term.strip().rstrip(":,-")
                desc = desc.strip()
                if 2 <= len(term) <= 50 and len(desc) >= 20:
                    pillar_items.append((term, desc, cit))

    if not prose_items:
        return (
            f"# {subject_title}\n"
            "*Structured study guide grounded in your uploaded material.*\n\n"
            "## 1. Executive Summary & Core Foundations\n"
            "No indexed text passages were found for this source. Verify that the document has finished indexing.\n"
        )

    exec_lines = " ".join([f"{s} [{cit}]" for s, cit in prose_items[:3]])

    pillars_md = ""
    if pillar_items:
        for term, desc, cit in pillar_items[:4]:
            pillars_md += f"### {term}\n**{term}:** {desc} [{cit}]\n\n"
    else:
        for idx, (s, cit) in enumerate(prose_items[3:6]):
            pillars_md += f"### Core Mechanism {idx + 1}\n{s} [{cit}]\n\n"

    matrix_rows = ""
    source_for_matrix = pillar_items[:4] if pillar_items else [
        (s.split()[0], s, cit) for s, cit in prose_items[:3]
    ]
    for term, desc, cit in source_for_matrix:
        short_desc = desc[:95] + ("..." if len(desc) > 95 else "")
        matrix_rows += f"| **{term}** | {short_desc} | [{cit}] |\n"

    cheatsheet_md = "\n".join(
        [f"- {s} [{cit}]" for s, cit in (metric_items[:5] if metric_items else prose_items[:4])]
    )

    return (
        f"# {subject_title}\n"
        f"*A structured academic briefing guide synthesizing core mechanisms, quantities, and exam distinctions.*\n\n"
        "## 1. Executive Summary & Core Foundations\n"
        f"{exec_lines}\n\n"
        "## 2. Key Pillars & Thematic Deep-Dive\n"
        f"{pillars_md.strip()}\n\n"
        "## 3. Comparative Synthesis Matrix\n"
        "| Concept / Mechanism | Key Function & Scope | Source |\n"
        "| :--- | :--- | :--- |\n"
        f"{matrix_rows.strip()}\n\n"
        "## 4. Key Invariants, Quantities & Formula Cheatsheet\n"
        f"{cheatsheet_md}\n\n"
        "## 5. Exam Watchouts & Misconceptions\n"
        "> 💡 **Exam Tip:** Pay close attention to exact boundary conditions, percentages, and process distinctions across mechanisms rather than memorizing surface labels.\n"
    )


def generate_briefing_note(
    db: Session,
    user_id: int,
    document_id: int,
    topic: str | None = None,
) -> tuple[str, str]:
    """
    Generates a 5-section NotebookLM-style Academic Revision Guide (Briefing Note)
    with [p. X] citations and zero test/checklist metadata leakage.
    """
    passages, doc_label = _load_ordered_passages(db, user_id, document_id, topic)

    filename_fallback = (
        doc_label.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        if doc_label
        else "Academic Revision Guide"
    )
    subject_title = _extract_document_title(passages, filename_fallback)

    # Load user academic level if available
    academic_level = ""
    try:
        from app.models.user import User
        user_obj = db.query(User).filter(User.id == user_id).first()
        if user_obj:
            academic_level = getattr(user_obj, "academic_level", "") or ""
    except Exception:
        pass

    context_parts = []
    total_chars = 0
    for p in passages:
        block = f"[Page {p['page']}]:\n{p['raw']}"
        if total_chars + len(block) > 14000 and context_parts:
            break
        context_parts.append(block)
        total_chars += len(block)

    context_block = "\n\n".join(context_parts)

    generated_md = ""
    if context_block:
        prompt = (
            "You are an expert academic curriculum designer and pedagogical specialist for StudySphere AI, modeled after Google NotebookLM.\n"
            "Your task is to transform the provided document into a comprehensive, publication-grade Academic Revision Guide (Briefing Note).\n\n"
            "### CRITICAL STRUCTURAL & CONTENT RULES:\n\n"
            "1. SUBJECT SYNTHESIS & METADATA FILTERING (MANDATORY):\n"
            "   - Focus 100% on the core academic concepts, theories, quantitative figures, mechanisms, and relationships.\n"
            "   - NEVER output, recite, or summarize evaluation prompts, self-assessment checklists, test rubrics, or document headers (e.g., ignore \"Verification & Testing Prompts\", \"Test 1...\", \"Page X of Y\").\n"
            "   - Never use generic filler titles like \"Summary of Document\" or \"Key Concepts\".\n\n"
            "2. GROUNDING & SOURCE CITATIONS:\n"
            "   - Every major definition, formula, metric, or comparative insight MUST include a bracketed citation tag showing the page number, e.g., [p. 1] or [p. 2].\n"
            "   - Do not fabricate figures or extrapolate outside the provided source material.\n\n"
            "3. REQUIRED NOTEBOOKLM BRIEFING ARCHITECTURE:\n"
            "Organize the generated notes strictly using these 5 sections:\n\n"
            "# [Actual Topic Title]\n"
            "*Brief 1-sentence subtitle describing the core thesis of the document.*\n\n"
            "## 1. Executive Summary & Core Foundations\n"
            "- 2-to-3 dense paragraphs synthesizing the central problem, mechanisms, and significance [p. X].\n\n"
            "## 2. Key Pillars & Thematic Deep-Dive\n"
            "- Break down each primary mechanism or concept with its own ### H3 subsection.\n"
            "- Bold key terms, formulas, and exact metrics.\n"
            "- Explain both the \"how\" and the \"why\".\n\n"
            "## 3. Comparative Synthesis Matrix\n"
            "- Format a multi-column Markdown comparison table contrasting key components, algorithms, or phases.\n\n"
            "## 4. Key Invariants, Quantities & Formula Cheatsheet\n"
            "- A bulleted reference list of exact numbers, thresholds, and mathematical invariants with explanations.\n\n"
            "## 5. Exam Watchouts & Misconceptions\n"
            "- Highlight 2-3 common pitfalls or distinctions using callout blocks (> 💡 **Exam Tip:** ...).\n\n"
            f"{f'TARGET ACADEMIC LEVEL: {academic_level}' if academic_level else ''}\n"
            f"TOPIC FOCUS: {topic or subject_title}\n\n"
            f"DOCUMENT CONTENT:\n\"\"\"\n{context_block}\n\"\"\"\n"
        )

        grok_key = (
            getattr(settings, "GROK_API_KEY", "")
            or getattr(settings, "XAI_API_KEY", "")
            or os.getenv("GROK_API_KEY", "")
            or os.getenv("XAI_API_KEY", "")
        )
        gemini_key = (
            getattr(settings, "GOOGLE_API_KEY", "")
            or os.getenv("GOOGLE_API_KEY", "")
            or os.getenv("GEMINI_API_KEY", "")
        )
        if gemini_key and gemini_key.startswith("xai-"):
            grok_key = gemini_key
            gemini_key = ""

        if grok_key:
            generated_md = call_grok_api(api_key=grok_key, prompt=prompt)
        if not generated_md and gemini_key:
            generated_md = call_gemini_api(api_key=gemini_key, prompt=prompt)

    if not generated_md or "## 1." not in generated_md:
        generated_md = _build_structured_fallback_note(
            topic or subject_title,
            passages,
        )

    final_title = _extract_heading_title(generated_md, topic or subject_title)
    return final_title, generated_md
