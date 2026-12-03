"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  MessageSquare,
  NotebookPen,
  Brain,
  ClipboardCheck,
  Network,
  User,
  Settings,
  LogOut,
  X,
  BookOpen,
  BookOpenCheck,
} from "lucide-react";
import { logout } from "@/lib/auth";

const menu = [
  { title: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { title: "Notebook Studio", href: "/dashboard/notebook", icon: BookOpenCheck },
  { title: "Sources", href: "/dashboard/documents", icon: FileText },
  { title: "AI Chat", href: "/dashboard/chat", icon: MessageSquare },
  { title: "Notes", href: "/dashboard/notes", icon: NotebookPen },
  { title: "Flashcards", href: "/dashboard/flashcards", icon: Brain },
  { title: "Quizzes", href: "/dashboard/quizzes", icon: ClipboardCheck },
  { title: "Mind Maps", href: "/dashboard/mindmaps", icon: Network },
];

interface DashboardSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function DashboardSidebar({
  isOpen = false,
  onClose,
}: DashboardSidebarProps) {
  const pathname = usePathname();

  const handleLinkClick = () => {
    if (onClose) onClose();
  };

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20]">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-5">
        <Link
          href="/"
          onClick={handleLinkClick}
          className="flex items-center gap-2.5 text-slate-900 dark:text-zinc-100"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
            <BookOpen size={17} aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight">
              StudySphere
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-zinc-400">
              Research Studio
            </span>
          </div>
        </Link>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav
        aria-label="Workspace navigation"
        className="flex-1 space-y-1 p-3 overflow-y-auto"
      >
        {menu.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;

          return (
            <Link
              key={item.title}
              href={item.href}
              onClick={handleLinkClick}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-50 border border-slate-200/80 dark:border-zinc-700"
                  : "text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800/60 hover:text-slate-900 dark:hover:text-zinc-100"
              }`}
            >
              <Icon
                size={17}
                className={
                  active
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-slate-400 dark:text-zinc-500"
                }
                aria-hidden="true"
              />
              <span>{item.title}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 dark:border-zinc-800 p-3 space-y-1">
        <Link
          href="/dashboard/profile"
          onClick={handleLinkClick}
          aria-current={pathname === "/dashboard/profile" ? "page" : undefined}
          className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800/60 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors"
        >
          <User size={17} aria-hidden="true" />
          <span>Profile</span>
        </Link>

        <Link
          href="/dashboard/settings"
          onClick={handleLinkClick}
          aria-current={pathname === "/dashboard/settings" ? "page" : undefined}
          className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800/60 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors"
        >
          <Settings size={17} aria-hidden="true" />
          <span>Settings</span>
        </Link>

        <button
          type="button"
          onClick={() => logout()}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
        >
          <LogOut size={17} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onClose}
          />
          <div className="relative z-10 flex h-full max-w-full">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
