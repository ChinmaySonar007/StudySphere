import json
import re
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.schemas.quiz import (
    QuizResponse,
    QuizCreate,
    QuizQuestionBase,
    AIGenerateQuizRequest,
    SubmitQuizResultRequest,
)
from app.crud.quiz import (
    get_user_quizzes,
    get_quiz,
    create_quiz,
    update_quiz_score,
    delete_quiz,
)
from app.services.quiz_service import generate_quiz_questions

router = APIRouter(
    prefix="/quizzes",
    tags=["Quizzes"],
)


@router.get("/", response_model=List[QuizResponse])
def list_quizzes(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    quizzes = get_user_quizzes(db, current_user.id)
    # Parse questions options_json into python lists for Pydantic response
    for q in quizzes:
        for question in q.questions:
            try:
                question.options = json.loads(question.options_json)
            except Exception:
                question.options = []
    return quizzes


@router.get("/{quiz_id}", response_model=QuizResponse)
def get_quiz_detail(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    quiz = get_quiz(db, quiz_id)
    if not quiz or quiz.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found")
    
    for question in quiz.questions:
        try:
            question.options = json.loads(question.options_json)
        except Exception:
            question.options = []
    return quiz


@router.post("/", response_model=QuizResponse, status_code=status.HTTP_201_CREATED)
def create_new_quiz(
    quiz_in: QuizCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    quiz = create_quiz(db, current_user.id, quiz_in)
    for question in quiz.questions:
        try:
            question.options = json.loads(question.options_json)
        except Exception:
            question.options = []
    return quiz


@router.post("/{quiz_id}/submit", response_model=QuizResponse)
def submit_quiz_score(
    quiz_id: int,
    payload: SubmitQuizResultRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    quiz = get_quiz(db, quiz_id)
    if not quiz or quiz.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found")
    
    updated = update_quiz_score(db, quiz, payload.score)
    for question in updated.questions:
        try:
            question.options = json.loads(question.options_json)
        except Exception:
            question.options = []
    return updated


@router.delete("/{quiz_id}", status_code=status.HTTP_200_OK)
def remove_quiz(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    quiz = get_quiz(db, quiz_id)
    if not quiz or quiz.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found")
    delete_quiz(db, quiz)
    return {"message": "Quiz deleted successfully", "id": quiz_id}


@router.post("/generate", response_model=QuizResponse)
def generate_quiz_ai(
    payload: AIGenerateQuizRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    quiz_title, questions = generate_quiz_questions(
        db=db,
        user_id=current_user.id,
        document_id=payload.document_id,
        num_questions=payload.num_questions,
        custom_title=payload.title,
    )

    if not questions:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not generate quiz questions from this document. Verify the file has finished indexing and an AI API key is configured.",
        )

    quiz_in = QuizCreate(
        title=quiz_title,
        document_id=payload.document_id,
        questions=questions,
    )
    quiz = create_quiz(db, current_user.id, quiz_in)

    for question in quiz.questions:
        try:
            question.options = json.loads(question.options_json)
        except Exception:
            question.options = []

    return quiz
