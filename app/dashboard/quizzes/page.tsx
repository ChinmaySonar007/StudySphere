"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  HelpCircle,
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Loader2,
  X,
  RotateCcw,
  FileText,
  ExternalLink,
  Layers,
} from "lucide-react";

interface DocumentItem {
  id: number;
  original_filename: string;
  status: string;
}

interface QuizQuestion {
  id: number;
  quiz_id: number;
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  citation?: string;
}

interface Quiz {
  id: number;
  user_id: number;
  title: string;
  document_id?: number | null;
  total_questions: number;
  high_score: number;
  created_at: string;
  questions: QuizQuestion[];
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function isAnswerMatch(chosen: string, correct: string): boolean {
  if (!chosen || !correct) return false;
  const a = chosen.trim();
  const b = correct.trim();
  return a === b || a.startsWith(b) || b.startsWith(a);
}

function parsePageNumber(citationStr?: string): number {
  if (!citationStr) return 1;
  const match = citationStr.match(/\d+/);
  return match ? parseInt(match[0], 10) : 1;
}

export default function QuizzesPage() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Quiz State
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [showMissedOnly, setShowMissedOnly] = useState(false);
  const [creatingFlashcards, setCreatingFlashcards] = useState(false);
  const [pdfModalPage, setPdfModalPage] = useState<number | null>(null);

  // AI Generator Modal
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiDocId, setAiDocId] = useState<number | null>(null);
  const [aiNumQs, setAiNumQs] = useState(5);
  const [generatingAi, setGeneratingAi] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [quizzesRes, docsRes] = await Promise.all([
        api.get<Quiz[]>("/quizzes/"),
        api.get<DocumentItem[]>("/documents/"),
      ]);
      setQuizzes(quizzesRes || []);
      setDocuments(docsRes || []);
    } catch (err) {
      console.error("Failed to load quiz data:", err);
    } finally {
      setLoading(false);
    }
  }

  const handleDeleteQuiz = async (quizId: number) => {
    if (!confirm("Are you sure you want to delete this quiz?")) return;
    try {
      await api.delete(`/quizzes/${quizId}`);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      if (activeQuiz?.id === quizId) setActiveQuiz(null);
    } catch (err: any) {
      alert(err.message || "Failed to delete quiz.");
    }
  };

  const handleSelectAnswer = (qIndex: number, option: string) => {
    // Lock selection once answered for instant NotebookLM feedback
    if (isSubmitted || selectedAnswers[qIndex] !== undefined) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [qIndex]: option,
    }));
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    let score = 0;
    activeQuiz.questions.forEach((q, idx) => {
      if (isAnswerMatch(selectedAnswers[idx] || "", q.correct_answer)) {
        score += 1;
      }
    });

    setQuizScore(score);
    setIsSubmitted(true);
    setShowMissedOnly(false);

    try {
      const updated = await api.post<Quiz>(`/quizzes/${activeQuiz.id}/submit`, { score });
      setActiveQuiz(updated);
      setQuizzes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    } catch (err) {
      console.error("Failed to save score:", err);
    }
  };

  const handleCreateFlashcardsFromMissed = async () => {
    if (!activeQuiz) return;
    const missed = activeQuiz.questions.filter(
      (q, idx) => !isAnswerMatch(selectedAnswers[idx] || "", q.correct_answer)
    );
    const targetQuestions = missed.length > 0 ? missed : activeQuiz.questions;

    try {
      setCreatingFlashcards(true);
      await api.post("/flashcards/decks", {
        title: `Review: ${activeQuiz.title}`,
        description: `Generated from ${missed.length > 0 ? `${missed.length} missed` : "all"} quiz questions`,
        document_id: activeQuiz.document_id || null,
        cards: targetQuestions.map((q) => ({
          front: q.question,
          back: `${q.correct_answer}${q.explanation ? `\n\n${q.explanation}` : ""}`,
          is_mastered: false,
        })),
      });
      router.push("/dashboard/flashcards");
    } catch (err: any) {
      alert(err.message || "Failed to create flashcard deck.");
    } finally {
      setCreatingFlashcards(false);
    }
  };

  const handleGenerateAiQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDocId) return;

    try {
      setGeneratingAi(true);
      const newQuiz = await api.post<Quiz>("/quizzes/generate", {
        document_id: aiDocId,
        num_questions: aiNumQs,
      });
      setQuizzes((prev) => [newQuiz, ...prev]);
      setIsAiModalOpen(false);
      setActiveQuiz(newQuiz);
      setCurrentQIndex(0);
      setSelectedAnswers({});
      setIsSubmitted(false);
      setShowMissedOnly(false);
    } catch (err: any) {
      alert(err.message || "Failed to generate quiz.");
    } finally {
      setGeneratingAi(false);
    }
  };

  // Active Quiz View
  if (activeQuiz) {
    const currentQ = activeQuiz.questions[currentQIndex];
    const totalQs = activeQuiz.questions.length;
    const selectedOpt = selectedAnswers[currentQIndex];
    const hasAnsweredCurrent = selectedOpt !== undefined;
    const authToken = getToken();
    const missedCount = activeQuiz.questions.filter(
      (q, idx) => !isAnswerMatch(selectedAnswers[idx] || "", q.correct_answer)
    ).length;

    const displayedQuestions = showMissedOnly
      ? activeQuiz.questions
          .map((q, idx) => ({ q, idx }))
          .filter(({ q, idx }) => !isAnswerMatch(selectedAnswers[idx] || "", q.correct_answer))
      : activeQuiz.questions.map((q, idx) => ({ q, idx }));

    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Top Navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              setActiveQuiz(null);
              setIsSubmitted(false);
              setSelectedAnswers({});
              setPdfModalPage(null);
            }}
            className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Back to Quizzes</span>
          </button>

          <button
            onClick={() => handleDeleteQuiz(activeQuiz.id)}
            className="p-2 rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
          >
            <Trash2 size={16} />
          </button>
        </div>

        {/* Title Card */}
        <div className="bg-white dark:bg-[#1e1f20] p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-100">
              {activeQuiz.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Question {currentQIndex + 1} of {totalQs}
            </p>
          </div>

          <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 px-3.5 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <Award size={16} />
            <span>High Score: {activeQuiz.high_score} / {totalQs}</span>
          </div>
        </div>

        {/* Quiz Submission Result Report */}
        {isSubmitted ? (
          <div className="bg-white dark:bg-[#1e1f20] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-zinc-800 text-center space-y-6">
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              <Award size={34} />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-zinc-100">
                Score: {quizScore} / {totalQs} ({Math.round((quizScore / totalQs) * 100)}%)
              </h2>
              <p className="text-slate-500 dark:text-zinc-400 text-sm">
                {missedCount === 0
                  ? "Perfect score! You mastered every concept in this quiz."
                  : `You missed ${missedCount} question${missedCount === 1 ? "" : "s"}. Review explanations or turn weak areas into flashcards.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {missedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowMissedOnly((prev) => !prev)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-500 transition cursor-pointer"
                >
                  {showMissedOnly ? "Show All Questions" : `Review Missed Questions (${missedCount})`}
                </button>
              )}

              <button
                type="button"
                onClick={handleCreateFlashcardsFromMissed}
                disabled={creatingFlashcards}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                {creatingFlashcards ? <Loader2 size={14} className="animate-spin" /> : <Layers size={14} />}
                <span>Generate Flashcards from Weak Areas</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSubmitted(false);
                  setSelectedAnswers({});
                  setCurrentQIndex(0);
                  setShowMissedOnly(false);
                }}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>Retake Quiz</span>
              </button>
            </div>

            {/* Answer Breakdown */}
            <div className="text-left space-y-4 pt-4 border-t border-slate-100 dark:border-zinc-800">
              <h3 className="font-bold text-slate-900 dark:text-zinc-100 text-sm">
                Question Breakdown &amp; Source Citations:
              </h3>
              {displayedQuestions.map(({ q, idx }) => {
                const userChoice = selectedAnswers[idx] || "Unanswered";
                const isCorrect = isAnswerMatch(userChoice, q.correct_answer);

                return (
                  <div
                    key={q.id || idx}
                    className={`p-4 rounded-2xl border text-xs space-y-2 ${
                      isCorrect
                        ? "bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60"
                        : "bg-red-50/50 dark:bg-red-950/25 border-red-200 dark:border-red-900/60"
                    }`}
                  >
                    <div className="flex items-start gap-2 font-bold text-slate-800 dark:text-zinc-100">
                      {isCorrect ? (
                        <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      )}
                      <span>
                        Q{idx + 1}: {q.question}
                      </span>
                    </div>

                    <div className="pl-6 space-y-1.5 text-slate-600 dark:text-zinc-300">
                      <p>
                        Your Answer: <span className="font-semibold">{userChoice}</span>
                      </p>
                      {!isCorrect && (
                        <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Correct Answer: {q.correct_answer}
                        </p>
                      )}
                      {q.explanation && (
                        <p className="text-slate-600 dark:text-zinc-300 mt-1 bg-white dark:bg-[#131314] p-2.5 rounded-lg border border-slate-200/60 dark:border-zinc-800">
                          {q.explanation}
                        </p>
                      )}
                      {q.citation && activeQuiz.document_id && (
                        <button
                          type="button"
                          onClick={() => setPdfModalPage(parsePageNumber(q.citation))}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition cursor-pointer"
                        >
                          <FileText size={12} />
                          <span>View in Source: {q.citation}</span>
                          <ExternalLink size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Active Question Card with Instant Feedback */
          <div className="bg-white dark:bg-[#1e1f20] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-6">
            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-xs font-bold">
                Question {currentQIndex + 1}
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 leading-relaxed">
                {currentQ?.question}
              </h2>
            </div>

            {/* Options List (A, B, C, D) */}
            <div className="space-y-3">
              {currentQ?.options.map((opt, oIdx) => {
                const letter = String.fromCharCode(65 + oIdx);
                const isSelected = selectedOpt === opt;
                const isOptionCorrect = isAnswerMatch(opt, currentQ.correct_answer);

                let cardStyle =
                  "border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600";

                if (hasAnsweredCurrent) {
                  if (isOptionCorrect) {
                    cardStyle =
                      "border-emerald-500 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100";
                  } else if (isSelected && !isOptionCorrect) {
                    cardStyle =
                      "border-red-500 dark:border-red-500 bg-red-50/70 dark:bg-red-950/35 text-red-950 dark:text-red-100";
                  } else {
                    cardStyle =
                      "border-slate-200 dark:border-zinc-800 bg-[#f9fafb]/60 dark:bg-[#131314]/60 text-slate-400 dark:text-zinc-500 opacity-75";
                  }
                }

                return (
                  <button
                    key={oIdx}
                    type="button"
                    disabled={hasAnsweredCurrent}
                    onClick={() => handleSelectAnswer(currentQIndex, opt)}
                    className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl border text-left text-sm font-medium transition ${cardStyle} ${
                      hasAnsweredCurrent ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#1e1f20] text-xs font-bold text-slate-700 dark:text-zinc-200">
                        {letter}
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </div>

                    <div className="shrink-0">
                      {hasAnsweredCurrent && isOptionCorrect && (
                        <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />
                      )}
                      {hasAnsweredCurrent && isSelected && !isOptionCorrect && (
                        <XCircle size={18} className="text-red-600 dark:text-red-400" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Instant Explanation Drawer */}
            {hasAnsweredCurrent && (
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`text-xs font-bold flex items-center gap-1.5 ${
                      isAnswerMatch(selectedOpt, currentQ.correct_answer)
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {isAnswerMatch(selectedOpt, currentQ.correct_answer) ? (
                      <>
                        <CheckCircle2 size={15} /> Correct!
                      </>
                    ) : (
                      <>
                        <XCircle size={15} /> Incorrect — Correct answer highlighted above
                      </>
                    )}
                  </span>

                  {currentQ.citation && activeQuiz.document_id && (
                    <button
                      type="button"
                      onClick={() => setPdfModalPage(parsePageNumber(currentQ.citation))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition cursor-pointer"
                    >
                      <FileText size={12} />
                      <span>View in Source: {currentQ.citation}</span>
                      <ExternalLink size={11} />
                    </button>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                  {currentQ.explanation || "Grounded directly in the course material."}
                </p>
              </div>
            )}

            {/* Navigation & Submit Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-zinc-800">
              <button
                onClick={() => setCurrentQIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentQIndex === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft size={16} />
                <span>Previous</span>
              </button>

              {currentQIndex === totalQs - 1 ? (
                <button
                  onClick={handleSubmitQuiz}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 size={16} />
                  <span>Finish &amp; View Summary</span>
                </button>
              ) : (
                <button
                  onClick={() => setCurrentQIndex((prev) => Math.min(totalQs - 1, prev + 1))}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Source PDF Page-Jump Modal */}
        {pdfModalPage !== null && activeQuiz.document_id && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
            onClick={() => setPdfModalPage(null)}
          >
            <div
              className="flex flex-col w-full max-w-5xl h-[85vh] rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-5 py-3 bg-slate-50 dark:bg-[#131314]">
                <div className="flex items-center gap-2">
                  <FileText size={16} className="text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    Source Verification — Page {pdfModalPage}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPdfModalPage(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-zinc-800 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 bg-slate-100 dark:bg-zinc-900">
                <iframe
                  title="Quiz Source Verification"
                  src={`${API_BASE_URL}/documents/${activeQuiz.document_id}/file?token=${encodeURIComponent(
                    authToken || ""
                  )}#page=${pdfModalPage}`}
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Quiz Hub View
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-700 to-indigo-800 p-8 text-white shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-emerald-100 backdrop-blur-md">
            <HelpCircle size={14} className="text-yellow-300" />
            <span>AI Knowledge Assessment</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Practice Quizzes</h1>
          <p className="text-emerald-100 text-sm max-w-xl">
            Test comprehension with source-grounded explanations, plausible distractors, and instant page citations.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="flex items-center gap-2 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-md px-5 py-3 text-sm font-semibold transition border border-white/20 shadow-md cursor-pointer"
          >
            <Sparkles size={18} className="text-yellow-300" />
            <span>Generate AI Quiz</span>
          </button>
        </div>
      </div>

      {/* Quizzes List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600 dark:text-emerald-400" />
        </div>
      ) : quizzes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/50 dark:bg-[#1e1f20]/50 p-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 mb-4">
            <HelpCircle size={28} />
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-zinc-100">No quizzes generated yet</h3>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-md">
            Select an uploaded study document and let AI create a practice quiz for you.
          </p>
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="mt-6 flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
          >
            <Sparkles size={14} />
            <span>Generate Quiz with AI</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {quizzes.map((quiz) => {
            const qCount = quiz.questions.length;
            return (
              <div
                key={quiz.id}
                onClick={() => {
                  setActiveQuiz(quiz);
                  setCurrentQIndex(0);
                  setSelectedAnswers({});
                  setIsSubmitted(false);
                  setShowMissedOnly(false);
                }}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white transition">
                      <HelpCircle size={20} />
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteQuiz(quiz.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100 line-clamp-1 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
                    {quiz.title}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                    {qCount} Questions • Multiple Choice
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 rounded-xl">
                    <Award size={14} />
                    <span>Best: {quiz.high_score} / {qCount}</span>
                  </div>

                  <span className="text-xs text-slate-400 dark:text-zinc-500">
                    {new Date(quiz.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AI Quiz Generator Modal */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                  <Sparkles size={20} />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">AI Quiz Generator</h2>
              </div>
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGenerateAiQuiz} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Select Source Document *
                </label>
                {documents.length === 0 ? (
                  <p className="text-xs text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200 dark:border-amber-900/60">
                    No documents uploaded yet. Please upload a PDF first from Documents tab.
                  </p>
                ) : (
                  <select
                    required
                    value={aiDocId || ""}
                    onChange={(e) => setAiDocId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">Select a document...</option>
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.original_filename} ({doc.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Number of Questions
                </label>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={aiNumQs}
                  onChange={(e) => setAiNumQs(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsAiModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingAi || !aiDocId}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {generatingAi ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Generating Quiz...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} />
                      <span>Build Quiz</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
