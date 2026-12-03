import asyncio
import json
import logging
import os
import re
import urllib.request
import uuid
from sqlalchemy.orm import Session

from app.core.config import settings
from app.crud.document import get_document
from app.services.mindmap_service import _extract_document_title
from app.services.rag_service import (
    call_gemini_api,
    call_grok_api,
    clean_chunk_text,
)
from app.services.vector_store import get_vectorstore

logger = logging.getLogger(__name__)


_META_SENTENCE_RE = re.compile(
    r"(self[- ]assessment|evaluation\s+checklist|when\s+you\s+upload|test\s*\d+\s*:|"
    r"query\s*:|click\s+['\"]|generate\s+(quiz|mindmap|flashcard)|expected\s+output|"
    r"rubric|benchmark\s+prompt|page\s+\d+\s+of\s+\d+|^\s*test\s+\d+\b)",
    re.IGNORECASE,
)


def _is_meta_or_noisy(text: str) -> bool:
    if not text or len(text.strip()) < 28:
        return True
    if _META_SENTENCE_RE.search(text):
        return True
    # Skip flattened table/symbol-heavy fragments
    symbol_ratio = sum(1 for ch in text if ch in "|{}[]<>=") / max(1, len(text))
    if symbol_ratio > 0.08:
        return True
    return False


def _humanize_for_speech(text: str) -> str:
    """Normalizes symbols and abbreviations so TTS sounds natural when spoken."""
    s = re.sub(r"\s+", " ", text).strip()
    s = s.replace("R + W > N", "R plus W greater than N (meaning readers and writers overlap)")
    s = s.replace("f < n/3", "less than one-third faulty nodes")
    s = re.sub(r"(\d+)\s*ms\b", r"\1 milliseconds", s)
    s = re.sub(r"\s*\[\d+(?:,\s*\d+)*\]", "", s)
    s = s.replace("≤", "less than or equal to").replace("≥", "greater than or equal to")
    s = s.replace("→", "leads to").replace("ε", "epsilon")
    return s.strip()


def _parse_script(raw_text: str) -> list[dict]:
    """
    Parses either JSON [{speaker, text}] OR 'Alex: ...' / 'Sam: ...' dialogue lines.
    """
    if not raw_text:
        return []

    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    # 1. Try JSON array first
    match = re.search(r"\[[\s\S]*\]", cleaned)
    if match:
        try:
            parsed = json.loads(match.group(0))
            if isinstance(parsed, list):
                turns = []
                for item in parsed:
                    if isinstance(item, dict) and item.get("text"):
                        speaker = str(item.get("speaker", "Alex")).strip()
                        text = _humanize_for_speech(str(item.get("text", "")))
                        if text:
                            turns.append({"speaker": speaker, "text": text})
                if turns:
                    return turns
        except Exception as err:
            logger.warning(f"Podcast JSON parse warning: {err}")

    # 2. Parse "Alex: ..." / "Sam: ..." dialogue lines
    turns = []
    for line in cleaned.splitlines():
        line_clean = re.sub(r"^\*+|\*+$", "", line.strip())
        m = re.match(r"^\*{0,2}(Alex|Sam)\*{0,2}\s*:\s*(.+)$", line_clean, re.IGNORECASE)
        if m:
            speaker = m.group(1).capitalize()
            text = _humanize_for_speech(m.group(2))
            if text:
                turns.append({"speaker": speaker, "text": text})

    return turns


def _fallback_script(topic_title: str, passages: list[dict]) -> list[dict]:
    """
    Generates a natural, non-repetitive 2-host dialogue strictly from substantive
    academic sentences (filtering out checklists/tests/UI instructions).
    """
    sentences: list[str] = []
    seen = set()

    for p in passages:
        # Split raw text before cleaning so checklist sections don't bleed into concepts
        raw_text = p.get("raw") or p.get("text") or ""
        for chunk_line in raw_text.splitlines():
            if _META_SENTENCE_RE.search(chunk_line):
                continue
            for s in re.split(r"(?<=[.!?])\s+", chunk_line.strip()):
                s_clean = _humanize_for_speech(s)
                if not _is_meta_or_noisy(s_clean) and s_clean not in seen:
                    seen.add(s_clean)
                    sentences.append(s_clean)

    if not sentences:
        return [
            {
                "speaker": "Alex",
                "text": f"Welcome to StudySphere Audio Overview! Today we're exploring {topic_title}.",
            },
            {
                "speaker": "Sam",
                "text": "Once your course notes finish indexing with an active AI key, we'll walk through the core theories, trade-offs, and exam takeaways together.",
            },
        ]

    turns: list[dict] = [
        {
            "speaker": "Alex",
            "text": f"Welcome back to StudySphere Audio Overview! Today we're unpacking {topic_title}—and honestly, there's a lot more going on under the hood than people realize. Sam, where should we start?",
        },
        {
            "speaker": "Sam",
            "text": f"Great place to start, Alex. The big foundation here is this: {sentences[0]}",
        },
    ]

    alex_prompts = [
        "Wait—how does that actually play out in practice? What happens when things go wrong?",
        "Okay, that makes sense conceptually, so what's the next major piece of the puzzle?",
        "Got it! And how do real-world systems balance those competing trade-offs?",
    ]
    sam_followups = [
        lambda s: f"Here's why that matters: {s}",
        lambda s: f"Think of it this way—{s[0].lower() + s[1:] if len(s) > 1 else s}",
        lambda s: f"Right, and that's where the real engineering insight comes in. {s}",
    ]

    for idx, sent in enumerate(sentences[1:4]):
        turns.append({"speaker": "Alex", "text": alex_prompts[idx % len(alex_prompts)]})
        turns.append({"speaker": "Sam", "text": sam_followups[idx % len(sam_followups)](sent)})

    turns.append(
        {
            "speaker": "Alex",
            "text": f"That ties {topic_title} together so clearly—definitely one of those concepts where the intuition clicks once you see the trade-offs.",
        }
    )
    turns.append(
        {
            "speaker": "Sam",
            "text": "Exactly. Keep those core mechanisms in mind for your review, and you'll be in great shape. Thanks for listening!",
        }
    )
    return turns


def _synthesize_openai_tts(turns: list[dict], output_path: str) -> bool:
    """Optional high-naturalness dual-voice MP3 via OpenAI TTS if OPENAI_API_KEY is set."""
    openai_key = os.getenv("OPENAI_API_KEY", "")
    if not openai_key:
        return False

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    audio_bytes = bytearray()

    for turn in turns:
        voice = "echo" if turn["speaker"].strip().lower() == "sam" else "alloy"
        payload = json.dumps(
            {
                "model": "tts-1",
                "voice": voice,
                "input": turn["text"],
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.openai.com/v1/audio/speech",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {openai_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                audio_bytes.extend(resp.read())
        except Exception as err:
            logger.warning(f"OpenAI TTS failed: {err}")
            return False

    if not audio_bytes:
        return False

    with open(output_path, "wb") as f:
        f.write(bytes(audio_bytes))
    return True


async def _synthesize_edge_tts(turns: list[dict], output_path: str) -> bool:
    """Synthesizes multi-speaker MP3 using edge-tts if available."""
    try:
        import edge_tts
    except ImportError:
        return False

    voice_map = {
        "alex": "en-US-GuyNeural",
        "sam": "en-US-AriaNeural",
    }

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    audio_bytes = bytearray()

    for turn in turns:
        speaker_key = turn["speaker"].strip().lower()
        voice = voice_map.get(
            speaker_key,
            "en-US-AriaNeural" if "sam" in speaker_key else "en-US-GuyNeural",
        )
        communicate = edge_tts.Communicate(turn["text"], voice)
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_bytes.extend(chunk["data"])

    if not audio_bytes:
        return False

    with open(output_path, "wb") as f:
        f.write(bytes(audio_bytes))

    return True


def generate_audio_overview(
    db: Session,
    user_id: int,
    document_ids: list[int] | None = None,
    topic: str | None = None,
) -> dict:
    """
    Generates a NotebookLM-style 2-host Audio Overview (conversational script + MP3).
    """
    vectorstore = get_vectorstore()
    target_ids = [d for d in (document_ids or []) if d is not None]
    query_text = topic or "core academic concepts, theorems, protocols, trade-offs, and intuition"

    docs = []
    try:
        if len(target_ids) == 1:
            docs = vectorstore.similarity_search(
                query_text, k=8, filter={"document_id": str(target_ids[0])}
            )
        elif len(target_ids) > 1:
            per_doc_k = max(2, 10 // len(target_ids))
            for did in target_ids:
                docs.extend(
                    vectorstore.similarity_search(
                        query_text, k=per_doc_k, filter={"document_id": str(did)}
                    )
                )
        else:
            docs = vectorstore.similarity_search(
                query_text, k=8, filter={"user_id": str(user_id)}
            )
    except Exception as err:
        logger.warning(f"Audio overview vector search warning: {err}")

    passages: list[dict] = []
    seen = set()
    for d in docs:
        raw = d.page_content or ""
        cleaned = clean_chunk_text(raw)
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            passages.append({"text": cleaned, "raw": raw})

    if len(target_ids) == 1:
        doc_obj = get_document(db, target_ids[0])
        raw_name = doc_obj.original_filename if doc_obj else f"Document #{target_ids[0]}"
        fallback_title = raw_name.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        title = _extract_document_title(passages, fallback_title)
    elif len(target_ids) > 1:
        title = _extract_document_title(passages, f"{len(target_ids)} Study Sources")
    else:
        title = _extract_document_title(passages, "Your Study Notebook")

    turns: list[dict] = []

    if passages:
        # Strip obvious checklist/rubric lines before feeding to the LLM
        filtered_blocks = []
        for p in passages[:8]:
            kept_lines = [
                ln for ln in p["raw"].splitlines() if not _META_SENTENCE_RE.search(ln)
            ]
            block = clean_chunk_text("\n".join(kept_lines)) or p["text"]
            filtered_blocks.append(block)

        context_block = "\n\n".join(filtered_blocks)
        prompt = (
            "You are the Executive Producer for StudySphere Audio Overview, modeled after Google NotebookLM's Deep Dive podcast.\n\n"
            "Generate a lively, engaging 2-person spoken dialogue script between two hosts:\n"
            "- Alex (Curious, asks intuitive \"why should I care?\" questions, uses real-world analogies)\n"
            "- Sam (The expert explainer, breaks down complex algorithms into simple spoken intuition)\n\n"
            "### STRICT SCRIPTING RULES:\n"
            "1. FILTER OUT METADATA & INSTRUCTIONS (CRITICAL):\n"
            "   - NEVER read aloud document titles, file names, page numbers, test rubrics, checklists, or UI prompts (e.g., ignore \"Test 1\", \"Self-Assessment\", \"Click Generate Quiz\").\n"
            "   - Focus 100% on the core academic concepts.\n"
            "2. WRITE FOR THE EAR, NOT THE EYE:\n"
            "   - Do NOT recite raw mathematical symbols verbatim (avoid reading \"R + W > N\" or \"f < n/3\" as raw characters). Instead, explain the intuition in natural spoken English.\n"
            "   - Use natural speech patterns: contractions (it's, you're), rhetorical questions, banter, and genuine conversational transitions.\n"
            "   - BANNED PHRASES: NEVER use formulaic filler like \"That connects nicely to another key detail...\", \"It is also worth noting that...\", or \"Key Point 1\".\n"
            "3. STRUCTURE OF THE EPISODE (8 to 10 turns):\n"
            "   - Hook: Alex sets up the core problem or mystery.\n"
            "   - Core Dilemma: Sam explains why it's hard or impossible.\n"
            "   - Practical Fixes: Compare how real systems/protocols solve it with intuition.\n"
            "   - Takeaway & brief natural sign-off.\n\n"
            "Return ONLY a valid JSON array of objects with keys \"speaker\" (\"Alex\" or \"Sam\") and \"text\".\n\n"
            f"TOPIC FOCUS: {topic or title}\n"
            f"SOURCE MATERIAL:\n{context_block}\n"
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
            raw_llm = call_gemini_api(api_key=gemini_key, prompt=prompt)

        turns = _parse_script(raw_llm)

    if not turns:
        turns = _fallback_script(title, passages)

    # Attempt MP3 synthesis (OpenAI TTS -> edge-tts -> browser SpeechSynthesis fallback)
    audio_dir = os.path.join(settings.UPLOAD_DIR, "audio")
    filename = f"overview_{uuid.uuid4().hex[:12]}.mp3"
    output_path = os.path.join(audio_dir, filename)
    audio_url = None
    tts_engine = "browser"

    if _synthesize_openai_tts(turns, output_path) and os.path.exists(output_path):
        audio_url = f"/documents/audio/{filename}"
        tts_engine = "openai-tts"
    else:
        try:
            synthesized = asyncio.run(_synthesize_edge_tts(turns, output_path))
            if synthesized and os.path.exists(output_path):
                audio_url = f"/documents/audio/{filename}"
                tts_engine = "edge-tts"
        except Exception as tts_err:
            logger.warning(f"edge-tts synthesis skipped/failed, using browser TTS fallback: {tts_err}")

    return {
        "title": f"Audio Overview: {title}",
        "script": turns,
        "audio_url": audio_url,
        "tts_engine": tts_engine,
    }
