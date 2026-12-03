"use client";

import { useState, useEffect, useRef } from "react";
import { Sparkles, Layers, Loader2, Trash2, BookOpen } from "lucide-react";
import Message, { ChatMessage, Citation } from "./Message";
import ChatInput from "./ChatInput";
import CitationModal from "./CitationModal";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";

interface DocumentItem {
  id: number;
  filename: string;
  original_filename: string;
  file_type: string;
  status: string;
}

interface ChatWindowProps {
  initialDocumentId?: number | null;
}

export default function ChatWindow({ initialDocumentId }: ChatWindowProps) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(
    initialDocumentId || null
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchingDocs, setFetchingDocs] = useState(true);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Load user documents
  useEffect(() => {
    async function loadDocs() {
      if (!getToken()) return;
      try {
        setFetchingDocs(true);
        const data = await api.get<DocumentItem[]>("/documents/");
        setDocuments(data || []);
        if (!selectedDocId && data && data.length > 0) {
          const readyDoc = data.find((d) => d.status === "READY") || data[0];
          setSelectedDocId(readyDoc.id);
        }
      } catch (err: any) {
        if (err?.message !== "Not authenticated") {
          console.error("Failed to load documents:", err);
        }
      } finally {
        setFetchingDocs(false);
      }
    }
    loadDocs();
  }, []);

  // Update selected doc if initialDocumentId prop changes
  useEffect(() => {
    if (initialDocumentId) {
      setSelectedDocId(initialDocumentId);
    }
  }, [initialDocumentId]);

  const activeDoc = documents.find((d) => d.id === selectedDocId);

  const handleDeleteSelectedDoc = async () => {
    if (!selectedDocId) return;
    const docName = activeDoc?.original_filename || "this document";
    if (!confirm(`Are you sure you want to delete "${docName}"? This will also remove it from the RAG store.`)) {
      return;
    }

    try {
      setDeletingDoc(true);
      await api.delete(`/documents/${selectedDocId}`);
      setDocuments((prev) => prev.filter((d) => d.id !== selectedDocId));
      setSelectedDocId(null);
    } catch (err: any) {
      console.error("Failed to delete document:", err);
      alert(err.message || "Failed to delete document.");
    } finally {
      setDeletingDoc(false);
    }
  };

  const handleSendQuery = async (query: string) => {
    if (!query.trim() || loading) return;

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
    setLoading(true);
    setError(null);

    try {
      const response = await api.post<any>("/documents/query", {
        query,
        document_id: selectedDocId,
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
      console.error("RAG Query error:", err);
      setError(err.message || "Failed to retrieve RAG response.");
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content:
          "⚠️ I encountered an error connecting to the RAG pipeline. Please make sure your backend is running and the document has finished indexing.",
        createdAt: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([]);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] max-w-5xl mx-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
            <Sparkles size={18} />
          </div>

          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              RAG AI Assistant
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Interactive document Q&amp;A powered by vector store retrieval &amp; Gemini
            </p>
          </div>
        </div>

        {/* Active Document Selector & Actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-200">
            <Layers size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="font-medium text-slate-500 dark:text-zinc-400 shrink-0">Context:</span>
            {fetchingDocs ? (
              <Loader2 size={12} className="animate-spin text-slate-400" />
            ) : (
              <select
                value={selectedDocId || ""}
                onChange={(e) =>
                  setSelectedDocId(e.target.value ? Number(e.target.value) : null)
                }
                className="bg-transparent font-medium text-slate-800 dark:text-zinc-100 focus:outline-none cursor-pointer max-w-[200px] truncate"
              >
                <option value="" className="bg-white dark:bg-[#1e1f20]">All Uploaded Documents</option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id} className="bg-white dark:bg-[#1e1f20]">
                    {doc.original_filename} ({doc.status})
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedDocId && (
            <button
              onClick={handleDeleteSelectedDoc}
              disabled={deletingDoc}
              title="Delete selected file"
              className="flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 transition disabled:opacity-50 cursor-pointer"
            >
              {deletingDoc ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Trash2 size={13} />
              )}
              <span>Delete File</span>
            </button>
          )}

          {messages.length > 0 && (
            <button
              onClick={handleClearChat}
              title="Clear chat history"
              className="p-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 transition cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#f9fafb]/60 dark:bg-[#131314]/60">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] text-indigo-600 dark:text-indigo-400 mb-4">
              <BookOpen size={26} />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
              Proceeding with RAG Pipeline
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400 max-w-md">
              {activeDoc
                ? `Active context: "${activeDoc.original_filename}". Ask any question to retrieve answers from this document.`
                : "Ask questions to search your study materials and generate detailed AI answers."}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <Message
              key={msg.id}
              message={msg}
              onSelectCitation={(cit) => setActiveCitation(cit)}
            />
          ))
        )}

        {loading && (
          <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] max-w-xs">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
              Querying vector store &amp; Gemini AI...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Footer Chat Input */}
      <div className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-4">
        <ChatInput onSend={handleSendQuery} loading={loading} />
      </div>

      {/* Citation Inspector Modal */}
      <CitationModal
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </div>
  );
}
