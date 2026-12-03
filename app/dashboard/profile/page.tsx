"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Mail,
  Target,
  Award,
  BookOpen,
  FileText,
  Layers,
  HelpCircle,
  GitFork,
  Save,
  Loader2,
  Check,
  HardDrive,
  GraduationCap,
  Sliders,
} from "lucide-react";

interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  bio: string;
  avatar_url: string;
  study_goal: string;
  academic_level: string;
}

interface UserStats {
  total_notes: number;
  total_decks: number;
  total_cards: number;
  mastered_cards: number;
  total_quizzes: number;
  avg_quiz_score: number;
  total_mindmaps: number;
  total_documents: number;
  total_storage_bytes: number;
}

const AVATAR_OPTIONS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
];

const ACADEMIC_LEVELS = [
  "High School — AP / IB",
  "Undergraduate — Computer Science",
  "Undergraduate — Engineering & STEM",
  "Undergraduate — Life Sciences / Pre-Med",
  "Graduate / Research Scholar",
  "Self-Learner / Professional",
];

const MAX_DOCS = 50;
const MAX_STORAGE_MB = 25;

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Form State
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [studyGoal, setStudyGoal] = useState("");
  const [academicLevel, setAcademicLevel] = useState("Undergraduate — Computer Science");
  const [avatarUrl, setAvatarUrl] = useState("");

  useEffect(() => {
    fetchProfileData();
  }, []);

  async function fetchProfileData() {
    if (!getToken()) return;
    try {
      setLoading(true);
      const [userRes, statsRes] = await Promise.all([
        api.get<UserProfile>("/users/me"),
        api.get<UserStats>("/users/stats"),
      ]);

      setProfile(userRes);
      setStats(statsRes);

      setFullName(userRes.full_name || "");
      setBio(userRes.bio || "");
      setStudyGoal(userRes.study_goal || "Master your subjects with AI");
      setAcademicLevel(userRes.academic_level || "Undergraduate — Computer Science");
      setAvatarUrl(userRes.avatar_url || AVATAR_OPTIONS[0]);
    } catch (err: any) {
      if (err?.message !== "Not authenticated") {
        console.error("Failed to load profile:", err);
      }
    } finally {
      setLoading(false);
    }
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const updated = await api.put<UserProfile>("/users/profile", {
        full_name: fullName,
        bio,
        study_goal: studyGoal,
        academic_level: academicLevel,
        avatar_url: avatarUrl,
      });

      setProfile(updated);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      alert(err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-indigo-600 dark:text-indigo-400" />
      </div>
    );
  }

  const docCount = stats?.total_documents || 0;
  const docPct = Math.min(100, Math.round((docCount / MAX_DOCS) * 100));
  const usedMb = Number(((stats?.total_storage_bytes || 0) / (1024 * 1024)).toFixed(2));
  const storagePct = Math.min(100, Math.round((usedMb / MAX_STORAGE_MB) * 100));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header Identity Card */}
      <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 ring-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src={avatarUrl || AVATAR_OPTIONS[0]}
              alt={profile?.full_name || "User Avatar"}
              className="h-16 w-16 rounded-2xl object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
            />
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-50">
                  {profile?.full_name}
                </h1>
                <Badge
                  variant="secondary"
                  className="rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300"
                >
                  {academicLevel}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Mail size={13} aria-hidden="true" />
                {profile?.email}
              </p>
              <p className="text-xs text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
                <Target size={13} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {studyGoal}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard/settings">
              <Button variant="outline" className="gap-1.5 rounded-xl border-slate-200 dark:border-zinc-700">
                <Sliders size={14} />
                <span>AI Settings</span>
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Storage & Vector Quota + Study Strengths */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Vector & Document Storage Meter */}
        <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 ring-0 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <HardDrive size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Source &amp; Vector Quota</span>
            </h2>
            <Badge variant="outline" className="text-[11px]">
              ChromaDB
            </Badge>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-zinc-400">Uploaded Sources</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">
                  {docCount} / {MAX_DOCS} docs
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${docPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-zinc-400">Indexed Storage</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">
                  {usedMb} MB / {MAX_STORAGE_MB} MB
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.max(usedMb > 0 ? 4 : 0, storagePct)}%` }}
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Activity & Study Strengths */}
        <Card className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 ring-0 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Award size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Study Activity &amp; Mastery</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Live database totals
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: "Study Notes",
                value: stats?.total_notes || 0,
                sub: "Saved & pinned",
                icon: BookOpen,
              },
              {
                label: "Cards Mastered",
                value: `${stats?.mastered_cards || 0}/${stats?.total_cards || 0}`,
                sub: `${stats?.total_decks || 0} decks`,
                icon: Layers,
              },
              {
                label: "Quizzes",
                value: stats?.total_quizzes || 0,
                sub: `Avg ${stats?.avg_quiz_score || 0}%`,
                icon: HelpCircle,
              },
              {
                label: "Mind Maps",
                value: stats?.total_mindmaps || 0,
                sub: `${docCount} sources`,
                icon: GitFork,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between text-slate-400 dark:text-zinc-500">
                    <span className="text-[11px] font-medium">{item.label}</span>
                    <Icon size={13} aria-hidden="true" />
                  </div>
                  <p className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
                    {item.value}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">{item.sub}</p>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Academic Persona & Profile Form */}
      <Card className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 ring-0">
        <form onSubmit={handleUpdateProfile} className="space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <GraduationCap size={17} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span>Academic Persona &amp; Goals</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                StudySphere uses your academic level to calibrate explanation depth in RAG Chat.
              </p>
            </div>
            {savedSuccess && (
              <Badge className="bg-emerald-600 text-white gap-1">
                <Check size={12} /> Saved
              </Badge>
            )}
          </div>

          {/* Avatar Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Profile Avatar
            </label>
            <div className="flex flex-wrap gap-3">
              {AVATAR_OPTIONS.map((url, i) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setAvatarUrl(url)}
                  aria-label={`Select avatar ${i + 1}`}
                  className={`relative rounded-xl p-0.5 border-2 transition-colors cursor-pointer ${
                    avatarUrl === url
                      ? "border-indigo-600 dark:border-indigo-400"
                      : "border-transparent hover:border-slate-300 dark:hover:border-zinc-700"
                  }`}
                >
                  <img
                    src={url}
                    alt={`Avatar option ${i + 1}`}
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                Academic Level / Major
              </label>
              <select
                value={academicLevel}
                onChange={(e) => setAcademicLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-600 focus:outline-none"
              >
                {ACADEMIC_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                Exam / Target Study Goal
              </label>
              <input
                type="text"
                placeholder="e.g., Semester Finals, GATE CS, Midterms..."
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                About &amp; Study Focus
              </label>
              <textarea
                rows={3}
                placeholder="Notes about your coursework, focus areas, or research interests..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-slate-400 dark:focus:border-zinc-600 focus:outline-none resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-zinc-800">
            <Button type="submit" disabled={saving} className="gap-2 rounded-xl px-5">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>Save Profile</span>
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
