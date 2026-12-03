import json
import logging
import os
import re
import urllib.parse
import urllib.request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.crud.document import get_document
from app.services.document_loader import load_document
from app.services.rag_service import (
    call_gemini_api,
    call_grok_api,
    clean_chunk_text,
)
from app.services.vector_store import get_vectorstore

logger = logging.getLogger(__name__)


BRANCH_COLORS = [
    {"solid": "#4f46e5", "border": "#6366f1", "soft": "#eef2ff", "name": "indigo"},
    {"solid": "#059669", "border": "#10b981", "soft": "#ecfdf5", "name": "emerald"},
    {"solid": "#d97706", "border": "#f59e0b", "soft": "#fffbeb", "name": "amber"},
    {"solid": "#0284c7", "border": "#0ea5e9", "soft": "#f0f9ff", "name": "sky"},
    {"solid": "#e11d48", "border": "#f43f5e", "soft": "#fff1f2", "name": "rose"},
]

_SECTION_CUTOFF_RE = re.compile(
    r"(?im)^(?:#+\s*)?(?:\d+\.\s*)?(?:verification\s*(?:&|and)?\s*testing\s*prompts?|"
    r"self[- ]assessment\s*(?:checklist|evaluation)?|evaluation\s*prompts?|"
    r"testing\s*prompts?|benchmark\s*instructions?).*$"
)

_META_LINE_RE = re.compile(
    r"(?i)(?:verification\s*(?:&|and)?\s*testing|self[- ]assessment|evaluation\s*checklist|"
    r"test\s*\d+\s*[\(:]|prompt\s*\d+\s*[\(:]|click\s+['\"]|generate\s+(?:quiz|mindmap|flashcard)|"
    r"expected\s+output|page\s+\d+\s+of\s+\d+|benchmark\s+document|when\s+you\s+upload\s+this)"
)


def sanitize_document_text(raw_text: str) -> str:
    """
    Strips peripheral testing sections, self-assessment checklists, and prompt lines
    so the mind map generator never mistakes evaluation instructions for course concepts.
    """
    if not raw_text:
        return ""

    # If a trailing verification/testing section begins, drop everything from that heading onward
    cutoff_match = _SECTION_CUTOFF_RE.search(raw_text)
    text = raw_text[: cutoff_match.start()] if cutoff_match else raw_text

    kept_lines = []
    for line in text.splitlines():
        if _META_LINE_RE.search(line):
            continue
        kept_lines.append(line)

    cleaned = "\n".join(kept_lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned


def _extract_json_object(raw_text: str) -> dict | None:
    if not raw_text:
        return None
    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    match = re.search(r"\{[\s\S]*\}", cleaned)
    if not match:
        return None
    try:
        parsed = json.loads(match.group(0))
        if isinstance(parsed, dict):
            return parsed
    except Exception as err:
        logger.warning(f"Mindmap JSON parse error: {err}")
    return None


def _call_gemini_json(api_key: str, prompt: str) -> str:
    """Calls Gemini with JSON responseMimeType enabled for strict structured mind map output."""
    for model_name in ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"]:
        try:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model_name}:generateContent?key={urllib.parse.quote(api_key)}"
            )
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.2,
                },
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                result_json = json.loads(resp.read().decode("utf-8"))
                candidates = result_json.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts and "text" in parts[0]:
                        return parts[0]["text"]
        except Exception as err:
            logger.warning(f"Gemini JSON mindmap call failed ({model_name}): {err}")
    return call_gemini_api(api_key=api_key, prompt=prompt)


def _extract_document_title(raw_passages: list[dict], fallback_title: str) -> str:
    """
    Extracts the central academic subject title from the opening lines of Page 1,
    skipping section numbers, metadata, and testing/evaluation headers.
    """
    for p in raw_passages[:2]:
        raw = p.get("raw", "") or p.get("text", "")
        for line in raw.splitlines():
            clean = re.sub(r"^#+\s*", "", line).strip()
            clean = re.sub(r"^\d+\.\s+", "", clean).strip()
            if not clean or len(clean) < 6 or len(clean) > 80:
                continue
            if _META_LINE_RE.search(clean):
                continue
            if re.match(r"^(page\s+\d+|table\s+of\s+contents|abstract|introduction)\b", clean, re.I):
                continue
            if not clean.endswith("."):
                return clean
    return fallback_title


def _to_concise_label(text: str, max_words: int = 5, max_chars: int = 38) -> str:
    if not text:
        return "Concept"
    cleaned = re.sub(r"\s+", " ", text).strip().strip(".,;:-")
    if ":" in cleaned and len(cleaned.split(":", 1)[0].split()) <= max_words:
        cleaned = cleaned.split(":", 1)[0].strip()

    words = cleaned.split()
    if len(words) <= max_words and len(cleaned) <= max_chars:
        return cleaned

    selected = []
    char_count = 0
    for w in words[:max_words]:
        next_len = char_count + len(w) + (1 if selected else 0)
        if next_len > max_chars and selected:
            break
        selected.append(w)
        char_count = next_len
    return " ".join(selected).rstrip(",;:-") or words[0][:max_chars]


def _extract_concept_anchor(sentence: str) -> str:
    s = sentence.strip()
    if ":" in s[:60]:
        head = s.split(":", 1)[0].strip()
        if 1 <= len(head.split()) <= 5:
            return _to_concise_label(head)

    named_match = re.search(
        r"\b([A-Z][A-Za-z0-9/-]+(?:\s+[A-Z][A-Za-z0-9/-]+){0,3}(?:\s*\([^)]{2,18}\))?)\b",
        s,
    )
    if named_match:
        candidate = named_match.group(1).strip()
        if len(candidate.split()) >= 2 or len(candidate) >= 4:
            return _to_concise_label(candidate)

    trimmed = re.sub(
        r"^(unlike|however|in|when|while|because|although|for|the|a|an)\s+[^,]+,\s*",
        "",
        s,
        flags=re.IGNORECASE,
    )
    return _to_concise_label(trimmed)


def _build_content_fallback_tree(topic_hint: str, passages: list[dict]) -> dict:
    """
    Builds a sanitized fallback mind map from primary educational sentences only.
    """
    extracted: list[tuple[str, str, str]] = []
    seen = set()

    for p in passages:
        page_label = f"p. {p['page']}"
        clean_raw = sanitize_document_text(p.get("raw") or p.get("text") or "")
        for sent in re.split(r"(?<=[.!?])\s+", clean_chunk_text(clean_raw)):
            s = sent.strip()
            if len(s) < 30 or _META_LINE_RE.search(s) or s in seen:
                continue
            seen.add(s)
            label = _extract_concept_anchor(s)
            extracted.append((label, s, page_label))

    if not extracted:
        return {
            "title": topic_hint,
            "root": {
                "id": "root",
                "label": topic_hint,
                "details": f"Core overview of {topic_hint}.",
                "citation": "p. 1",
                "children": [
                    {
                        "id": "empty-1",
                        "label": "No Indexed Concepts",
                        "details": "Upload and index a document to extract concepts and citations.",
                        "citation": "p. 1",
                    }
                ],
            },
        }

    pillars = []
    chunk_size = max(1, (len(extracted[:9]) + 2) // 3)
    for idx in range(0, min(len(extracted), 9), chunk_size):
        group = extracted[idx : idx + chunk_size]
        pillar_label = group[0][0]
        children = [
            {
                "id": f"c-{idx}-{j}",
                "label": item[0],
                "details": item[1],
                "citation": item[2],
            }
            for j, item in enumerate(group)
        ]
        pillars.append(
            {
                "id": f"p-{idx}",
                "label": pillar_label,
                "details": group[0][1],
                "citation": group[0][2],
                "children": children,
            }
        )

    return {
        "title": topic_hint,
        "root": {
            "id": "root",
            "label": topic_hint,
            "details": f"Primary concepts and mechanisms covered in {topic_hint}.",
            "citation": "p. 1",
            "children": pillars,
        },
    }


def _tree_to_reactflow(
    tree_data: dict,
    document_id: int | None = None,
    document_name: str | None = None,
) -> tuple[str, list[dict], list[dict]]:
    if "root" not in tree_data and "branches" in tree_data:
        tree_data = {
            "title": tree_data.get("central_topic", "Study Concept Map"),
            "root": {
                "id": "root",
                "label": tree_data.get("central_topic", "Study Concept Map"),
                "children": [
                    {
                        "id": f"b-{i}",
                        "label": b.get("name", f"Topic {i+1}"),
                        "children": [
                            {"id": f"s-{i}-{j}", "label": s}
                            for j, s in enumerate(b.get("subtopics", []))
                        ],
                    }
                    for i, b in enumerate(tree_data.get("branches", []))
                ],
            },
        }

    root = tree_data.get("root", {})
    title = (tree_data.get("title") or root.get("label") or "Concept Map").strip()

    nodes: list[dict] = []
    edges: list[dict] = []

    X_STEP = 310
    Y_SLOT = 82

    def count_leaves(node: dict) -> int:
        children = node.get("children") or []
        if not children:
            return 1
        return sum(count_leaves(ch) for ch in children)

    seen_ids: set[str] = set()

    def unique_id(raw_id: str | None, prefix: str) -> str:
        base = re.sub(r"[^a-zA-Z0-9_-]", "-", str(raw_id or prefix)).strip("-") or prefix
        candidate = base
        suffix = 1
        while candidate in seen_ids:
            candidate = f"{base}-{suffix}"
            suffix += 1
        seen_ids.add(candidate)
        return candidate

    def layout_node(
        node: dict,
        level: int,
        y_start: float,
        parent_id: str | None,
        branch_idx: int,
    ) -> float:
        leaves = count_leaves(node)
        total_height = leaves * Y_SLOT
        center_y = y_start + (total_height / 2.0) - 24
        x_pos = level * X_STEP

        nid = unique_id(node.get("id"), f"n-{level}")
        raw_label = str(node.get("label") or "Concept").strip()
        raw_details = str(node.get("details") or node.get("description") or "").strip()

        if level == 0:
            label = raw_label
        else:
            label = _to_concise_label(raw_label, max_words=5, max_chars=38)
            if not raw_details and raw_label != label:
                raw_details = raw_label

        citation = str(node.get("citation") or "").strip()
        category = str(node.get("category") or "").strip()
        palette = BRANCH_COLORS[branch_idx % len(BRANCH_COLORS)]

        if level == 0:
            style = {
                "backgroundColor": "#1e1b4b",
                "color": "#ffffff",
                "fontWeight": "800",
                "fontSize": "15px",
                "borderRadius": "16px",
                "padding": "14px 20px",
                "border": "2px solid #4338ca",
                "boxShadow": "0 12px 24px -6px rgba(30, 27, 75, 0.35)",
                "width": 235,
                "textAlign": "center",
            }
        elif level == 1:
            style = {
                "backgroundColor": palette["solid"],
                "color": "#ffffff",
                "fontWeight": "700",
                "fontSize": "13px",
                "borderRadius": "12px",
                "padding": "10px 16px",
                "border": f"2px solid {palette['border']}",
                "boxShadow": "0 6px 14px -4px rgba(15, 23, 42, 0.18)",
                "width": 225,
            }
        elif level == 2:
            style = {
                "backgroundColor": "#ffffff",
                "color": "#0f172a",
                "fontWeight": "600",
                "fontSize": "12px",
                "borderRadius": "10px",
                "padding": "9px 14px",
                "border": f"2px solid {palette['border']}",
                "boxShadow": "0 2px 8px rgba(15, 23, 42, 0.06)",
                "width": 225,
            }
        else:
            style = {
                "backgroundColor": palette["soft"],
                "color": "#1e293b",
                "fontWeight": "600",
                "fontSize": "12px",
                "borderRadius": "10px",
                "padding": "8px 13px",
                "border": f"1.5px solid {palette['border']}",
                "width": 225,
            }

        node_obj = {
            "id": nid,
            "data": {
                "label": label,
                "details": raw_details,
                "citation": citation,
                "category": category,
                "level": level,
                "parent_id": parent_id,
                "branch_color": palette["solid"],
                "document_id": document_id,
                "subtitle": document_name if level == 0 else None,
            },
            "position": {"x": round(x_pos, 1), "y": round(center_y, 1)},
            "sourcePosition": "right",
            "targetPosition": "left",
            "style": style,
        }
        if level == 0:
            node_obj["type"] = "input"

        nodes.append(node_obj)

        if parent_id:
            edges.append(
                {
                    "id": f"e-{parent_id}-{nid}",
                    "source": parent_id,
                    "target": nid,
                    "type": "default",
                    "animated": level == 1,
                    "style": {
                        "stroke": palette["border"],
                        "strokeWidth": 2.5 if level == 1 else 1.8,
                    },
                }
            )

        cursor_y = y_start
        for child_idx, child in enumerate(node.get("children") or []):
            child_branch_idx = child_idx if level == 0 else branch_idx
            child_leaves = count_leaves(child)
            layout_node(child, level + 1, cursor_y, nid, child_branch_idx)
            cursor_y += child_leaves * Y_SLOT

        return total_height

    layout_node(root, 0, 20.0, None, 0)
    return title, nodes, edges


def _load_ordered_passages(
    db: Session,
    user_id: int,
    document_id: int | None,
    topic: str | None,
) -> tuple[list[dict], str | None]:
    """
    Loads pages in natural reading order (Page 1 first!) directly from the uploaded file
    when available, so the introduction and central thesis are always prioritized over
    trailing test sections. Falls back to ChromaDB similarity search otherwise.
    """
    doc_label = None
    passages: list[dict] = []

    if document_id is not None:
        doc_obj = get_document(db, document_id)
        if doc_obj:
            doc_label = doc_obj.original_filename
            file_path = os.path.join(settings.UPLOAD_DIR, doc_obj.filename)
            if os.path.exists(file_path):
                try:
                    loaded_docs = load_document(file_path)
                    for idx, ld in enumerate(loaded_docs):
                        raw = ld.page_content or ""
                        sanitized = sanitize_document_text(raw)
                        if not sanitized:
                            continue
                        raw_page = ld.metadata.get("page", ld.metadata.get("page_number", idx + 1))
                        # PyPDFLoader uses 0-based page numbers
                        page_num = (raw_page + 1) if isinstance(raw_page, int) and "page" in ld.metadata else raw_page
                        passages.append(
                            {
                                "page": page_num,
                                "raw": sanitized,
                                "text": clean_chunk_text(sanitized),
                            }
                        )
                except Exception as load_err:
                    logger.warning(f"Ordered document load failed, falling back to vector search: {load_err}")

    if not passages:
        vectorstore = get_vectorstore()
        query_text = topic or "introduction overview primary concepts definitions architecture"
        try:
            docs = (
                vectorstore.similarity_search(query_text, k=10, filter={"document_id": str(document_id)})
                if document_id is not None
                else vectorstore.similarity_search(query_text, k=10, filter={"user_id": str(user_id)})
            )
        except Exception as err:
            logger.warning(f"Mindmap vector search failed: {err}")
            docs = []

        seen_text = set()
        for idx, d in enumerate(docs):
            page = d.metadata.get("page", d.metadata.get("page_number", idx + 1))
            sanitized = sanitize_document_text(d.page_content or "")
            cleaned = clean_chunk_text(sanitized)
            if cleaned and cleaned not in seen_text:
                seen_text.add(cleaned)
                passages.append({"page": page, "raw": sanitized, "text": cleaned})

    return passages, doc_label


def generate_mindmap_graph(
    db: Session,
    user_id: int,
    document_id: int | None = None,
    topic: str | None = None,
) -> tuple[str, dict]:
    """
    Sanitizes the document (stripping test checklists & prompts), prioritizes Page 1+,
    and prompts the LLM with JSON mode for a NotebookLM-style hierarchical mind map.
    """
    passages, doc_label = _load_ordered_passages(db, user_id, document_id, topic)

    filename_fallback = (
        doc_label.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        if doc_label
        else "Study Concept Map"
    )
    topic_hint = topic or _extract_document_title(passages, filename_fallback)

    tree_data = None
    if passages:
        # Feed ordered pages up to ~12,000 chars so Page 1 & core sections anchor the root theme
        context_parts = []
        total_chars = 0
        for p in passages:
            block = f"[Page {p['page']}]:\n{p['raw']}"
            if total_chars + len(block) > 12000 and context_parts:
                break
            context_parts.append(block)
            total_chars += len(block)

        context_block = "\n\n".join(context_parts)

        prompt = (
            "You are an expert curriculum designer and academic knowledge graph architect for StudySphere AI, modeled directly after Google NotebookLM.\n"
            "Your task is to analyze the document and construct an organic, comprehensive, and conceptually deep mind map.\n\n"
            "### CRITICAL CONTENT FILTERING RULES:\n"
            "1. IDENTIFY THE CENTRAL SUBJECT:\n"
            "   - Identify the primary academic topic of the entire document (e.g., \"The Hydrologic (Water) Cycle\", \"Distributed Consensus & Fault Tolerance\").\n"
            "   - The Root Node MUST be the central academic topic. NEVER make a section number, filename, assignment instruction, or testing checklist the root node.\n"
            "2. FILTER OUT BENCHMARK & TESTING METADATA (MANDATORY):\n"
            "   - NEVER include test prompts, self-assessment checklists, \"Prompt 1/2/3\", or benchmark rubrics as nodes in the mind map. Focus 100% on the scientific or academic subject matter.\n"
            "3. HIERARCHICAL STRUCTURE (3 TO 4 LEVELS DEEP):\n"
            "   - Level 0 (Root): The Global Subject Title\n"
            "   - Level 1 (Branches): 3 to 4 Primary Pillars/Themes\n"
            "   - Level 2 (Sub-branches): Specific mechanisms, laws, reservoirs, or protocols\n"
            "   - Level 3 (Leaf Nodes where helpful): Exact figures, key rules, or examples\n"
            "4. NODE LABEL CONCISENESS:\n"
            "   - \"label\": 2 to 5 words max (clean and readable on canvas).\n"
            "   - \"details\": 1 to 2 clear sentences explaining the concept for the side inspection drawer.\n"
            "   - \"citation\": Page number (e.g., \"p. 1\", \"p. 2\").\n\n"
            "Return ONLY a valid JSON object matching this schema:\n"
            "{\n"
            '  "title": "Academic Subject Title",\n'
            '  "root": {\n'
            '    "id": "root",\n'
            '    "label": "Academic Subject Title",\n'
            '    "category": "core",\n'
            '    "details": "1-2 sentence overview of the entire subject.",\n'
            '    "citation": "p. 1",\n'
            '    "children": [\n'
            "      {\n"
            '        "id": "branch-1",\n'
            '        "label": "Primary Pillar Name",\n'
            '        "category": "pillar",\n'
            '        "details": "1-2 sentence explanation of this thematic pillar.",\n'
            '        "citation": "p. 1",\n'
            '        "children": [\n'
            "          {\n"
            '            "id": "concept-1",\n'
            '            "label": "Specific Concept Name",\n'
            '            "details": "Grounded 1-2 sentence explanation with exact figures or mechanisms.",\n'
            '            "citation": "p. 1"\n'
            "          }\n"
            "        ]\n"
            "      }\n"
            "    ]\n"
            "  }\n"
            "}\n\n"
            f"TOPIC HINT: {topic or 'Extract the primary academic subject from Page 1 and the core body'}\n"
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

        raw_llm = ""
        if grok_key:
            raw_llm = call_grok_api(api_key=grok_key, prompt=prompt)
        if not raw_llm and gemini_key:
            raw_llm = _call_gemini_json(api_key=gemini_key, prompt=prompt)

        parsed = _extract_json_object(raw_llm)
        if parsed and ("root" in parsed or "branches" in parsed):
            tree_data = parsed

    if not tree_data:
        tree_data = _build_content_fallback_tree(topic_hint, passages)

    title, nodes, edges = _tree_to_reactflow(
        tree_data,
        document_id=document_id,
        document_name=doc_label,
    )
    return title, {"nodes": nodes, "edges": edges}
