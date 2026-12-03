import json
import logging
import os
import re
from sqlalchemy.orm import Session

from app.core.config import settings
from app.schemas.quiz import QuizQuestionBase
from app.services.mindmap_service import (
    _call_gemini_json,
    _extract_document_title,
    _load_ordered_passages,
    sanitize_document_text,
)
from app.services.rag_service import call_grok_api, clean_chunk_text

logger = logging.getLogger(__name__)


_BANNED_OPTION_RE = re.compile(
    r"(?i)(none of the above|all of the above|alternative interpretation|unrelated concept|not supported by text)"
)


def _strip_markdown(text: str) -> str:
    s = re.sub(r"^#+\s*", "", text or "").strip()
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def _parse_quiz_payload(raw_text: str) -> tuple[str | None, list[QuizQuestionBase]]:
    """Parses either {quiz_title, questions: [...]} OR [...] JSON arrays."""
    if not raw_text:
        return None, []

    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    parsed_obj = None
    try:
        parsed_obj = json.loads(cleaned)
    except Exception:
        obj_match = re.search(r"\{[\s\S]*\}", cleaned)
        arr_match = re.search(r"\[[\s\S]*\]", cleaned)
        for m in (obj_match, arr_match):
            if m:
                try:
                    parsed_obj = json.loads(m.group(0))
                    break
                except Exception:
                    continue

    quiz_title = None
    raw_questions = []
    if isinstance(parsed_obj, dict):
        quiz_title = parsed_obj.get("quiz_title") or parsed_obj.get("title")
        raw_questions = parsed_obj.get("questions") or []
    elif isinstance(parsed_obj, list):
        raw_questions = parsed_obj

    questions: list[QuizQuestionBase] = []
    for item in raw_questions:
        if not isinstance(item, dict):
            continue
        q_text = _strip_markdown(str(item.get("question", "")))
        if not q_text or "###" in q_text or len(q_text) < 12:
            continue

        opts = [_strip_markdown(str(o)) for o in (item.get("options") or []) if str(o).strip()]
        if len(opts) < 4 or any(_BANNED_OPTION_RE.search(o) for o in opts):
            continue
        opts = opts[:4]

        correct_answer = ""
        if "correct_answer_index" in item and isinstance(item["correct_answer_index"], int):
            idx = item["correct_answer_index"]
            if 0 <= idx < len(opts):
                correct_answer = opts[idx]

        if not correct_answer:
            raw_corr = _strip_markdown(str(item.get("correct_answer", "")))
            if raw_corr in opts:
                correct_answer = raw_corr
            else:
                # Match by prefix letter (e.g. "B" or "B)")
                letter_m = re.match(r"^([A-D])\b", raw_corr, re.IGNORECASE)
                if letter_m:
                    idx = ord(letter_m.group(1).upper()) - ord("A")
                    if 0 <= idx < len(opts):
                        correct_answer = opts[idx]
            if not correct_answer:
                correct_answer = opts[0]

        explanation = _strip_markdown(str(item.get("explanation", ""))) or "Grounded directly in the source material."
        citation = str(item.get("citation", "")).strip() or "p. 1"

        questions.append(
            QuizQuestionBase(
                question=q_text,
                options=opts,
                correct_answer=correct_answer,
                explanation=explanation,
                citation=citation,
            )
        )

    return quiz_title, questions


def _build_grounded_fallback_quiz(passages: list[dict], target_num: int) -> list[QuizQuestionBase]:
    """
    Constructs clean conceptual MCQs from real extracted facts and sentences
    (never using 'Alternative interpretation' or 'Unrelated concept' placeholders).
    """
    fact_pairs: list[tuple[str, str, str, str]] = []  # (subject, detail, full_sentence, citation)
    general_sentences: list[tuple[str, str]] = []
    seen_subjects = set()
    seen_sents = set()

    for p in passages:
        page_cit = f"p. {p['page']}"
        clean_raw = sanitize_document_text(p.get("raw") or p.get("text") or "")
        for sent in re.split(r"(?<=[.!?])\s+", clean_chunk_text(clean_raw)):
            s = _strip_markdown(sent)
            if len(s) < 30 or len(s) > 260 or s in seen_sents:
                continue
            seen_sents.add(s)
            general_sentences.append((s, page_cit))

            # 1. Colon-prefixed definition/metric (e.g., "Evaporation: Solar heat converts...")
            if ":" in s[:55]:
                subj, rest = s.split(":", 1)
                subj = subj.strip().rstrip(":,-")
                rest = rest.strip().rstrip(".")
                if 2 <= len(subj) <= 50 and len(rest) >= 18 and subj.lower() not in seen_subjects:
                    seen_subjects.add(subj.lower())
                    fact_pairs.append((subj, rest[0].upper() + rest[1:], s, page_cit))
                    continue

            # 2. Verb-anchored statement (e.g., "Oceans hold...", "Transpiration releases...")
            m = re.match(
                r"^([A-Z][A-Za-z0-9\s\(\)/-]{2,45}?)\s+(?:is|are|refers\s+to|occurs\s+when|takes\s+place\s+in|contains|holds|releases|converts|absorbs|forms|drives|requires|uses|provides|protects)\s+(.+)$",
                s,
                re.IGNORECASE,
            )
            if m:
                subj = m.group(1).strip().rstrip(":,-")
                defn = m.group(2).strip().rstrip(".")
                if subj.lower() not in seen_subjects and len(defn) >= 15:
                    seen_subjects.add(subj.lower())
                    fact_pairs.append((subj, defn[0].upper() + defn[1:], s, page_cit))

    # Supplement with concept-stem pairs from remaining general sentences if needed
    for s, cit in general_sentences:
        if len(fact_pairs) >= max(4, target_num):
            break
        words = s.split()
        if len(words) < 7:
            continue
        subj = " ".join(words[:4]).rstrip(",.;:-")
        rest = " ".join(words[4:]).strip().rstrip(".")
        if subj.lower() not in seen_subjects and len(rest) >= 15:
            seen_subjects.add(subj.lower())
            fact_pairs.append((subj, rest[0].upper() + rest[1:], s, cit))

    questions: list[QuizQuestionBase] = []
    pool_size = len(fact_pairs)
    if pool_size >= 2:
        for idx in range(min(target_num, pool_size)):
            subj, defn, full_s, cit = fact_pairs[idx]
            distractors: list[str] = []
            for offset in range(1, pool_size):
                cand = fact_pairs[(idx + offset) % pool_size][1]
                if cand != defn and cand not in distractors:
                    distractors.append(cand)
                if len(distractors) == 3:
                    break

            # Pad only if the entire document had < 4 distinct sentences
            pad_candidates = [
                f"Occurs exclusively in isolated atmospheric layers without surface interaction.",
                f"Operates independently of solar radiation and gravitational forces.",
                f"Represents a negligible fraction that does not participate in phase transitions.",
            ]
            for pad in pad_candidates:
                if len(distractors) == 3:
                    break
                if pad != defn and pad not in distractors:
                    distractors.append(pad)

            rotate = idx % 4
            opts = distractors[:rotate] + [defn] + distractors[rotate:3]
            questions.append(
                QuizQuestionBase(
                    question=f"According to the study material, which statement accurately describes {subj}?",
                    options=opts[:4],
                    correct_answer=defn,
                    explanation=full_s,
                    citation=cit,
                )
            )

    return questions[:target_num]


def generate_quiz_questions(
    db: Session,
    user_id: int,
    document_id: int,
    num_questions: int = 5,
    custom_title: str | None = None,
) -> tuple[str, list[QuizQuestionBase]]:
    target_num = max(2, min(num_questions, 15))
    passages, doc_label = _load_ordered_passages(db, user_id, document_id, None)

    filename_fallback = (
        doc_label.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        if doc_label
        else "Study Material"
    )
    subject_title = _extract_document_title(passages, filename_fallback)

    # Load user's saved quiz difficulty / academic level if present
    difficulty = "medium"
    academic_level = ""
    try:
        from app.models.user import User
        user_obj = db.query(User).filter(User.id == user_id).first()
        if user_obj:
            academic_level = getattr(user_obj, "academic_level", "") or ""
            prefs = json.loads(getattr(user_obj, "preferences_json", "{}") or "{}")
            difficulty = prefs.get("quiz_difficulty", "medium")
    except Exception:
        pass

    context_parts = []
    total_chars = 0
    for p in passages:
        block = f"[Page {p['page']}]:\n{p['raw']}"
        if total_chars + len(block) > 12000 and context_parts:
            break
        context_parts.append(block)
        total_chars += len(block)

    context_block = "\n\n".join(context_parts)

    questions: list[QuizQuestionBase] = []
    llm_title = None

    if context_block:
        prompt = (
            "You are an expert exam creator and academic assessment specialist for StudySphere AI, modeled after Google NotebookLM.\n"
            f"Generate a rigorous {target_num}-question multiple-choice practice quiz strictly grounded in the provided study material.\n\n"
            "### CRITICAL RULES:\n"
            "1. TARGET CORE CONCEPTS (IGNORE METADATA & HEADERS):\n"
            "   - Formulate questions around scientific mechanisms, definitions, comparisons, causal relationships, and key figures.\n"
            "   - NEVER ask questions about document titles, file names, markdown hashes (###), author names, page numbers, or testing checklists.\n"
            "2. HIGH-QUALITY PLAUSIBLE DISTRACTORS (NO LAZY OPTIONS):\n"
            "   - Every question must have 4 distinct, realistic options.\n"
            "   - EXACTLY ONE option must be correct.\n"
            "   - The 3 incorrect options (distractors) must be plausible domain concepts or common student misconceptions.\n"
            "   - BANNED OPTIONS: NEVER use \"None of the above\", \"All of the above\", \"Alternative interpretation...\", or \"Unrelated concept...\".\n"
            "3. QUESTION CLARITY & INDEPENDENCE:\n"
            "   - Question stems must be complete, grammatically sound questions (do NOT repeat the full answer inside the question).\n"
            f"   - Target Difficulty: {difficulty.upper()}"
            f"{f' ({academic_level})' if academic_level else ''}.\n"
            "4. EXPLANATION & CITATION:\n"
            "   - Provide a clear 1-2 sentence \"explanation\" explaining why the correct answer is right and why key distractors are wrong.\n"
            "   - Include the exact source \"citation\" (e.g., \"p. 1\").\n\n"
            "Return ONLY valid JSON matching this exact schema:\n"
            "{\n"
            '  "quiz_title": "Subject Mastery Quiz",\n'
            '  "questions": [\n'
            "    {\n"
            '      "id": "q1",\n'
            '      "question": "Complete conceptual question?",\n'
            '      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],\n'
            '      "correct_answer_index": 1,\n'
            '      "explanation": "Clear 1-2 sentence explanation.",\n'
            '      "citation": "p. 1"\n'
            "    }\n"
            "  ]\n"
            "}\n\n"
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

        llm_title, questions = _parse_quiz_payload(raw_llm)

    if len(questions) < target_num:
        fallback_qs = _build_grounded_fallback_quiz(passages, target_num - len(questions))
        existing_stems = {q.question for q in questions}
        for fq in fallback_qs:
            if fq.question not in existing_stems:
                questions.append(fq)

    questions = questions[:target_num]
    final_title = custom_title or llm_title or f"{subject_title} Quiz"
    return final_title, questions
