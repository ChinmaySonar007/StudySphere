import os
from typing import List
from fastapi import (
    APIRouter,
    Depends,
    UploadFile,
    File,
    BackgroundTasks,
    HTTPException,
    Header,
    Query,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import verify_access_token
from app.crud.user import get_user_by_email
from app.dependencies.auth import get_current_user
from app.schemas.document import (
    DocumentResponse,
    RAGQueryRequest,
    RAGQueryResponse,
    AudioOverviewRequest,
    AudioOverviewResponse,
)
from app.crud.document import (
    get_user_documents,
    get_document,
    delete_document,
)
from app.services.document_service import (
    upload_document,
    process_document,
)
from app.services.rag_service import query_rag_pipeline
from app.services.audio_service import generate_audio_overview
from app.services.vector_store import get_vectorstore

router = APIRouter(
    prefix="/documents",
    tags=["Documents"],
)


@router.post(
    "/upload",
    response_model=DocumentResponse,
)
def upload(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    document, path = upload_document(
        db,
        current_user.id,
        file,
    )

    # Index synchronously so the document is immediately READY for RAG on return
    # (prevents race conditions and lost BackgroundTasks in deployed environments).
    process_document(document.id, path)
    db.refresh(document)

    if document.status == "FAILED":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Document was uploaded, but vector indexing failed. Check backend logs and embedding configuration.",
        )

    return document


from app.core.config import settings


@router.get(
    "/",
    response_model=List[DocumentResponse],
)
def list_documents(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """List all documents uploaded by the current user."""
    docs = get_user_documents(db, current_user.id)
    upload_dir = settings.UPLOAD_DIR
    for doc in docs:
        if doc.status == "FAILED":
            file_path = os.path.join(upload_dir, doc.filename)
            if os.path.exists(file_path):
                background_tasks.add_task(process_document, doc.id, file_path)
    return docs


@router.get(
    "/{document_id}",
    response_model=DocumentResponse,
)
def read_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Retrieve details for a specific document."""
    doc = get_document(db, document_id)
    if not doc or doc.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    return doc


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_200_OK,
)
def remove_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Delete a document and clear its chunks from vector store."""
    doc = get_document(db, document_id)
    if not doc or doc.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    # Delete from vector store if possible
    try:
        vectorstore = get_vectorstore()
        vectorstore.delete(where={"document_id": str(document_id)})
    except Exception as err:
        print(f"Failed to delete chunks from vector store: {err}")

    # Delete database record
    delete_document(db, doc)

    return {"message": "Document deleted successfully.", "id": document_id}


@router.post(
    "/query",
    response_model=RAGQueryResponse,
)
def query_rag(
    payload: RAGQueryRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Execute RAG query against uploaded documents."""
    result = query_rag_pipeline(
        db=db,
        user_id=current_user.id,
        query=payload.query,
        document_id=payload.document_id,
        document_ids=payload.document_ids,
    )
    return result


@router.post(
    "/audio-overview",
    response_model=AudioOverviewResponse,
)
def create_audio_overview(
    payload: AudioOverviewRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Generate a 2-host NotebookLM-style Audio Overview from selected documents."""
    return generate_audio_overview(
        db=db,
        user_id=current_user.id,
        document_ids=payload.document_ids,
        topic=payload.topic,
    )


@router.get("/audio/{filename}")
def get_audio_file(filename: str):
    """Stream generated Audio Overview MP3 file."""
    safe_name = os.path.basename(filename)
    file_path = os.path.join(settings.UPLOAD_DIR, "audio", safe_name)
    if not os.path.exists(file_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Audio overview not found.",
        )
    return FileResponse(file_path, media_type="audio/mpeg", filename=safe_name)


@router.get("/{document_id}/file")
def view_document_file(
    document_id: int,
    token: str | None = Query(None),
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
):
    """Serve the original uploaded document inline (for iframe/PDF page jumping)."""
    raw_token = token
    if not raw_token and authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization.split(" ", 1)[1].strip()

    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")

    payload = verify_access_token(raw_token)
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    user = get_user_by_email(db, payload.get("sub"))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    doc = get_document(db, document_id)
    if not doc or doc.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    file_path = os.path.join(settings.UPLOAD_DIR, doc.filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File missing on disk.")

    media_map = {
        ".pdf": "application/pdf",
        ".txt": "text/plain",
        ".md": "text/markdown",
        ".json": "application/json",
        ".csv": "text/csv",
    }
    media_type = media_map.get((doc.file_type or "").lower(), "application/octet-stream")

    return FileResponse(
        file_path,
        media_type=media_type,
        filename=doc.original_filename,
        content_disposition_type="inline",
    )