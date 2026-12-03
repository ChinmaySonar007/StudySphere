"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Brain,
  ClipboardCheck,
  FileText,
  Loader2,
  MoreHorizontal,
  Network,
  NotebookPen,
  Plus,
} from "lucide-react";

import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import FileUploadBox from "@/components/upload/FileUploadBox";

interface DocumentItem {
  id: number;
  original_filename: string;
  file_type: string;
  status: string;
  created_at: string;
}

export default function DashboardPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [counts, setCounts] = useState({
    documents: 0,
    notes: 0,
    decks: 0,
    quizzes: 0,
  });
  const [loading, setLoading] = useState(true);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [docsRes, notesRes, decksRes, quizzesRes] = await Promise.allSettled([
        api.get<DocumentItem[]>("/documents/"),
        api.get<any[]>("/notes/"),
        api.get<any[]>("/flashcards/decks"),
        api.get<any[]>("/quizzes/"),
      ]);

      const docs = docsRes.status === "fulfilled" && docsRes.value ? docsRes.value : [];
      setDocuments(docs);
      setCounts({
        documents: docs.length,
        notes: notesRes.status === "fulfilled" && notesRes.value ? notesRes.value.length : 0,
        decks: decksRes.status === "fulfilled" && decksRes.value ? decksRes.value.length : 0,
        quizzes: quizzesRes.status === "fulfilled" && quizzesRes.value ? quizzesRes.value.length : 0,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const summaryStats = [
    { title: "Sources", value: counts.documents, icon: FileText, href: "/dashboard/documents" },
    { title: "Studio Notes", value: counts.notes, icon: NotebookPen, href: "/dashboard/notes" },
    { title: "Flashcard Decks", value: counts.decks, icon: Brain, href: "/dashboard/flashcards" },
    { title: "Quizzes", value: counts.quizzes, icon: ClipboardCheck, href: "/dashboard/quizzes" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            Study Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Manage your sources, open Notebook Studio, or synthesize new study artifacts.
          </p>
        </div>

        <Link href="/dashboard/notebook">
          <Button className="gap-1.5 rounded-xl">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Notebook
          </Button>
        </Link>
      </div>

      {/* Live Workspace Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryStats.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.title} href={item.href}>
              <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 ring-0 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    {item.title}
                  </span>
                  <Icon className="h-4 w-4 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
                </div>
                <p className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
                  {loading ? "—" : item.value}
                </p>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Recent Sources / Notebooks Grid */}
      <section aria-labelledby="recent-sources-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="recent-sources-heading"
            className="text-base font-semibold text-slate-900 dark:text-zinc-100"
          >
            Your Sources &amp; Notebooks
          </h2>
          <Link
            href="/dashboard/notebook"
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Open 3-Panel Studio &rarr;
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] py-12">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              href="/dashboard/notebook"
              className="flex min-h-[144px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-white/60 dark:bg-[#1e1f20]/40 p-5 text-center hover:border-slate-500 dark:hover:border-zinc-500 transition-colors"
            >
              <Plus className="h-5 w-5 text-slate-600 dark:text-zinc-300 mb-2" aria-hidden="true" />
              <span className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                Open Notebook Studio
              </span>
              <span className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                Chat across multiple sources &amp; Audio Overview
              </span>
            </Link>

            {documents.slice(0, 5).map((doc) => (
              <Link key={doc.id} href={`/dashboard/chat?document_id=${doc.id}`}>
                <Card className="h-full min-h-[144px] justify-between rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 ring-0 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                        {doc.original_filename}
                      </h3>
                    </div>
                    <MoreHorizontal className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-zinc-800">
                    <Badge
                      variant="secondary"
                      className="rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300"
                    >
                      {doc.file_type?.replace(".", "").toUpperCase() || "DOC"} • {doc.status}
                    </Badge>
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Quick Upload & Mind Map Shortcuts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <FileUploadBox onUploadSuccess={loadDashboardData} />
        </div>

        <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 ring-0 justify-between">
          <div className="space-y-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
              <Network className="h-4 w-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Concept Mind Maps
            </h3>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
              Generate interactive concept trees with clickable citations and direct PDF page jumps.
            </p>
          </div>
          <Link href="/dashboard/mindmaps" className="pt-4">
            <Button
              variant="outline"
              className="w-full rounded-xl border-slate-200 dark:border-zinc-700 hover:border-slate-400 dark:hover:border-zinc-500"
            >
              Open Mind Maps
            </Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
