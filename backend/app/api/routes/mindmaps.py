import json
import re
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.schemas.mindmap import (
    MindmapResponse,
    MindmapCreate,
    MindmapUpdate,
    AIGenerateMindmapRequest,
)
from app.crud.mindmap import (
    get_user_mindmaps,
    get_mindmap,
    create_mindmap,
    update_mindmap,
    delete_mindmap,
)
from app.services.mindmap_service import generate_mindmap_graph

router = APIRouter(
    prefix="/mindmaps",
    tags=["Mindmaps"],
)


@router.get("/", response_model=List[MindmapResponse])
def list_mindmaps(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return get_user_mindmaps(db, current_user.id)


@router.get("/{mindmap_id}", response_model=MindmapResponse)
def get_mindmap_detail(
    mindmap_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    mindmap = get_mindmap(db, mindmap_id)
    if not mindmap or mindmap.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mindmap not found")
    return mindmap


@router.post("/", response_model=MindmapResponse, status_code=status.HTTP_201_CREATED)
def create_new_mindmap(
    mindmap_in: MindmapCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return create_mindmap(db, current_user.id, mindmap_in)


@router.put("/{mindmap_id}", response_model=MindmapResponse)
def update_existing_mindmap(
    mindmap_id: int,
    mindmap_in: MindmapUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    mindmap = get_mindmap(db, mindmap_id)
    if not mindmap or mindmap.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mindmap not found")
    return update_mindmap(db, mindmap, mindmap_in)


@router.delete("/{mindmap_id}", status_code=status.HTTP_200_OK)
def remove_mindmap(
    mindmap_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    mindmap = get_mindmap(db, mindmap_id)
    if not mindmap or mindmap.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mindmap not found")
    delete_mindmap(db, mindmap)
    return {"message": "Mindmap deleted successfully", "id": mindmap_id}


@router.post("/generate", response_model=MindmapResponse)
def generate_mindmap_ai(
    payload: AIGenerateMindmapRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    topic_name = payload.topic or payload.title
    title, graph_obj = generate_mindmap_graph(
        db=db,
        user_id=current_user.id,
        document_id=payload.document_id,
        topic=topic_name,
    )

    mindmap_in = MindmapCreate(
        title=title,
        nodes_json=json.dumps(graph_obj),
        document_id=payload.document_id,
    )
    return create_mindmap(db, current_user.id, mindmap_in)
