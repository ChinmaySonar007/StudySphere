from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentResponse(BaseModel):
    id: int
    filename: str
    original_filename: str
    file_type: str
    file_size: int
    status: str
    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True
    )


class RAGQueryRequest(BaseModel):
    query: str
    document_id: int | None = None
    document_ids: list[int] | None = None


class Citation(BaseModel):
    id: int = 1
    page: int | None = None
    content: str = ""
    snippet: str | None = None
    document_id: str | None = None
    document_name: str | None = None


class RAGQueryResponse(BaseModel):
    answer: str
    citations: list[Citation]
    query: str
    document_id: int | None = None


class PodcastTurn(BaseModel):
    speaker: str
    text: str


class AudioOverviewRequest(BaseModel):
    document_ids: list[int] | None = None
    topic: str | None = None


class AudioOverviewResponse(BaseModel):
    title: str
    script: list[PodcastTurn]
    audio_url: str | None = None
    tts_engine: str = "browser"