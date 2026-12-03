"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, Search } from "lucide-react";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import ThemeToggle from "@/components/landing/ThemeToggle";

interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  avatar_url?: string;
}

interface DashboardNavbarProps {
  onToggleMenu?: () => void;
}

export default function DashboardNavbar({ onToggleMenu }: DashboardNavbarProps) {
  const [user, setUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    async function fetchUser() {
      if (!getToken()) return;
      try {
        const data = await api.get<UserProfile>("/users/me");
        setUser(data);
      } catch (err: any) {
        if (err?.message !== "Not authenticated") {
          console.error("Failed to load user profile in navbar:", err);
        }
      }
    }
    fetchUser();
  }, []);

  const displayName =
    user?.full_name?.trim() || user?.email?.split("@")[0] || "Student";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] px-4 sm:px-6 gap-3">
      <div className="flex items-center gap-3">
        {onToggleMenu && (
          <button
            type="button"
            onClick={onToggleMenu}
            aria-label="Open workspace navigation"
            className="lg:hidden rounded-lg border border-slate-200 dark:border-zinc-800 p-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <Menu size={18} />
          </button>
        )}

        <div className="relative hidden sm:block w-64 md:w-80">
          <Search
            className="absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500"
            size={15}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search workspace"
            placeholder="Search sources & notebooks..."
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] py-1.5 pl-9 pr-3 text-sm text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-slate-400 dark:focus:border-zinc-600 focus:outline-none transition-colors"
          />
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <ThemeToggle />

        <Link
          href="/dashboard/profile"
          className="flex items-center gap-2.5 rounded-xl border border-transparent px-2 py-1 hover:border-slate-200 dark:hover:border-zinc-800 hover:bg-[#f9fafb] dark:hover:bg-[#131314] transition-colors"
        >
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={displayName}
              className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white font-semibold text-xs shrink-0">
              {initial}
            </div>
          )}

          <div className="hidden sm:block text-left">
            <p className="font-medium text-slate-900 dark:text-zinc-100 leading-tight text-xs">
              {displayName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {user?.email || "Study Account"}
            </p>
          </div>
        </Link>
      </div>
    </header>
  );
}
