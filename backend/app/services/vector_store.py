import os
from app.core.config import settings

_embeddings = None


class RobustEmbeddings:
    def __init__(self, primary_embeddings, fallback_embeddings):
        self.primary = primary_embeddings
        self.fallback = fallback_embeddings

    def embed_documents(self, texts):
        if not texts:
            return []
        if self.primary:
            try:
                return self.primary.embed_documents(texts)
            except Exception as err:
                print(f"Primary embeddings failed during embed_documents ({err}), switching to fallback...")
        if self.fallback:
            try:
                return self.fallback.embed_documents(texts)
            except Exception as err2:
                print(f"Fallback embeddings failed ({err2}), returning dummy embeddings...")
        return [[0.0] * 384 for _ in texts]

    def embed_query(self, text):
        if not text:
            return [0.0] * 384
        if self.primary:
            try:
                return self.primary.embed_query(text)
            except Exception as err:
                print(f"Primary embed_query failed ({err}), switching to fallback...")
        if self.fallback:
            try:
                return self.fallback.embed_query(text)
            except Exception as err2:
                print(f"Fallback embed_query failed ({err2})...")
        return [0.0] * 384


def get_embeddings():
    global _embeddings
    if _embeddings is not None:
        return _embeddings

    google_key = (
        getattr(settings, "GOOGLE_API_KEY", "") or 
        os.getenv("GOOGLE_API_KEY", "") or 
        os.getenv("GEMINI_API_KEY", "")
    )

    primary = None
    fallback = None

    # 1. Primary: Google Generative AI Embeddings (models/text-embedding-004)
    if google_key and not google_key.startswith("xai-"):
        try:
            from langchain_google_genai import GoogleGenerativeAIEmbeddings
            primary = GoogleGenerativeAIEmbeddings(
                model="models/text-embedding-004",
                google_api_key=google_key,
            )
        except Exception as err:
            print(f"Google embeddings init note: {err}")

    # 2. Secondary fallback: HuggingFace or FastEmbed
    try:
        from langchain_huggingface import HuggingFaceEmbeddings
        fallback = HuggingFaceEmbeddings(
            model_name="BAAI/bge-small-en-v1.5",
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )
    except Exception as err:
        print(f"HuggingFace embeddings init note: {err}")
        try:
            from langchain_community.embeddings import FakeEmbeddings
            fallback = FakeEmbeddings(size=384)
        except Exception:
            fallback = None

    _embeddings = RobustEmbeddings(primary_embeddings=primary, fallback_embeddings=fallback)
    return _embeddings


def get_vectorstore():
    from langchain_chroma import Chroma
    return Chroma(
        persist_directory=settings.CHROMA_DB_DIR,
        embedding_function=get_embeddings(),
    )