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

export default function SignupCard() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

  const handleSignup = async () => {
    if (!fullName || !email || !password || !confirmPassword) {
      setError("Please fill all fields.");
      return;
    }

    if (fullName.trim().length < 3) {
      setError("Full name must be at least 3 characters.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await api.post<AuthResponse>("/auth/register", {
        full_name: fullName,
        email,
        password,
      });

      saveToken(response.access_token);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full max-w-md mx-auto lg:mx-0">
      <div className="w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 sm:p-8">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            Create account
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Start organizing your study materials with AI.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSignup();
          }}
          className="mt-6 space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="signup-name"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
            >
              Full Name
            </label>
            <Input
              id="signup-name"
              type="text"
              placeholder="Chinmay Sonar"
              autoComplete="name"
              className="h-11 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-email"
              className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
            >
              Email Address
            </label>
            <Input
              id="signup-email"
              type="email"
              placeholder="you@university.edu"
              autoComplete="email"
              className="h-11 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="signup-password"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                Password
              </label>
              <Input
                id="signup-password"
                type="password"
                placeholder="Min 8 chars"
                autoComplete="new-password"
                className="h-11 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="signup-confirm"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                Confirm Password
              </label>
              <Input
                id="signup-confirm"
                type="password"
                placeholder="Repeat password"
                autoComplete="new-password"
                className="h-11 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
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
            {loading ? "Creating account..." : "Create account"}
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
                startGoogleOAuth("/signup");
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
                startGitHubOAuth("/signup");
              }}
              disabled={loading}
              className="h-11 w-full justify-center gap-2.5 rounded-xl border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600"
            >
              <FaGithub size={17} className="shrink-0" />
              <span>Continue with GitHub</span>
            </Button>
          </div>

          <p className="pt-2 text-center text-xs text-slate-500 dark:text-zinc-400">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </section>
  );
}
