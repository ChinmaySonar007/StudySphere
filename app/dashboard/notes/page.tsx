"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  FileText,
  Plus,
  Sparkles,
  Search,
  Tag,
  Folder,
  Trash2,
  Edit3,
  BookOpen,
  Loader2,
  X,
  ArrowLeft,
  Download,
  Printer,
  ExternalLink,
  ListTree,
} from "lucide-react";

interface DocumentItem {
  id: number;
  original_filename: string;
  status: string;
}

interface Note {
  id: number;
  user_id: number;
  document_id?: number | null;
  title: string;
  content: string;
  category: string;
  tags: string;
  created_at: string;
  updated_at: string;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "section"}-${idx}`;
}

function parseTableRow(rowLine: string): string[] {
  return rowLine
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isSeparatorRow(rowLine: string): boolean {
  const cells = parseTableRow(rowLine);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function renderNoteInline(
  text: string,
  onJumpPage?: (page: number) => void
): React.ReactNode[] {
  // Match **bold**, *italic*, or [p. X] / [X] citations
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|\[(?:p\.\s*)?\d+(?:\s*,\s*(?:p\.\s*)?\d+)*\])/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`b-${idx}`} className="font-semibold text-slate-900 dark:text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2 && !part.startsWith("**")) {
      return (
        <em key={`i-${idx}`} className="italic text-slate-600 dark:text-zinc-400">
          {part.slice(1, -1)}
        </em>
      );
    }

    const citMatch = part.match(/^\[(?:p\.\s*)?(\d+)(?:[^\]]*)\]$/i);
    if (citMatch) {
      const pageNum = parseInt(citMatch[1], 10);
      return (
        <button
          key={`c-${idx}`}
          type="button"
          onClick={() => onJumpPage?.(pageNum)}
          title={`Jump to Page ${pageNum}`}
          className="mx-0.5 inline-flex items-center rounded-md border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
        >
          p. {pageNum}
        </button>
      );
    }

    return <React.Fragment key={`t-${idx}`}>{part}</React.Fragment>;
  });
}

function renderBriefingMarkdown(
  content: string,
  onJumpPage?: (page: number) => void
) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Markdown Table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith("|") &&
      isSeparatorRow(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#131314]"
        >
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={`th-${hIdx}`}
                    className="px-4 py-2.5 font-semibold text-slate-900 dark:text-zinc-100"
                  >
                    {renderNoteInline(h, onJumpPage)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {rows.map((row, rIdx) => (
                <tr key={`tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={`td-${rIdx}-${cIdx}`}
                      className="px-4 py-2.5 text-slate-700 dark:text-zinc-300 align-top"
                    >
                      {renderNoteInline(cell, onJumpPage)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (!trimmed) {
      elements.push(<div key={`sp-${i}`} className="h-2" />);
    } else if (trimmed.startsWith("# ")) {
      elements.push(
        <h1
          key={`h1-${i}`}
          className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50 pb-1"
        >
          {renderNoteInline(trimmed.slice(2), onJumpPage)}
        </h1>
      );
    } else if (trimmed.startsWith("## ")) {
      const headingText = trimmed.slice(3);
      const id = slugifyHeading(headingText, i);
      elements.push(
        <h2
          id={id}
          key={`h2-${i}`}
          className="scroll-mt-24 pt-5 pb-1.5 border-b border-slate-200 dark:border-zinc-800 text-lg font-bold text-slate-900 dark:text-zinc-100"
        >
          {renderNoteInline(headingText, onJumpPage)}
        </h2>
      );
    } else if (trimmed.startsWith("### ")) {
      elements.push(
        <h3
          key={`h3-${i}`}
          className="pt-3 text-base font-semibold text-slate-900 dark:text-zinc-100"
        >
          {renderNoteInline(trimmed.slice(4), onJumpPage)}
        </h3>
      );
    } else if (trimmed.startsWith("> ")) {
      elements.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 rounded-xl border-l-4 border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-sm text-slate-800 dark:text-zinc-200"
        >
          {renderNoteInline(trimmed.slice(2), onJumpPage)}
        </blockquote>
      );
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      elements.push(
        <div key={`li-${i}`} className="flex items-start gap-2.5 pl-1 text-sm">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
          <div className="flex-1 text-slate-700 dark:text-zinc-300 leading-relaxed">
            {renderNoteInline(trimmed.slice(2), onJumpPage)}
          </div>
        </div>
      );
    } else {
      elements.push(
        <p key={`p-${i}`} className="text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
          {renderNoteInline(line, onJumpPage)}
        </p>
      );
    }

    i += 1;
  }

  return <div className="space-y-1.5">{elements}</div>;
}

export default function NotesPage() {
  const router = useRouter();
  const [notes, setNotes] = useState<Note[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  // Full Reader View State
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [pdfModalPage, setPdfModalPage] = useState<number | null>(null);

  // Note Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [tags, setTags] = useState("");
  const [content, setContent] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);

  // AI Modal State
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiDocId, setAiDocId] = useState<number | null>(null);
  const [aiTopic, setAiTopic] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [notesRes, docsRes] = await Promise.all([
        api.get<Note[]>("/notes/"),
        api.get<DocumentItem[]>("/documents/"),
      ]);
      setNotes(notesRes || []);
      setDocuments(docsRes || []);
    } catch (err) {
      console.error("Failed to load notes data:", err);
    } finally {
      setLoading(false);
    }
  }

  const categories = ["All", ...Array.from(new Set(notes.map((n) => n.category)))];

  const filteredNotes = notes.filter((n) => {
    const matchesCategory = selectedCategory === "All" || n.category === selectedCategory;
    const matchesSearch =
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.tags.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const openEditor = (note?: Note) => {
    if (note) {
      setEditingNote(note);
      setTitle(note.title);
      setCategory(note.category);
      setTags(note.tags);
      setContent(note.content);
      setSelectedDocId(note.document_id || null);
    } else {
      setEditingNote(null);
      setTitle("");
      setCategory("General");
      setTags("");
      setContent("");
      setSelectedDocId(null);
    }
    setIsEditorOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    try {
      if (editingNote) {
        const updated = await api.put<Note>(`/notes/${editingNote.id}`, {
          title,
          category,
          tags,
          content,
          document_id: selectedDocId,
        });
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        if (activeNote?.id === updated.id) setActiveNote(updated);
      } else {
        const created = await api.post<Note>("/notes/", {
          title,
          category,
          tags,
          content,
          document_id: selectedDocId,
        });
        setNotes((prev) => [created, ...prev]);
        setActiveNote(created);
      }
      setIsEditorOpen(false);
    } catch (err: any) {
      alert(err.message || "Failed to save note.");
    }
  };

  const handleDeleteNote = async (id: number) => {
    if (!confirm("Are you sure you want to delete this note?")) return;
    try {
      await api.delete(`/notes/${id}`);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (activeNote?.id === id) setActiveNote(null);
    } catch (err: any) {
      alert(err.message || "Failed to delete note.");
    }
  };

  const handleGenerateAiNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDocId) return;

    try {
      setGeneratingAi(true);
      const newNote = await api.post<Note>("/notes/generate-ai", {
        document_id: aiDocId,
        topic: aiTopic || undefined,
      });
      setNotes((prev) => [newNote, ...prev]);
      setIsAiModalOpen(false);
      setAiTopic("");
      setActiveNote(newNote);
    } catch (err: any) {
      alert(err.message || "Failed to generate AI note.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleDownloadMarkdown = (note: Note) => {
    const blob = new Blob([note.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // NOTEBOOKLM BRIEFING READER VIEW
  if (activeNote) {
    const tocHeadings = activeNote.content
      .split("\n")
      .map((line, idx) => ({ line: line.trim(), idx }))
      .filter(({ line }) => line.startsWith("## "))
      .map(({ line, idx }) => ({
        title: line.slice(3).trim(),
        id: slugifyHeading(line.slice(3).trim(), idx),
      }));

    const authToken = getToken();

    return (
      <div className="mx-auto max-w-6xl px-4 py-4 space-y-5">
        {/* Top Action Bar */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveNote(null);
                setPdfModalPage(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>All Notes</span>
            </button>

            <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
              {activeNote.category}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadMarkdown(activeNote)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-500 transition cursor-pointer"
            >
              <Download size={13} />
              <span>Download .md</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-500 transition cursor-pointer"
            >
              <Printer size={13} />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/dashboard/notebook")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition cursor-pointer"
            >
              <BookOpen size={13} />
              <span>Notebook Studio</span>
            </button>

            <button
              type="button"
              onClick={() => openEditor(activeNote)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              <Edit3 size={13} />
              <span>Edit</span>
            </button>
          </div>
        </div>

        {/* Interactive TOC + Briefing Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {tocHeadings.length > 0 && (
            <aside className="print:hidden lg:col-span-3 lg:sticky lg:top-20 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <ListTree size={14} />
                <span>Contents</span>
              </div>
              <nav className="flex flex-row lg:flex-col gap-1 overflow-x-auto">
                {tocHeadings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 whitespace-nowrap lg:whitespace-normal transition-colors"
                  >
                    {h.title}
                  </a>
                ))}
              </nav>
            </aside>
          )}

          <article
            className={`${
              tocHeadings.length > 0 ? "lg:col-span-9" : "lg:col-span-12"
            } rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 sm:p-8`}
          >
            {renderBriefingMarkdown(activeNote.content, (pageNum) => {
              if (activeNote.document_id) {
                setPdfModalPage(pageNum);
              }
            })}
          </article>
        </div>

        {/* Source PDF Page-Jump Modal */}
        {pdfModalPage !== null && activeNote.document_id && (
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
                  title="Note Source PDF"
                  src={`${API_BASE_URL}/documents/${activeNote.document_id}/file?token=${encodeURIComponent(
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

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 p-8 text-white shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-100 backdrop-blur-md">
            <Sparkles size={14} className="text-yellow-300" />
            <span>Academic Briefing Guides &amp; Notes</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Study Notes</h1>
          <p className="text-indigo-100 text-sm max-w-xl">
            Synthesize 5-section Academic Revision Guides with comparison matrices, formula cheatsheets, and clickable source citations.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="flex items-center gap-2 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-md px-5 py-3 text-sm font-semibold transition border border-white/20 shadow-md cursor-pointer"
          >
            <Sparkles size={18} className="text-yellow-300" />
            <span>Generate Briefing Guide</span>
          </button>

          <button
            onClick={() => openEditor()}
            className="flex items-center gap-2 rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 px-5 py-3 text-sm font-bold shadow-lg transition cursor-pointer"
          >
            <Plus size={18} />
            <span>New Note</span>
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-[#1e1f20] p-4 rounded-2xl border border-slate-200 dark:border-zinc-800">
        <div className="relative w-full sm:w-80">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
          <input
            type="text"
            placeholder="Search notes, tags, content..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] pl-10 pr-4 py-2 text-sm text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-xl px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Notes Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/50 dark:bg-[#1e1f20]/50 p-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 mb-4">
            <FileText size={28} />
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-zinc-100">No notes found</h3>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-md">
            Create a manual note or generate a structured 5-section Academic Briefing Guide from your sources.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              onClick={() => setIsAiModalOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              <Sparkles size={14} />
              <span>Generate Briefing Guide</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredNotes.map((note) => (
            <div
              key={note.id}
              onClick={() => setActiveNote(note)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                    <Folder size={12} />
                    {note.category}
                  </span>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditor(note);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNote(note.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100 line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                  {note.title}
                </h3>

                <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400 line-clamp-4 whitespace-pre-line leading-relaxed">
                  {note.content}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-400 dark:text-zinc-500">
                {note.tags ? (
                  <span className="flex items-center gap-1 font-medium text-slate-500 dark:text-zinc-400">
                    <Tag size={12} className="text-indigo-500 dark:text-indigo-400" />
                    {note.tags}
                  </span>
                ) : (
                  <span className="italic text-slate-400 dark:text-zinc-500">No tags</span>
                )}

                <span className="font-semibold text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                  Read <ExternalLink size={11} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Editor Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                {editingNote ? "Edit Note" : "Create New Note"}
              </h2>
              <button
                onClick={() => setIsEditorOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveNote} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Photosynthesis & Cellular Respiration"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2 text-sm text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">Category</label>
                  <input
                    type="text"
                    placeholder="General, Biology, Math..."
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2 text-sm text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">Tags</label>
                  <input
                    type="text"
                    placeholder="exam, chapter1, key"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2 text-sm text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">Note Content (Markdown supported)</label>
                <textarea
                  rows={8}
                  required
                  placeholder="Write your note content here..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-4 text-sm text-slate-800 dark:text-zinc-100 font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Note Generator Modal */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                  <Sparkles size={20} />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
                  AI Briefing Guide Generator
                </h2>
              </div>
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGenerateAiNote} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Select Source Document *
                </label>
                {documents.length === 0 ? (
                  <p className="text-xs text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200 dark:border-amber-900/60">
                    No documents uploaded yet. Please upload a PDF or document first from the Sources tab.
                  </p>
                ) : (
                  <select
                    required
                    value={aiDocId || ""}
                    onChange={(e) => setAiDocId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2.5 text-sm text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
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
                  Specific Topic / Focus Area (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Key definitions, Chapter 3 summary..."
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2.5 text-sm text-slate-800 dark:text-zinc-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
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
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {generatingAi ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Synthesizing Briefing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} />
                      <span>Generate Guide</span>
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
