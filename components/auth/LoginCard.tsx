"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FcGoogle } from "react-icons/fc";
import { FaGithub } from "react-icons/fa";

import { api } from "@/lib/api";
import { saveToken } from "@/lib/auth";
import {
  processOAuthCallbackFromUrl,
  startGitHubOAuth,
  startGoogleOAuth,
} from "@/lib/oauth";
import type { AuthResponse } from "@/types/auth";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginCard() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function checkOAuth() {
      const result = await processOAuthCallbackFromUrl();
      if (!active) return;
      if (result.authenticated) {
        router.push("/dashboard");
      } else if (result.error) {
        setError(result.error);
      }
    }
    checkOAuth();
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogin = async () => {
    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await api.post<AuthResponse>("/auth/login", {
        email,
        password,
      });

      saveToken(response.access_token);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full max-w-md mx-auto lg:mx-0">
      <div className="w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 sm:p-8">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            Welcome back
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Sign in to access your notebooks and sources.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
          className="mt-6 space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
            >
              Email Address
            </label>
            <Input
              id="login-email"
              type="email"
              placeholder="you@university.edu"
              autoComplete="email"
              className="h-11 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="login-password"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              className="h-11 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/40 p-3 rounded-xl border border-red-200 dark:border-red-900/50"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-xl font-medium"
          >
            {loading ? "Signing in..." : "Sign in"}
          </Button>

          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              or
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
          </div>

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLoading(true);
                setError("");
                startGoogleOAuth("/login");
              }}
              disabled={loading}
              className="h-11 w-full justify-center gap-2.5 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600"
            >
              <FcGoogle size={18} />
              <span>Continue with Google</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLoading(true);
                setError("");
                startGitHubOAuth("/login");
              }}
              disabled={loading}
              className="h-11 w-full justify-center gap-2.5 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600"
            >
              <FaGithub size={17} className="shrink-0" />
              <span>Continue with GitHub</span>
            </Button>
          </div>

          <p className="pt-2 text-center text-xs text-slate-500 dark:text-zinc-400">
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Create account
            </Link>
          </p>
        </form>
      </div>
    </section>
  );
}
