"use client";

import { useState, useEffect, ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken, removeToken } from "@/lib/auth";
import { api } from "@/lib/api";
import DashboardSidebar from "./DashboardSidebar";
import DashboardNavbar from "./DashboardNavbar";
import { Loader2 } from "lucide-react";

interface DashboardLayoutProps {
  children: ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

  const isNotebookStudio = pathname?.startsWith("/dashboard/notebook");

  useEffect(() => {
    async function verifyAuth() {
      const token = getToken();
      if (!token) {
        removeToken();
        router.replace("/login");
        return;
      }

      try {
        await api.get("/users/me");
        setIsAuthorized(true);
      } catch {
        removeToken();
        router.replace("/login");
      }
    }

    verifyAuth();
  }, [router]);

  if (isAuthorized === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f9fafb] dark:bg-[#131314]">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-zinc-400">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600 dark:text-indigo-400" />
          <p className="text-sm font-medium">Loading workspace...</p>
        </div>
      </div>
    );
  }

  // Distraction-free full-bleed shell for NotebookLM-style 3-panel Studio
  if (isNotebookStudio) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-[#f9fafb] text-slate-900 dark:bg-[#131314] dark:text-zinc-100">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f9fafb] text-slate-900 dark:bg-[#131314] dark:text-zinc-100">
      <DashboardSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex flex-1 flex-col min-w-0">
        <DashboardNavbar onToggleMenu={() => setSidebarOpen((prev) => !prev)} />

        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
