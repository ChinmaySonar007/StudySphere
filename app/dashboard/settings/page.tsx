"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Brain,
  BookOpen,
  Database,
  Palette,
  User,
  Check,
  Loader2,
  RefreshCw,
  Sun,
  Moon,
  Laptop,
  Save,
} from "lucide-react";

interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  theme_preference?: string;
  preferences_json?: string;
}

interface StudyPreferences {
  grounding_strictness: "strict" | "balanced";
  llm_model: string;
  custom_instructions: string;
  rag_top_k: number;
  quiz_count: number;
  quiz_difficulty: "easy" | "medium" | "hard";
  mindmap_depth: "2" | "3-4";
  audio_pacing: "quick" | "deep";
  auto_index: boolean;
  ocr_fallback: boolean;
  font_size: "standard" | "large";
  citation_behavior: "modal" | "split";
}

const DEFAULT_PREFS: StudyPreferences = {
  grounding_strictness: "strict",
  llm_model: "gemini-2.5-flash",
  custom_instructions: "",
  rag_top_k: 6,
  quiz_count: 5,
  quiz_difficulty: "medium",
  mindmap_depth: "3-4",
  audio_pacing: "deep",
  auto_index: true,
  ocr_fallback: true,
  font_size: "standard",
  citation_behavior: "modal",
};

type SettingsTab = "ai" | "study" | "storage" | "appearance";

export default function SettingsPage() {
  const { setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<SettingsTab>("ai");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const [selectedTheme, setSelectedTheme] = useState("system");
  const [prefs, setPrefs] = useState<StudyPreferences>(DEFAULT_PREFS);

  useEffect(() => {
    async function fetchSettings() {
      if (!getToken()) return;
      try {
        setLoading(true);
        const res = await api.get<UserProfile>("/users/me");
        const themePref = res.theme_preference || "system";
        setSelectedTheme(themePref);
        if (res.preferences_json) {
          try {
            const parsed = JSON.parse(res.preferences_json);
            setPrefs({ ...DEFAULT_PREFS, ...parsed });
          } catch {}
        }
      } catch (err: any) {
        if (err?.message !== "Not authenticated") {
          console.error("Failed to load settings:", err);
        }
      } finally {
        setLoading(false);
      }
    }
    fetchSettings();
  }, []);

  const updatePref = <K extends keyof StudyPreferences>(
    key: K,
    value: StudyPreferences[K]
  ) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.put<UserProfile>("/users/settings", {
        theme_preference: selectedTheme,
        preferences_json: JSON.stringify(prefs),
      });
      setTheme(selectedTheme);
      setSavedMessage("Preferences saved and synced to RAG engine.");
      setTimeout(() => setSavedMessage(null), 3500);
    } catch (err: any) {
      alert(err.message || "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleReindexCache = async () => {
    try {
      setReindexing(true);
      const res = await api.post<{ message: string }>("/users/reindex", {});
      setSavedMessage(res.message || "Vector cache cleared and re-indexing started.");
      setTimeout(() => setSavedMessage(null), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to clear vector cache.");
    } finally {
      setReindexing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-indigo-600 dark:text-indigo-400" />
      </div>
    );
  }

  const navItems: { id: SettingsTab; label: string; desc: string; icon: any }[] = [
    { id: "ai", label: "AI & Grounding", desc: "Strictness, model & persona", icon: Brain },
    { id: "study", label: "Study Preferences", desc: "Quizzes, maps & audio defaults", icon: BookOpen },
    { id: "storage", label: "Document Storage", desc: "Indexing & ChromaDB cache", icon: Database },
    { id: "appearance", label: "Appearance", desc: "Theme, readability & citations", icon: Palette },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            Workspace Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Configure RAG grounding strictness, study artifact defaults, vector indexing, and appearance.
          </p>
        </div>

        {savedMessage && (
          <Badge className="bg-emerald-600 text-white gap-1.5 py-1 px-3 rounded-lg">
            <Check size={13} />
            <span>{savedMessage}</span>
          </Badge>
        )}
      </div>

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Sidebar */}
        <aside className="md:col-span-4 space-y-1.5">
          <Link
            href="/dashboard/profile"
            className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-3.5 py-3 text-left hover:border-slate-400 dark:hover:border-zinc-600 transition-colors"
          >
            <User size={16} className="text-slate-500 dark:text-zinc-400 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Profile &amp; Quota
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Academic level, goals &amp; data export
              </p>
            </div>
          </Link>

          <div
            role="tablist"
            aria-label="Settings categories"
            className="space-y-1.5 pt-2"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-slate-400 dark:border-zinc-600 bg-white dark:bg-[#1e1f20]"
                      : "border-transparent hover:bg-white/70 dark:hover:bg-[#1e1f20]/60"
                  }`}
                >
                  <Icon
                    size={16}
                    className={
                      active
                        ? "text-indigo-600 dark:text-indigo-400 shrink-0"
                        : "text-slate-400 dark:text-zinc-500 shrink-0"
                    }
                  />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {item.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Form Panel */}
        <form onSubmit={handleSaveSettings} className="md:col-span-8 space-y-5">
          {/* TAB A: AI & GROUNDING */}
          {activeTab === "ai" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 ring-0 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  AI &amp; RAG Grounding
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  These settings are applied live to every RAG Chat query in Notebook Studio.
                </p>
              </div>

              {/* Citation Strictness */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Grounding &amp; Citation Strictness
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  {[
                    {
                      id: "strict" as const,
                      title: "Strict (Default)",
                      desc: "Answers only using verified source chunks with inline [1] citations.",
                    },
                    {
                      id: "balanced" as const,
                      title: "Balanced",
                      desc: "Grounds core facts in sources while adding brief conceptual background.",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePref("grounding_strictness", opt.id)}
                      className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        prefs.grounding_strictness === opt.id
                          ? "border-indigo-600 dark:border-indigo-400 bg-[#f9fafb] dark:bg-[#131314]"
                          : "border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        {opt.title}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                        {opt.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* LLM Model Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Preferred LLM Engine
                </label>
                <select
                  value={prefs.llm_model}
                  onChange={(e) => updatePref("llm_model", e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 focus:outline-none"
                >
                  <option value="gemini-2.5-flash">Google Gemini 2.5 Flash (Fast &amp; Grounded)</option>
                  <option value="grok-2-latest">xAI Grok 2 (Deep Synthesis)</option>
                  <option value="fallback-nlp">Local Context-Driven NLP (Offline Mode)</option>
                </select>
              </div>

              {/* RAG Retrieval Sensitivity */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  RAG Retrieval Sensitivity (top_k chunks)
                </label>
                <select
                  value={prefs.rag_top_k}
                  onChange={(e) => updatePref("rag_top_k", Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 focus:outline-none"
                >
                  <option value={3}>Fast (3 chunks — concise lookup)</option>
                  <option value={6}>Balanced (6 chunks — recommended)</option>
                  <option value={10}>Thorough (10 chunks — cross-document synthesis)</option>
                </select>
              </div>

              {/* Custom AI Instructions */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Custom AI Instructions (System Persona)
                </label>
                <textarea
                  rows={3}
                  placeholder='e.g., "Explain concepts like I am a freshman", "Focus heavily on formulas and invariants", "Always summarize in bullet points"'
                  value={prefs.custom_instructions}
                  onChange={(e) => updatePref("custom_instructions", e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 focus:outline-none resize-none"
                />
              </div>
            </Card>
          )}

          {/* TAB B: STUDY PREFERENCES */}
          {activeTab === "study" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 ring-0 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  Study Aids &amp; Generation Defaults
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Set default complexity for quizzes, mind maps, and 2-host audio overviews.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Default Quiz Questions
                  </label>
                  <select
                    value={prefs.quiz_count}
                    onChange={(e) => updatePref("quiz_count", Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100"
                  >
                    <option value={5}>5 Questions (Quick Check)</option>
                    <option value={10}>10 Questions (Standard)</option>
                    <option value={15}>15 Questions (Exam Prep)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Default MCQ Difficulty
                  </label>
                  <select
                    value={prefs.quiz_difficulty}
                    onChange={(e) => updatePref("quiz_difficulty", e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100"
                  >
                    <option value="easy">Easy (Recall &amp; Definitions)</option>
                    <option value="medium">Medium (Conceptual Application)</option>
                    <option value="hard">Hard (Analysis &amp; Edge Cases)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Mind Map Depth
                  </label>
                  <select
                    value={prefs.mindmap_depth}
                    onChange={(e) => updatePref("mindmap_depth", e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100"
                  >
                    <option value="2">2 Levels (Broad Overview)</option>
                    <option value="3-4">3–4 Levels (Deep Technical Tree)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Audio Overview Pacing
                  </label>
                  <select
                    value={prefs.audio_pacing}
                    onChange={(e) => updatePref("audio_pacing", e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100"
                  >
                    <option value="quick">Quick Recap (2–3 mins)</option>
                    <option value="deep">Deep Dive (5–8 mins)</option>
                  </select>
                </div>
              </div>
            </Card>
          )}

          {/* TAB C: DOCUMENT & SOURCE STORAGE */}
          {activeTab === "storage" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 ring-0 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  Document &amp; Vector Index Management
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Manage automatic embedding extraction and ChromaDB vector cache.
                </p>
              </div>

              <div className="space-y-3">
                <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      Auto-Index on Upload
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Automatically chunk and embed uploaded files into ChromaDB immediately.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.auto_index}
                    onChange={(e) => updatePref("auto_index", e.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-4 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      Fallback Document Parsers
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Enable secondary `pypdf` / `python-docx` / `python-pptx` extractors if primary loader fails.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.ocr_fallback}
                    onChange={(e) => updatePref("ocr_fallback", e.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 p-4">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    Rebuild Vector Index
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Clears your cached ChromaDB chunks and re-embeds all uploaded sources.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReindexCache}
                  disabled={reindexing}
                  className="gap-1.5 rounded-xl border-slate-200 dark:border-zinc-700"
                >
                  {reindexing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  <span>Re-Index Sources</span>
                </Button>
              </div>
            </Card>
          )}

          {/* TAB D: APPEARANCE & ACCESSIBILITY */}
          {activeTab === "appearance" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 ring-0 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  Appearance &amp; Accessibility
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Customize theme, reading scale, and how citation badges open sources.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: "light", label: "Light", icon: Sun },
                  { id: "dark", label: "Dark", icon: Moon },
                  { id: "system", label: "System", icon: Laptop },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedTheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedTheme(opt.id);
                        setTheme(opt.id);
                      }}
                      className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-4 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-indigo-600 dark:border-indigo-400 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100"
                          : "border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      <Icon size={18} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Reading &amp; Formula Size
                  </label>
                  <select
                    value={prefs.font_size}
                    onChange={(e) => updatePref("font_size", e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100"
                  >
                    <option value="standard">Standard (14px)</option>
                    <option value="large">Large (16px — improved readability)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Citation Click Behavior
                  </label>
                  <select
                    value={prefs.citation_behavior}
                    onChange={(e) => updatePref("citation_behavior", e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100"
                  >
                    <option value="modal">Open Excerpt Modal + PDF Jump</option>
                    <option value="split">Open Split-Screen PDF Drawer</option>
                  </select>
                </div>
              </div>
            </Card>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={saving} className="gap-2 rounded-xl px-6">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>Save Changes</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
