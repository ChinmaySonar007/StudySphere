"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckSquare,
  Square,
  Upload,
  Loader2,
  Sparkles,
  FileText,
  NotebookPen,
  Headphones,
  Play,
  Pause,
  Volume2,
  Brain,
  ClipboardCheck,
  Network,
  RefreshCw,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ThemeToggle from "@/components/landing/ThemeToggle";
import Message, { ChatMessage, Citation } from "@/components/chat/Message";
import ChatInput from "@/components/chat/ChatInput";
import CitationModal from "@/components/chat/CitationModal";

interface DocumentItem {
  id: number;
  filename: string;
  original_filename: string;
  file_type: string;
  status: string;
}

interface NoteItem {
  id: number;
  title: string;
  content: string;
  category: string;
  created_at: string;
}

interface PodcastTurn {
  speaker: string;
  text: string;
}

interface AudioOverviewData {
  title: string;
  script: PodcastTurn[];
  audio_url: string | null;
  tts_engine: string;
}

interface UserProfile {
  full_name?: string;
  email?: string;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function NotebookWorkspacePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Desktop collapsible panels + mobile tab switcher
  const [isSourcesOpen, setIsSourcesOpen] = useState(true);
  const [isStudioOpen, setIsStudioOpen] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<"sources" | "chat" | "studio">("chat");

  // User initial for minimal top bar
  const [userInitial, setUserInitial] = useState("S");

  // Sources State (Left Panel)
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Grounded Chat State (Center Panel)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  // Studio State (Right Panel)
  const [studioTab, setStudioTab] = useState<"notes" | "audio" | "tools">("notes");
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [generatingNote, setGeneratingNote] = useState(false);

  // Audio Overview State
  const [audioData, setAudioData] = useState<AudioOverviewData | null>(null);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeTurnIdx, setActiveTurnIdx] = useState<number | null>(null);

  const loadDocuments = useCallback(async () => {
    if (!getToken()) return;
    try {
      setLoadingDocs(true);
      const data = await api.get<DocumentItem[]>("/documents/");
      const list = data || [];
      setDocuments(list);
      setSelectedDocIds((prev) => {
        if (prev.length > 0) return prev;
        return list.filter((d) => d.status === "READY").map((d) => d.id);
      });
    } catch (err) {
      console.error("Failed to load sources:", err);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  const loadNotes = useCallback(async () => {
    if (!getToken()) return;
    try {
      setLoadingNotes(true);
      const data = await api.get<NoteItem[]>("/notes/");
      setNotes(data || []);
    } catch (err) {
      console.error("Failed to load notes:", err);
    } finally {
      setLoadingNotes(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
    loadNotes();
    if (getToken()) {
      api
        .get<UserProfile>("/users/me")
        .then((u) => {
          const name = u?.full_name?.trim() || u?.email?.trim() || "S";
          setUserInitial(name.charAt(0).toUpperCase());
        })
        .catch(() => {});
    }
  }, [loadDocuments, loadNotes]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatLoading]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSource = (id: number) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAllSources = () => {
    if (selectedDocIds.length === documents.length) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(documents.map((d) => d.id));
    }
  };

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append("file", file);
      const uploaded = await api.upload<DocumentItem>("/documents/upload", formData);
      await loadDocuments();
      if (uploaded?.id) {
        setSelectedDocIds((prev) => [...new Set([...prev, uploaded.id])]);
      }
    } catch (err: any) {
      alert(err.message || "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSendQuery = async (query: string) => {
    if (!query.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: query,
      createdAt: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatLoading(true);

    try {
      const response = await api.post<any>("/documents/query", {
        query,
        document_ids: selectedDocIds.length > 0 ? selectedDocIds : null,
      });

      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: response.answer || "No response generated.",
        citations: response.citations || [],
        createdAt: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: `⚠️ ${err.message || "Failed to query sources."}`,
          createdAt: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSaveResponseAsNote = async (content: string) => {
    try {
      const firstLine =
        content
          .split("\n")
          .find((l) => l.trim().length > 0)
          ?.replace(/^#+\s*/, "")
          .slice(0, 60) || "Pinned Study Note";

      const created = await api.post<NoteItem>("/notes/", {
        title: firstLine,
        content,
        category: "Notebook Pin",
        tags: "notebook,rag",
        document_id: selectedDocIds[0] || null,
      });
      setNotes((prev) => [created, ...prev]);
      setStudioTab("notes");
      setIsStudioOpen(true);
      setMobilePanel("studio");
    } catch (err: any) {
      alert(err.message || "Failed to pin note.");
    }
  };

  const handleGenerateStudyGuide = async () => {
    if (selectedDocIds.length === 0) {
      alert("Please select at least one source in the Sources panel first.");
      return;
    }
    try {
      setGeneratingNote(true);
      const created = await api.post<NoteItem>("/notes/generate-ai", {
        document_id: selectedDocIds[0],
        topic: "Structured Study Guide & Exam Key Takeaways",
      });
      setNotes((prev) => [created, ...prev]);
    } catch (err: any) {
      alert(err.message || "Failed to generate study guide.");
    } finally {
      setGeneratingNote(false);
    }
  };

  const handleDeleteNote = async (id: number) => {
    try {
      await api.delete(`/notes/${id}`);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err: any) {
      alert(err.message || "Failed to delete note.");
    }
  };

  const handleGenerateAudioOverview = async () => {
    try {
      setGeneratingAudio(true);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        setActiveTurnIdx(null);
      }
      const data = await api.post<AudioOverviewData>("/documents/audio-overview", {
        document_ids: selectedDocIds.length > 0 ? selectedDocIds : null,
      });
      setAudioData(data);
    } catch (err: any) {
      alert(err.message || "Failed to generate Audio Overview.");
    } finally {
      setGeneratingAudio(false);
    }
  };

  const playBrowserPodcast = () => {
    if (
      !audioData?.script?.length ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setActiveTurnIdx(null);
      return;
    }

    window.speechSynthesis.cancel();
    setIsSpeaking(true);
    const voices = window.speechSynthesis.getVoices();

    let current = 0;
    const speakNext = () => {
      if (current >= audioData.script.length) {
        setIsSpeaking(false);
        setActiveTurnIdx(null);
        return;
      }

      const turn = audioData.script[current];
      setActiveTurnIdx(current);
      const utterance = new SpeechSynthesisUtterance(turn.text);
      utterance.rate = 1.02;
      utterance.pitch = turn.speaker.toLowerCase() === "sam" ? 1.12 : 0.94;
      if (voices.length > 1) {
        utterance.voice =
          turn.speaker.toLowerCase() === "sam" ? voices[1] : voices[0];
      }
      utterance.onend = () => {
        current += 1;
        speakNext();
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setActiveTurnIdx(null);
      };
      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#f9fafb] dark:bg-[#131314]">
      {/* 1. Minimal Distraction-Free NotebookLM Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-4 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard"
            aria-label="Back to workspace overview"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors shrink-0"
          >
            <ArrowLeft size={15} />
          </Link>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
              <BookOpen size={15} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                StudySphere Notebook
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                {selectedDocIds.length} of {documents.length} sources active
              </p>
            </div>
          </div>
        </div>

        {/* Desktop Quick Panel Toggles */}
        <div className="hidden lg:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsSourcesOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              isSourcesOpen
                ? "border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                : "border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 hover:border-slate-400 dark:hover:border-zinc-600"
            }`}
          >
            {isSourcesOpen ? <PanelLeftClose size={13} /> : <PanelLeftOpen size={13} />}
            <span>Sources</span>
          </button>

          <button
            type="button"
            onClick={() => setIsStudioOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              isStudioOpen
                ? "border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                : "border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 hover:border-slate-400 dark:hover:border-zinc-600"
            }`}
          >
            <span>Studio</span>
            {isStudioOpen ? <PanelRightClose size={13} /> : <PanelRightOpen size={13} />}
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <Link
            href="/dashboard/profile"
            aria-label="Open profile"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
          >
            {userInitial}
          </Link>
        </div>
      </header>

      {/* Mobile Panel Switcher */}
      <div
        role="tablist"
        aria-label="Notebook workspace panels"
        className="flex lg:hidden mx-3 mt-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-1 gap-1"
      >
        {(["sources", "chat", "studio"] as const).map((panel) => (
          <button
            key={panel}
            type="button"
            role="tab"
            aria-selected={mobilePanel === panel}
            onClick={() => setMobilePanel(panel)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-medium capitalize transition-colors ${
              mobilePanel === panel
                ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                : "text-slate-500 dark:text-zinc-400"
            }`}
          >
            {panel}
          </button>
        ))}
      </div>

      {/* 2. Main 3-Panel Collapsible Workspace */}
      <div className="relative flex flex-1 min-h-0 gap-3 p-3 sm:p-4 overflow-hidden">
        {/* ================= LEFT PANE: SOURCES ================= */}
        {isSourcesOpen ? (
          <aside
            aria-label="Sources library"
            className={`${
              mobilePanel === "sources" ? "flex w-full" : "hidden"
            } lg:flex lg:w-72 xl:w-80 shrink-0 flex-col min-h-0 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] overflow-hidden`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Sources
                </span>
                <Badge
                  variant="secondary"
                  className="h-5 rounded-md px-1.5 text-[10px] bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300"
                >
                  {documents.length}
                </Badge>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="h-7 gap-1 rounded-lg px-2 text-xs"
                >
                  {uploading ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Upload size={12} aria-hidden="true" />
                  )}
                  <span>Add</span>
                </Button>
                <button
                  type="button"
                  onClick={() => setIsSourcesOpen(false)}
                  aria-label="Collapse Sources panel"
                  title="Collapse Sources"
                  className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  <PanelLeftClose size={15} />
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.pptx,.txt,.md,.csv,.json"
                aria-label="Upload study source"
                className="hidden"
                onChange={handleQuickUpload}
              />
            </div>

            {documents.length > 0 && (
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800/80 px-3.5 py-2">
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {selectedDocIds.length} selected
                </span>
                <button
                  type="button"
                  onClick={toggleAllSources}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {selectedDocIds.length === documents.length ? "Deselect all" : "Select all"}
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {loadingDocs ? (
                <div className="flex items-center justify-center py-10 text-slate-400">
                  <Loader2 size={18} className="animate-spin" />
                </div>
              ) : documents.length === 0 ? (
                <div className="text-center py-10 px-3">
                  <FileText
                    size={24}
                    className="mx-auto text-slate-300 dark:text-zinc-600 mb-2"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No sources yet. Add PDFs, slides, or notes to begin.
                  </p>
                </div>
              ) : (
                documents.map((doc) => {
                  const checked = selectedDocIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleSource(doc.id)}
                      className={`w-full flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        checked
                          ? "border-slate-400 dark:border-zinc-600 bg-[#f9fafb] dark:bg-[#131314]"
                          : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] hover:border-slate-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      <span className="mt-0.5 text-indigo-600 dark:text-indigo-400 shrink-0">
                        {checked ? (
                          <CheckSquare size={15} aria-hidden="true" />
                        ) : (
                          <Square
                            size={15}
                            className="text-slate-300 dark:text-zinc-600"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-800 dark:text-zinc-100 truncate">
                          {doc.original_filename}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
                          {doc.file_type?.replace(".", "").toUpperCase()} • {doc.status}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        ) : (
          /* Floating Restore Trigger for Left Sources Pane */
          <div className="hidden lg:flex items-start pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsSourcesOpen(true)}
              aria-label="Open Sources panel"
              title="Open Sources panel"
              className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-2.5 py-3 text-slate-600 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <PanelLeftOpen size={16} />
              <span className="text-[11px] font-medium [writing-mode:vertical-rl] rotate-180">
                Sources ({selectedDocIds.length})
              </span>
            </button>
          </div>
        )}

        {/* ================= CENTER PANE: CHAT (AUTO-EXPANDS) ================= */}
        <main
          aria-label="Grounded research chat"
          className={`${
            mobilePanel === "chat" ? "flex" : "hidden"
          } lg:flex flex-1 min-w-0 flex-col min-h-0 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] overflow-hidden`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Sparkles
                size={14}
                className="text-indigo-600 dark:text-indigo-400"
                aria-hidden="true"
              />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Chat
              </h2>
              <span className="text-xs text-slate-400 dark:text-zinc-500">
                • Grounded in {selectedDocIds.length} source{selectedDocIds.length === 1 ? "" : "s"}
              </span>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#f9fafb]/60 dark:bg-[#131314]/60">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center px-4 py-8">
                <div className="h-10 w-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                  <Sparkles size={18} aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Ask across your selected sources
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-md">
                  Every answer includes clickable [1] citations linked directly to your uploaded pages.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {[
                    "Provide a 3-bullet revision summary",
                    "Compare key protocols in a table",
                    "Generate 3 practice questions",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSendQuery(prompt)}
                      className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <Message
                  key={msg.id}
                  message={msg}
                  onSelectCitation={(cit) => setActiveCitation(cit)}
                  onSaveAsNote={handleSaveResponseAsNote}
                />
              ))
            )}

            {chatLoading && (
              <div className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] max-w-xs">
                <Loader2
                  size={15}
                  className="animate-spin text-indigo-600 dark:text-indigo-400"
                />
                <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
                  Synthesizing grounded citations...
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-slate-200 dark:border-zinc-800 p-3 bg-white dark:bg-[#1e1f20]">
            <ChatInput onSend={handleSendQuery} loading={chatLoading} />
          </div>
        </main>

        {/* ================= RIGHT PANE: STUDIO ================= */}
        {isStudioOpen ? (
          <aside
            aria-label="Studio tools"
            className={`${
              mobilePanel === "studio" ? "flex w-full" : "hidden"
            } lg:flex lg:w-80 xl:w-96 shrink-0 flex-col min-h-0 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] overflow-hidden`}
          >
            <div className="flex items-center gap-1.5 border-b border-slate-200 dark:border-zinc-800 px-3 py-2">
              <button
                type="button"
                onClick={() => setIsStudioOpen(false)}
                aria-label="Collapse Studio panel"
                title="Collapse Studio"
                className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <PanelRightClose size={15} />
              </button>

              <div
                role="tablist"
                aria-label="Studio sections"
                className="flex flex-1 items-center gap-1"
              >
                {[
                  { id: "notes", label: "Notes", icon: NotebookPen },
                  { id: "audio", label: "Audio", icon: Headphones },
                  { id: "tools", label: "Studio", icon: Sparkles },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = studioTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStudioTab(tab.id as any)}
                      className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                      }`}
                    >
                      <Icon size={13} aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div role="tabpanel" className="flex-1 overflow-y-auto p-4">
              {studioTab === "notes" && (
                <div className="space-y-3">
                  <Button
                    type="button"
                    onClick={handleGenerateStudyGuide}
                    disabled={generatingNote}
                    className="w-full gap-2 rounded-xl"
                  >
                    {generatingNote ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} aria-hidden="true" />
                    )}
                    <span>Generate Study Guide</span>
                  </Button>

                  {loadingNotes ? (
                    <div className="flex justify-center py-8">
                      <Loader2 size={18} className="animate-spin text-slate-400" />
                    </div>
                  ) : notes.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 dark:text-zinc-500 py-8">
                      Pin chat answers or generate a Study Guide to save notes here.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {notes.map((note) => (
                        <div
                          key={note.id}
                          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-3 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-zinc-100 line-clamp-1">
                              {note.title}
                            </h4>
                            <button
                              type="button"
                              aria-label={`Delete note ${note.title}`}
                              onClick={() => handleDeleteNote(note.id)}
                              className="text-slate-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-4 whitespace-pre-wrap">
                            {note.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {studioTab === "audio" && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-4 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#1e1f20] text-indigo-600 dark:text-indigo-400">
                        <Headphones size={16} aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          2-Host Audio Overview
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Conversational podcast grounded in your sources
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      onClick={handleGenerateAudioOverview}
                      disabled={generatingAudio}
                      className="w-full gap-2 rounded-xl"
                    >
                      {generatingAudio ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Generating Podcast...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw size={14} aria-hidden="true" />
                          <span>
                            {audioData ? "Regenerate Overview" : "Generate Audio Overview"}
                          </span>
                        </>
                      )}
                    </Button>
                  </div>

                  {audioData && (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-3 space-y-2.5">
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          {audioData.title}
                        </p>

                        {audioData.audio_url ? (
                          <audio
                            controls
                            className="w-full h-9"
                            src={`${API_BASE_URL}${audioData.audio_url}`}
                          />
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={playBrowserPodcast}
                            className="w-full gap-2 rounded-xl border-slate-200 dark:border-zinc-700"
                          >
                            {isSpeaking ? <Pause size={14} /> : <Play size={14} />}
                            <span>
                              {isSpeaking ? "Stop Playback" : "Play Audio (Browser TTS)"}
                            </span>
                            <Volume2 size={14} />
                          </Button>
                        )}
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Transcript
                        </p>
                        {audioData.script.map((turn, idx) => (
                          <div
                            key={idx}
                            className={`rounded-xl border p-2.5 text-xs transition-colors ${
                              activeTurnIdx === idx
                                ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30"
                                : "border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314]"
                            }`}
                          >
                            <span
                              className={`font-semibold ${
                                turn.speaker.toLowerCase() === "sam"
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-indigo-700 dark:text-indigo-400"
                              }`}
                            >
                              {turn.speaker}:{" "}
                            </span>
                            <span className="text-slate-700 dark:text-zinc-300">
                              {turn.text}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {studioTab === "tools" && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mb-2">
                    Open or generate interactive study artifacts:
                  </p>
                  {[
                    {
                      title: "Flashcard Decks",
                      desc: "Review & master key definitions",
                      href: "/dashboard/flashcards",
                      icon: Brain,
                    },
                    {
                      title: "Practice Quizzes",
                      desc: "AI-generated MCQs with scoring",
                      href: "/dashboard/quizzes",
                      icon: ClipboardCheck,
                    },
                    {
                      title: "Concept Mind Maps",
                      desc: "Interactive hierarchical trees & PDF jumps",
                      href: "/dashboard/mindmaps",
                      icon: Network,
                    },
                  ].map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.href}
                        type="button"
                        onClick={() => router.push(tool.href)}
                        className="w-full flex items-center gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-3 text-left hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#1e1f20] text-indigo-600 dark:text-indigo-400">
                          <Icon size={16} aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                            {tool.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {tool.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        ) : (
          /* Floating Restore Trigger for Right Studio Pane */
          <div className="hidden lg:flex items-start pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsStudioOpen(true)}
              aria-label="Open Studio panel"
              title="Open Studio panel"
              className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-2.5 py-3 text-slate-600 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <PanelRightOpen size={16} />
              <span className="text-[11px] font-medium [writing-mode:vertical-rl]">
                Studio
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Citation Inspector Modal */}
      <CitationModal
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </div>
  );
}
