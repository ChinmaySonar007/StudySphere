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
from app.services.rag_service import query_rag_pipeline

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
    target_num = max(2, min(payload.num_questions, 15))

    prompt = (
        f"Generate a {target_num}-question multiple-choice quiz based on the document context.\n"
        "Return ONLY a JSON array of objects with this exact format:\n"
        "[\n"
        "  {\n"
        '    "question": "Question text here?",\n'
        '    "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],\n'
        '    "correct_answer": "A) Option 1",\n'
        '    "explanation": "Brief explanation of the answer."\n'
        "  }\n"
        "]\n"
        f"Ensure there are EXACTLY {target_num} questions."
    )

    rag_result = query_rag_pipeline(
        db=db,
        user_id=current_user.id,
        query=prompt,
        document_id=payload.document_id,
        top_k=12,
    )

    answer_text = rag_result.get("answer", "")
    questions = []

    # 1. Try parsing JSON array directly
    try:
        cleaned_json_text = answer_text
        if "```json" in cleaned_json_text:
            cleaned_json_text = cleaned_json_text.split("```json")[1].split("```")[0].strip()
        elif "```" in cleaned_json_text:
            cleaned_json_text = cleaned_json_text.split("```")[1].split("```")[0].strip()

        json_match = re.search(r'\[\s*\{.*\}\s*\]', cleaned_json_text, re.DOTALL)
        if json_match:
            raw_data = json.loads(json_match.group(0))
        else:
            raw_data = json.loads(cleaned_json_text)

        if isinstance(raw_data, list):
            for item in raw_data:
                if isinstance(item, dict) and "question" in item and "options" in item:
                    q_text = str(item.get("question", "")).strip()
                    opts = [str(o).strip() for o in item.get("options", []) if str(o).strip()]
                    corr = str(item.get("correct_answer", "")).strip() or (opts[0] if opts else "A")
                    expl = str(item.get("explanation", "")).strip() or "Based on document context."

                    if q_text and len(opts) >= 2:
                        questions.append(QuizQuestionBase(
                            question=q_text,
                            options=opts,
                            correct_answer=corr,
                            explanation=expl,
                        ))
    except Exception as json_err:
        print(f"JSON quiz parsing note: {json_err}")

    # 2. If JSON parsing yielded no questions, try regex text parsing
    if not questions:
        blocks = re.split(r'(?=\n(?:Q:|\d+[\.\)]\s*Q:|\d+[\.\)]\s*What|\d+[\.\)]))', answer_text)

        for block in blocks:
            block_clean = block.strip()
            if not block_clean:
                continue
            
            q_match = re.search(r'(?:Q:|\d+[\.\)]\s*)(.*?)(?=\n[A-D][\.\)]|\n[1-4][\.\)])', block_clean, re.DOTALL)
            options = re.findall(r'([A-D1-4][\.\)]\s*.*?)(?=\n[A-D1-4][\.\)]|\nCORRECT|\nEXPLANATION|\Z)', block_clean, re.DOTALL)
            correct_match = re.search(r'CORRECT:\s*([A-D]|.*?)(?=\n|\Z)', block_clean, re.IGNORECASE)
            expl_match = re.search(r'EXPLANATION:\s*(.*?)(?=\n\n|\Z)', block_clean, re.DOTALL | re.IGNORECASE)

            if q_match and len(options) >= 2:
                q_text = q_match.group(1).strip()
                clean_opts = [opt.strip() for opt in options]
                corr_ans = correct_match.group(1).strip() if correct_match else clean_opts[0]
                explanation = expl_match.group(1).strip() if expl_match else "Based on document analysis."

                questions.append(QuizQuestionBase(
                    question=q_text,
                    options=clean_opts,
                    correct_answer=corr_ans,
                    explanation=explanation,
                ))

    # 3. If questions are still fewer than target_num, generate document-driven fallback questions up to target_num
    if len(questions) < target_num:
        doc_title = "Uploaded Document"
        if payload.document_id:
            from app.crud.document import get_document
            doc_obj = get_document(db, payload.document_id)
            if doc_obj:
                doc_title = doc_obj.original_filename

        sents = [s.strip() for s in re.split(r'(?<=[.!?])\s+', answer_text) if len(s.strip()) > 25]
        existing_q_texts = {q.question for q in questions}

        for idx, sentence in enumerate(sents):
            if len(questions) >= target_num:
                break
            
            from app.services.rag_service import extract_qa_from_sentence
            q_text, a_text = extract_qa_from_sentence(sentence)
            if q_text in existing_q_texts:
                continue
            existing_q_texts.add(q_text)

            opts = [
                f"A) {a_text}",
                f"B) Alternative interpretation from {doc_title}",
                "C) Unrelated concept not supported by text",
                "D) None of the above"
            ]

            questions.append(QuizQuestionBase(
                question=q_text,
                options=opts,
                correct_answer=opts[0],
                explanation=f"Derived from document analysis: '{sentence[:90]}...'"
            ))

        while len(questions) < target_num:
            q_num = len(questions) + 1
            questions.append(QuizQuestionBase(
                question=f"Question {q_num}: Which key topic is highlighted in {doc_title}?",
                options=[
                    "A) Core concepts and primary principles",
                    "B) Secondary observational details",
                    "C) Background reference information",
                    "D) All of the above"
                ],
                correct_answer="D) All of the above",
                explanation="Covered throughout document material."
            ))

    questions = questions[:target_num]

    quiz_title = payload.title or f"AI Practice Quiz ({len(questions)} Qs)"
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
