import Link from "next/link";
import {
  ArrowRight,
  FileText,
  Headphones,
  MessageSquareText,
  Network,
  Sparkles,
} from "lucide-react";

import Navbar from "@/components/landing/Navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const workspaceCapabilities = [
  {
    icon: FileText,
    title: "Source-Grounded Citations",
    description:
      "Every answer includes clickable [1] citation chips that jump directly to the referenced page and passage.",
  },
  {
    icon: MessageSquareText,
    title: "3-Panel Notebook Studio",
    description:
      "Toggle individual PDFs, slides, and notes on or off in the Sources panel while synthesizing answers in chat.",
  },
  {
    icon: Headphones,
    title: "2-Host Audio Overview",
    description:
      "Turn dense lecture readings into an intuitive, conversational two-host study podcast you can listen to anywhere.",
  },
  {
    icon: Network,
    title: "Concept Mind Maps & Quizzes",
    description:
      "Generate hierarchical ReactFlow concept trees, flashcard decks, and exam quizzes directly from your sources.",
  },
];

const workflowSteps = [
  {
    step: "01",
    title: "Create your account & upload sources",
    description:
      "Sign up to upload PDFs, lecture slides (PPTX), Word docs, or markdown notes into your private workspace.",
  },
  {
    step: "02",
    title: "Ask & verify inline citations",
    description:
      "Query across multiple documents at once and inspect exact page-level excerpts for every claim.",
  },
  {
    step: "03",
    title: "Generate study artifacts",
    description:
      "Synthesize 5-section briefing guides, listen to an Audio Overview, or build interactive mind maps and quizzes.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f9fafb] text-slate-900 dark:bg-[#131314] dark:text-zinc-100">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* HERO */}
        <section className="py-16 sm:py-24 border-b border-slate-200 dark:border-zinc-800">
          <div className="max-w-3xl space-y-6">
            <Badge
              variant="outline"
              className="h-auto rounded-full border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-3 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300"
            >
              <Sparkles
                className="mr-1.5 h-3 w-3 text-indigo-600 dark:text-indigo-400"
                aria-hidden="true"
              />
              AI Research &amp; Study Assistant grounded in your sources
            </Badge>

            <h1 className="text-4xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
              Your personal AI study hub. Grounded, verified, instant.
            </h1>

            <p className="max-w-2xl text-base leading-7 text-slate-600 dark:text-zinc-400 sm:text-lg">
              Upload your lecture PDFs, slides, and notes. StudySphere builds a
              private, source-grounded workspace with clickable citations,
              2-host audio overviews, concept mind maps, and revision guides.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href="/signup">
                <Button size="lg" className="h-10 gap-2 rounded-xl px-5">
                  Get Started Free
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>

              <Link href="/login">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-10 rounded-xl border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-5 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors"
                >
                  Sign in
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* WORKSPACE CAPABILITIES */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="py-14 border-b border-slate-200 dark:border-zinc-800"
        >
          <div className="max-w-2xl mb-8">
            <h2
              id="features-heading"
              className="text-lg font-semibold tracking-tight text-slate-900 dark:text-zinc-100"
            >
              Built for verifiable academic research
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
              Sign in to access your private 3-panel Notebook Studio—every
              response stays anchored to your uploaded material.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {workspaceCapabilities.map((item) => {
              const Icon = item.icon;
              return (
                <Card
                  key={item.title}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 ring-0 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#131314] text-slate-700 dark:text-zinc-200">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                    {item.description}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="py-14">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-zinc-100 mb-6">
            How StudySphere works
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {workflowSteps.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 space-y-2"
              >
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  Step {s.step}
                </span>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {s.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                  {s.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-zinc-800 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 text-xs text-slate-500 dark:text-zinc-400">
          <span>StudySphere AI — Grounded Research &amp; Study Studio</span>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-zinc-100">
              Sign in
            </Link>
            <Link href="/signup" className="hover:text-slate-900 dark:hover:text-zinc-100">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
