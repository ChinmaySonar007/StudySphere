import Link from "next/link";
import { BookOpen } from "lucide-react";
import ThemeToggle from "@/components/landing/ThemeToggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#f9fafb] text-slate-900 dark:bg-[#131314] dark:text-zinc-100">
      <header className="border-b border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-[#1e1f20]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-slate-900 dark:text-zinc-100"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight">
              StudySphere
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors"
            >
              Back to Home
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-12 lg:gap-16">
          {children}
        </div>
      </main>
    </div>
  );
}
