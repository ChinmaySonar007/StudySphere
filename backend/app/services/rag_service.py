import logging
import os
import re
import json
import urllib.request
import urllib.parse
from sqlalchemy.orm import Session
# pyrefly: ignore [missing-import]
from google import genai

from app.core.config import settings
from app.services.vector_store import get_vectorstore
from app.crud.document import get_document

logger = logging.getLogger(__name__)


def clean_chunk_text(text: str) -> str:
    """Collapses all extra spaces, tabs, and word-by-word newlines into clean readable sentences."""
    if not text:
        return ""
    cleaned = re.sub(r'\s+', ' ', text).strip()
    return cleaned


def call_grok_api(api_key: str, prompt: str) -> str:
    """Calls xAI Grok API (grok-2-latest, grok-beta) via OpenAI-compatible REST endpoint."""
    url = "https://api.x.ai/v1/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    for model_name in ["grok-2-latest", "grok-beta"]:
        try:
            payload = {
                "model": model_name,
                "messages": [
                    {"role": "user", "content": prompt}
                ],
                "temperature": 0.3
            }
            data = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            
            with urllib.request.urlopen(req, timeout=12) as resp:
                result_json = json.loads(resp.read().decode("utf-8"))
                choices = result_json.get("choices", [])
                if choices:
                    content = choices[0].get("message", {}).get("content", "")
                    if content:
                        logger.info(f"Successfully generated answer via Grok API ({model_name})")
                        return content
        except Exception as err:
            logger.warning(f"Grok API call failed for {model_name}: {err}")
    return ""


def call_gemini_api(api_key: str, prompt: str) -> str:
    """
    Executes Gemini API using multiple fallback mechanisms with proper 15-second timeouts:
    1. Direct REST API (with x-goog-api-key header and URL key parameter).
    2. Official google-genai SDK Client.
    """
    # Method 1: Direct REST API with 15 seconds timeout
    for model_name in ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"]:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={urllib.parse.quote(api_key)}"
            headers = {
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            }
            payload = {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt}
                        ]
                    }
                ]
            }
            data = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            
            with urllib.request.urlopen(req, timeout=15) as resp:
                result_json = json.loads(resp.read().decode("utf-8"))
                candidates = result_json.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts and "text" in parts[0]:
                        logger.info(f"Successfully generated answer via Direct REST ({model_name})")
                        return parts[0]["text"]
        except urllib.error.HTTPError as http_err:
            try:
                err_body = http_err.read().decode("utf-8")
            except Exception:
                err_body = str(http_err)
            logger.warning(f"REST HTTP {http_err.code} ({model_name}): {err_body}")
        except Exception as rest_err:
            logger.warning(f"REST Call failed ({model_name}): {rest_err}")

    # Method 2: Official google-genai SDK
    try:
        client = genai.Client(api_key=api_key)
        for model_name in ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"]:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                )
                if response and response.text:
                    logger.info(f"Successfully generated answer via GenAI SDK ({model_name})")
                    return response.text
            except Exception as sdk_err:
                logger.warning(f"GenAI SDK failed ({model_name}): {sdk_err}")
    except Exception as err:
        logger.warning(f"GenAI SDK Client init failed: {err}")

    return ""


def extract_qa_from_sentence(sentence: str) -> tuple[str, str]:
    """Parses a sentence into a natural, grammatically logical question and answer pair."""
    s = sentence.strip()
    s_low = s.lower()

    if "takes place in" in s_low:
        parts = re.split(r'takes place in', s, flags=re.IGNORECASE)
        subject = parts[0].strip()
        location = parts[1].strip()
        return f"Where does {subject.lower()} take place?", f"It takes place in {location}"

    if "occurs when" in s_low or "happens when" in s_low:
        parts = re.split(r'occurs when|happens when', s, flags=re.IGNORECASE)
        process = parts[0].strip()
        condition = parts[1].strip()
        return f"When does {process.lower()} occur?", f"{process} occurs when {condition}"

    if "is defined as" in s_low or "refers to" in s_low:
        parts = re.split(r'is defined as|refers to', s, flags=re.IGNORECASE)
        concept = parts[0].strip()
        definition = parts[1].strip()
        return f"How is {concept.lower()} defined?", f"{concept} is defined as {definition}"

    if "is the process" in s_low:
        parts = re.split(r'is the process', s, flags=re.IGNORECASE)
        concept = parts[0].strip()
        definition = parts[1].strip()
        return f"What is {concept.lower()}?", f"{concept} is the process {definition}"

    clean_prompt = s[:65].rstrip(",. ")
    return f"What key detail is explained regarding: '{clean_prompt}'?", s


def generate_context_driven_response(query: str, target_doc_title: str, passages: list[dict]) -> str:
    """
    Intelligent context-driven fallback responder with NLP sentence parsing.
    Filters peripheral meta-text (checklists/instructions) and tracks real passage citation IDs.
    """
    meta_patterns = re.compile(
        r"^(test\s*\d+|self[- ]assessment|checklist|instructions?:|rubric|note:|assignment)",
        re.IGNORECASE,
    )

    substantive_sentences: list[tuple[int, str]] = []
    fallback_sentences: list[tuple[int, str]] = []
    seen_s = set()

    for passage in passages:
        pid = passage.get("id", 1)
        sents = re.split(r"(?<=[.!?])\s+", passage["text"])
        for s in sents:
            s_clean = s.strip()
            if len(s_clean) > 25 and s_clean not in seen_s:
                seen_s.add(s_clean)
                if meta_patterns.match(s_clean):
                    fallback_sentences.append((pid, s_clean))
                else:
                    substantive_sentences.append((pid, s_clean))

    ranked_pool = substantive_sentences if substantive_sentences else fallback_sentences

    if not ranked_pool:
        return f"The provided source materials in **{target_doc_title}** do not cover \"{query}\"."

    q_lower = query.lower()

    # 1. Practice questions / quiz request
    if any(k in q_lower for k in ["question", "quiz", "test", "practice", "exam"]):
        qa_pairs = []
        seen_questions = set()

        for pid, s in ranked_pool:
            if len(qa_pairs) >= 3:
                break
            q_text, a_text = extract_qa_from_sentence(s)
            if q_text in seen_questions:
                clean_snippet = s[:60].rstrip(",. ")
                q_text = f"What key detail is explained regarding: '{clean_snippet}'?"

            seen_questions.add(q_text)
            qa_pairs.append(
                f"### Question {len(qa_pairs) + 1}\n**Q:** {q_text}\n\n**A:** {a_text} [{pid}]"
            )

        return (
            f"### Practice Questions from {target_doc_title}\n\n"
            + "\n\n---\n\n".join(qa_pairs)
        )

    # 2. Summary / main concepts
    if any(k in q_lower for k in ["summarize", "summary", "main concept", "key point", "overview"]):
        bullet_points = [f"- {s} [{pid}]" for pid, s in ranked_pool[:6]]
        return (
            f"### Core Concepts & Synthesis\n\n"
            + "\n".join(bullet_points)
        )

    # 3. Specific topic query score and rank
    query_words = set(re.findall(r"\w+", q_lower)) - {
        "what", "is", "the", "are", "of", "and", "in", "to", "a", "for", "how", "why", "who", "where", "can", "tell", "me", "about"
    }

    scored = []
    for pid, s in ranked_pool:
        s_words = set(re.findall(r"\w+", s.lower()))
        overlap = len(query_words & s_words)
        scored.append((overlap, pid, s))

    scored.sort(key=lambda x: x[0], reverse=True)
    best_items = [(pid, s) for score, pid, s in scored[:5] if score > 0]

    if not best_items:
        best_items = ranked_pool[:4]

    formatted_points = "\n".join([f"- {s} [{pid}]" for pid, s in best_items])

    return (
        f"### Grounded Insights from {target_doc_title}\n\n"
        f"{formatted_points}"
    )


def query_rag_pipeline(
    db: Session,
    user_id: int,
    query: str,
    document_id: int | None = None,
    document_ids: list[int] | None = None,
    top_k: int = 10,
) -> dict:
    """
    Enhanced RAG pipeline:
    1. Retrieves top_k relevant text chunks from Chroma vector store.
    2. Deduplicates & normalizes context chunks with numbered source citations.
    3. Generates high-quality AI response via Gemini or Grok API with inline [1], [2] citations.
    4. Provides intelligent context-driven fallback if LLMs are unavailable.
    """
    # Read user AI & RAG preferences if available
    user_prefs: dict = {}
    academic_level = ""
    if user_id is not None:
        try:
            from app.models.user import User
            user_obj = db.query(User).filter(User.id == user_id).first()
            if user_obj:
                academic_level = getattr(user_obj, "academic_level", "") or ""
                raw_prefs = getattr(user_obj, "preferences_json", "{}") or "{}"
                parsed_prefs = json.loads(raw_prefs)
                if isinstance(parsed_prefs, dict):
                    user_prefs = parsed_prefs
        except Exception as pref_err:
            logger.warning(f"User preference load note: {pref_err}")

    try:
        pref_top_k = int(user_prefs.get("rag_top_k", top_k))
        if pref_top_k in (3, 6, 10, 12):
            top_k = pref_top_k
    except Exception:
        pass

    grounding_strictness = user_prefs.get("grounding_strictness", "strict")
    custom_instructions = str(user_prefs.get("custom_instructions", "") or "").strip()
    preferred_llm = str(user_prefs.get("llm_model", "gemini-2.5-flash") or "gemini-2.5-flash")

    vectorstore = get_vectorstore()

    docs = []
    target_ids = [d for d in (document_ids or []) if d is not None]
    if document_id is not None and document_id not in target_ids:
        target_ids.append(document_id)

    # Try search with metadata filters first
    try:
        if len(target_ids) == 1:
            docs = vectorstore.similarity_search(
                query, k=top_k, filter={"document_id": str(target_ids[0])}
            )
        elif len(target_ids) > 1:
            try:
                docs = vectorstore.similarity_search(
                    query,
                    k=top_k,
                    filter={"document_id": {"$in": [str(d) for d in target_ids]}},
                )
            except Exception:
                # Fallback: query per document and merge
                per_doc_k = max(2, top_k // len(target_ids))
                for did in target_ids:
                    docs.extend(
                        vectorstore.similarity_search(
                            query, k=per_doc_k, filter={"document_id": str(did)}
                        )
                    )
        elif user_id is not None:
            docs = vectorstore.similarity_search(
                query, k=top_k, filter={"user_id": str(user_id)}
            )
    except Exception as err:
        logger.warning(f"Filter search failed, falling back to standard search: {err}")

    # Auto-heal if ChromaDB was wiped on an ephemeral deploy host while file remains on disk
    if not docs and len(target_ids) == 1:
        try:
            doc_obj = get_document(db, target_ids[0])
            if doc_obj:
                file_path = os.path.join(settings.UPLOAD_DIR, doc_obj.filename)
                if os.path.exists(file_path):
                    from app.services.index_service import index_document
                    index_document(file_path, document_id=doc_obj.id, user_id=doc_obj.user_id)
                    docs = vectorstore.similarity_search(
                        query, k=top_k, filter={"document_id": str(doc_obj.id)}
                    )
        except Exception as heal_err:
            logger.warning(f"Auto-reindex fallback skipped: {heal_err}")

    # Fallback to standard similarity search if filter returned nothing or threw error
    if not docs and not target_ids:
        try:
            docs = vectorstore.similarity_search(query, k=top_k)
        except Exception as err:
            logger.error(f"Vector search failed: {err}")
            docs = []

    # Cache document names for citation metadata
    doc_name_cache: dict[str, str] = {}

    def resolve_doc_name(doc_id_str: str | None) -> str:
        if not doc_id_str:
            return "Uploaded Document"
        if doc_id_str in doc_name_cache:
            return doc_name_cache[doc_id_str]
        try:
            doc_obj = get_document(db, int(doc_id_str))
            name = doc_obj.original_filename if doc_obj else f"Document #{doc_id_str}"
        except Exception:
            name = f"Document #{doc_id_str}"
        doc_name_cache[doc_id_str] = name
        return name

    # Clean and deduplicate retrieved chunks
    seen_texts = set()
    unique_context_passages = []
    citations = []

    for idx, doc in enumerate(docs):
        doc_page = doc.metadata.get("page", doc.metadata.get("page_number", idx + 1))
        chunk_doc_id = doc.metadata.get("document_id") or (str(document_id) if document_id else None)
        chunk_doc_name = resolve_doc_name(chunk_doc_id)
        raw_text = doc.page_content or ""
        cleaned = clean_chunk_text(raw_text)

        if cleaned and cleaned not in seen_texts:
            seen_texts.add(cleaned)
            citation_id = len(unique_context_passages) + 1
            unique_context_passages.append({
                "id": citation_id,
                "page": doc_page,
                "document_name": chunk_doc_name,
                "text": cleaned,
            })
            snippet_text = cleaned[:360] + ("..." if len(cleaned) > 360 else "")
            citations.append({
                "id": citation_id,
                "page": doc_page if isinstance(doc_page, int) else None,
                "content": cleaned,
                "snippet": snippet_text,
                "document_id": chunk_doc_id,
                "document_name": chunk_doc_name,
            })

    # Get document metadata label
    if len(target_ids) == 1:
        target_doc_title = resolve_doc_name(str(target_ids[0]))
    elif len(target_ids) > 1:
        target_doc_title = f"{len(target_ids)} Selected Sources"
    else:
        target_doc_title = "Uploaded Documents"

    if not unique_context_passages:
        return {
            "answer": f"I couldn't find relevant information in **{target_doc_title}** for your query: \"{query}\". Please try rephrasing your question or verify that your sources have finished indexing.",
            "citations": [],
            "query": query,
            "document_id": document_id,
        }

    # Format numbered grounding sources for LLM prompt
    formatted_context = "\n\n".join([
        f'[Chunk {p["id"]}] ({p["document_name"]}, Page {p["page"]}):\n"""\n{p["text"]}\n"""'
        for p in unique_context_passages
    ])

    strictness_rule = (
        "   - Ground every statement strictly in the provided context. If the source material does not contain the answer, reply: \"The provided source materials do not contain information about [topic].\"\n"
        if grounding_strictness == "strict"
        else "   - Ground primary claims in the provided context with citations, while briefly explaining helpful background intuition if needed (without citing ungrounded context).\n"
    )

    persona_block = ""
    if academic_level or custom_instructions:
        persona_block = "\n\n### USER STUDY PROFILE & CUSTOM INSTRUCTIONS:\n"
        if academic_level:
            persona_block += f"- Target Academic Level: {academic_level}. Calibrate explanations accordingly.\n"
        if custom_instructions:
            persona_block += f"- Custom AI Instructions: {custom_instructions}\n"

    system_prompt = (
        "You are the StudySphere AI RAG Assistant, an expert academic tutor modeled after Google NotebookLM. "
        "Your mission is to provide direct, clean, and synthesized answers strictly grounded in the user's uploaded course materials.\n\n"
        "### CRITICAL RULES & BEHAVIORS:\n\n"
        "1. ANSWER THE USER'S EXACT QUESTION ONLY:\n"
        "   - Address only the specific question asked by the user. Do NOT provide a general document summary unless explicitly asked to summarize the entire document.\n"
        "   - Strictly obey all formatting constraints requested by the user (e.g., \"3 bullets\", \"table\", \"one sentence\").\n\n"
        "2. STRICT CONTENT FILTERING (IGNORE PERIPHERAL TEXT):\n"
        "   - Uploaded documents often contain metadata, page headers/footers, test instructions, grading rubrics, or self-assessment checklists (e.g., \"Test 1...\", \"Evaluation Prompt...\", \"Page 1 of 2\").\n"
        "   - NEVER output, recite, or summarize evaluation checklists, test prompts, or benchmark headers found inside the document. Focus solely on the actual subject matter, academic concepts, and technical definitions.\n\n"
        "3. SYNTHESIS OVER RAW DUMPING:\n"
        "   - Never dump raw text chunks or flattened table lines verbatim.\n"
        "   - When extracting data from tables, format it into clean Markdown tables or concise comparative bullet points.\n"
        "   - Synthesize the answer in your own clear words while preserving the exact technical figures, bounds, and formulas.\n\n"
        "4. GROUNDING & CITATION SYNTAX:\n"
        f"{strictness_rule}"
        "   - Every factual claim, number, or comparison MUST end with a bracketed citation tag corresponding to the source chunk index, e.g., [1] or [2].\n"
        "   - Place citations at the end of the clause or sentence before the period: \"Raft leader election timeouts range from 150 ms to 300 ms [1].\"\n"
        "   - NEVER print trailing unbracketed numbers or raw passage markers."
        f"{persona_block}"
    )

    full_prompt = (
        f"{system_prompt}\n\n"
        "You are provided with verified excerpt chunks from the student's uploaded document(s).\n"
        "Use these chunks to answer the student's question. Ignore any document headers, footers, or evaluation test prompts contained within the excerpts.\n\n"
        "---\n"
        "START OF CONTEXT CHUNKS:\n"
        f"{formatted_context}\n"
        "END OF CONTEXT CHUNKS\n"
        "---\n\n"
        f"Student Question: {query}\n\n"
        "Remember:\n"
        "- Obey any length or bullet-count constraints strictly.\n"
        "- Answer the student's question directly. Do not recite test checklists.\n"
        "- Append citations like [1] or [2] to every factual claim."
    )

    answer_text = ""

    # Check for Grok / xAI key first
    grok_key = (
        getattr(settings, "GROK_API_KEY", "") or 
        getattr(settings, "XAI_API_KEY", "") or 
        os.getenv("GROK_API_KEY", "") or 
        os.getenv("XAI_API_KEY", "")
    )
    
    gemini_key = (
        getattr(settings, "GOOGLE_API_KEY", "") or 
        os.getenv("GOOGLE_API_KEY", "") or 
        os.getenv("GEMINI_API_KEY", "")
    )

    if gemini_key and gemini_key.startswith("xai-"):
        grok_key = gemini_key
        gemini_key = ""

    if preferred_llm == "fallback-nlp":
        answer_text = ""
    elif "gemini" in preferred_llm.lower():
        if gemini_key:
            answer_text = call_gemini_api(api_key=gemini_key, prompt=full_prompt)
        if not answer_text and grok_key:
            answer_text = call_grok_api(api_key=grok_key, prompt=full_prompt)
    else:
        if grok_key:
            answer_text = call_grok_api(api_key=grok_key, prompt=full_prompt)
        if not answer_text and gemini_key:
            answer_text = call_gemini_api(api_key=gemini_key, prompt=full_prompt)

    # 3. Context-driven response generator fallback
    if not answer_text:
        answer_text = generate_context_driven_response(
            query=query,
            target_doc_title=target_doc_title,
            passages=unique_context_passages
        )

    return {
        "answer": answer_text,
        "citations": citations,
        "query": query,
        "document_id": document_id,
    }

