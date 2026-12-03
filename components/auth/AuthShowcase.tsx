import { BookOpenCheck, FileText, Headphones, Network } from "lucide-react";

const highlights = [
  {
    icon: FileText,
    title: "Source-Grounded Citations",
    desc: "Every answer includes clickable [1] chips linked directly to your uploaded PDF pages.",
  },
  {
    icon: BookOpenCheck,
    title: "3-Panel Notebook Studio",
    desc: "Toggle sources on or off while synthesizing notes, flashcards, and quizzes.",
  },
  {
    icon: Headphones,
    title: "2-Host Audio Overview",
    desc: "Listen to conversational study podcasts generated from your lecture materials.",
  },
  {
    icon: Network,
    title: "Interactive Concept Maps",
    desc: "Visualize hierarchical topic trees with direct page-jump inspection.",
  },
];

export default function AuthShowcase() {
  return (
    <section className="hidden lg:flex flex-1 flex-col justify-center">
      <div className="max-w-lg space-y-6">
        <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-3 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300">
          AI Research &amp; Study Studio
        </span>

        <h1 className="text-4xl font-semibold tracking-tight leading-tight text-slate-900 dark:text-zinc-50">
          Your personal AI study hub.{" "}
          <span className="text-indigo-600 dark:text-indigo-400">
            Grounded &amp; verified.
          </span>
        </h1>

        <p className="text-sm leading-6 text-slate-600 dark:text-zinc-400">
          Upload lecture PDFs, slides, and notes. StudySphere turns them into an
          interactive notebook with inline citations, briefing guides, quizzes,
          and concept maps.
        </p>

        <div className="grid gap-3 pt-2">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-4"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
