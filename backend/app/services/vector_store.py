import hashlib
import math
import os
import re
from app.core.config import settings

_embeddings = None


class DeterministicKeywordEmbeddings:
    """
    Zero-dependency, deterministic 384-dim embeddings using feature hashing.
    Preserves lexical similarity so RAG search still ranks relevant passages
    even when external embedding APIs are unavailable.
    """

    def __init__(self, size: int = 384):
        self.size = size

    def _embed(self, text: str) -> list[float]:
        vec = [0.0] * self.size
        tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
        if not tokens:
            return vec
        for tok in tokens:
            digest = hashlib.blake2b(tok.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "little") % self.size
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed(text)


class RobustEmbeddings:
    def __init__(self, primary_embeddings, fallback_embeddings, primary_dim: int = 768):
        self.primary = primary_embeddings
        self.fallback = fallback_embeddings
        self.primary_dim = primary_dim
        self.active_dim = primary_dim if primary_embeddings is not None else 384

    def embed_documents(self, texts):
        if not texts:
            return []
        if self.primary:
            try:
                vecs = self.primary.embed_documents(texts)
                if vecs and len(vecs[0]) > 0:
                    self.active_dim = len(vecs[0])
                return vecs
            except Exception as err:
                print(f"Primary embeddings failed during embed_documents ({err}), switching to fallback...")
                self.primary = None
        if self.fallback:
            self.active_dim = 384
            return self.fallback.embed_documents(texts)
        return [[0.0] * 384 for _ in texts]

    def embed_query(self, text):
        if not text:
            return [0.0] * self.active_dim
        if self.primary:
            try:
                vec = self.primary.embed_query(text)
                if vec:
                    self.active_dim = len(vec)
                return vec
            except Exception as err:
                print(f"Primary embed_query failed ({err}), switching to fallback...")
                self.primary = None
        if self.fallback:
            self.active_dim = 384
            return self.fallback.embed_query(text)
        return [0.0] * 384


def get_embeddings():
    global _embeddings
    if _embeddings is not None:
        return _embeddings

    google_key = (
        getattr(settings, "GOOGLE_API_KEY", "")
        or os.getenv("GOOGLE_API_KEY", "")
        or os.getenv("GEMINI_API_KEY", "")
    ).strip()

    primary = None
    # Only initialize Google AI Studio embeddings with a valid AIza... key
    if google_key and google_key.startswith("AIza"):
        for model_name in ("models/text-embedding-004", "models/gemini-embedding-001"):
            try:
                from langchain_google_genai import GoogleGenerativeAIEmbeddings
                candidate = GoogleGenerativeAIEmbeddings(
                    model=model_name,
                    google_api_key=google_key,
                )
                # Quick sanity probe so invalid/deprecated models fall back cleanly at init
                probe = candidate.embed_query("studysphere")
                if probe and len(probe) > 0:
                    primary = candidate
                    _embeddings = RobustEmbeddings(
                        primary_embeddings=primary,
                        fallback_embeddings=DeterministicKeywordEmbeddings(384),
                        primary_dim=len(probe),
                    )
                    return _embeddings
            except Exception as err:
                print(f"Google embeddings init note ({model_name}): {err}")

    fallback = DeterministicKeywordEmbeddings(384)
    _embeddings = RobustEmbeddings(
        primary_embeddings=None,
        fallback_embeddings=fallback,
        primary_dim=384,
    )
    return _embeddings


def get_vectorstore():
    try:
        from langchain_chroma import Chroma
    except ImportError:
        from langchain_community.vectorstores import Chroma

    embeddings = get_embeddings()
    # Separate Chroma collection per embedding dimension prevents InvalidDimensionException
    collection_name = f"studysphere_{embeddings.active_dim}"

    os.makedirs(settings.CHROMA_DB_DIR, exist_ok=True)
    return Chroma(
        collection_name=collection_name,
        persist_directory=settings.CHROMA_DB_DIR,
        embedding_function=embeddings,
    )
