"use client";

import { useState } from "react";
import { FileText, X, ExternalLink } from "lucide-react";
import { getToken } from "@/lib/auth";
import type { Citation } from "./Message";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface CitationModalProps {
  citation: Citation | null;
  onClose: () => void;
}

export default function CitationModal({ citation, onClose }: CitationModalProps) {
  const [showPdf, setShowPdf] = useState(false);

  if (!citation) return null;

  const pageNum = citation.page ?? 1;
  const authToken = getToken();
  const canOpenFile = Boolean(citation.document_id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Citation ${citation.id} from ${citation.document_name || "Source"}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          showPdf ? "max-w-5xl h-[85vh]" : "max-w-xl"
        } flex flex-col rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 shadow-xl space-y-4 transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800 text-xs font-semibold text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700">
              {citation.id}
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                <FileText size={14} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {citation.document_name || "Source Passage"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {citation.page != null ? `Page ${citation.page}` : "Matched Passage"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canOpenFile && (
              <button
                type="button"
                onClick={() => setShowPdf((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-500 transition-colors cursor-pointer"
              >
                <ExternalLink size={12} aria-hidden="true" />
                <span>{showPdf ? "Show Excerpt" : `Jump to Page ${pageNum}`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close citation inspector"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {showPdf && canOpenFile ? (
          <div className="flex-1 min-h-0 rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900">
            <iframe
              title="Citation Source Document"
              src={`${API_BASE_URL}/documents/${citation.document_id}/file?token=${encodeURIComponent(
                authToken || ""
              )}#page=${pageNum}`}
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-4 text-sm leading-relaxed text-slate-800 dark:text-zinc-200">
            {citation.content || citation.snippet}
          </div>
        )}
      </div>
    </div>
  );
}
