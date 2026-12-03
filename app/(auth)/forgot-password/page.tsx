import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 sm:p-8 space-y-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400">
        <KeyRound className="h-5 w-5" aria-hidden="true" />
      </div>

      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-50">
          Reset your password
        </h1>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
          Password reset emails are not enabled in local development mode. You
          can sign in with Google/GitHub OAuth or create a new local account.
        </p>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Link href="/login" className="flex-1">
          <Button variant="outline" className="w-full gap-1.5 rounded-xl">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Sign in
          </Button>
        </Link>
        <Link href="/signup" className="flex-1">
          <Button className="w-full rounded-xl">Create account</Button>
        </Link>
      </div>
    </div>
  );
}
