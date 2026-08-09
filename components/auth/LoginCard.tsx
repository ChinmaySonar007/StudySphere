"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { FcGoogle } from "react-icons/fc";
import { FaGithub } from "react-icons/fa";

import { api } from "@/lib/api";
import { saveToken } from "@/lib/auth";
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
    const handleOAuthCallback = async () => {
      if (typeof window === "undefined") return;

      // Handle Google OAuth hash callback
      if (window.location.hash.includes("access_token=") || window.location.hash.includes("id_token=")) {
        const params = new URLSearchParams(window.location.hash.substring(1));
        const token = params.get("id_token") || params.get("access_token");
        if (token) {
          try {
            setLoading(true);
            const res = await api.post<AuthResponse>("/auth/google", {
              token: token,
            });
            saveToken(res.access_token);
            router.push("/dashboard");
          } catch (err: any) {
            setError(err.message || "Google authentication failed.");
          } finally {
            setLoading(false);
          }
        }
      }


      // Handle GitHub OAuth search params code callback
      const searchParams = new URLSearchParams(window.location.search);
      const code = searchParams.get("code");
      if (code) {
        try {
          setLoading(true);
          const res = await api.post<AuthResponse>("/auth/github", {
            code,
          });
          saveToken(res.access_token);
          router.push("/dashboard");
        } catch (err: any) {
          setError(err.message || "GitHub authentication failed.");
        } finally {
          setLoading(false);
        }
      }
    };

    handleOAuthCallback();
  }, [router]);

  const handleLogin = async () => {
    if (!email || !password) {
      setError("Please enter email and password.");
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
      setError(
        err.message || "Invalid email or password."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = () => {
    setLoading(true);
    setError("");

    const clientId =
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      "1091089553777-2jhcgt3fkrm1vf8aa3853a6j8li8mm6m.apps.googleusercontent.com";

    const redirectUri = encodeURIComponent(`${window.location.origin}/login`);
    const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=token%20id_token&scope=openid%20email%20profile&nonce=studysphere_${Date.now()}`;
    window.location.href = googleAuthUrl;

  };


  const handleGitHubAuth = () => {
    setLoading(true);
    setError("");

    const clientId = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID;

    if (clientId && typeof window !== "undefined") {
      const redirectUri = encodeURIComponent(`${window.location.origin}/login`);
      const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=user:email`;
      window.location.href = githubAuthUrl;
    } else {
      window.location.href = "https://github.com/login";
    }
  };

  return (
    <section className="flex w-full items-center justify-center p-4 sm:p-8 lg:w-[480px]">
      <motion.div
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full rounded-[32px] border border-white/80 bg-white/80 p-6 sm:p-10 shadow-2xl backdrop-blur-2xl"
      >
        <h2 className="text-4xl font-bold text-slate-900">
          Welcome Back
        </h2>

        <p className="mt-2 text-slate-600">
          Sign in to continue your learning.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
          className="mt-8 space-y-5"
        >
          <Input
            type="email"
            placeholder="Email Address"
            autoComplete="email"
            className="h-12 rounded-xl border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500"
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
          />

          <Input
            type="password"
            placeholder="Password"
            autoComplete="current-password"
            className="h-12 rounded-xl border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500"
            value={password}
            onChange={(e) =>
              setPassword(e.target.value)
            }
          />

          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2 cursor-pointer text-slate-600">
              <input type="checkbox" className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <span>Remember me</span>
            </label>

            <Link href="/forgot-password" className="font-medium text-indigo-600 hover:underline">
              Forgot password?
            </Link>
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="h-12 w-full rounded-xl bg-indigo-600 font-semibold text-base text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-700 active:scale-[0.98] transition"
          >
            {loading
              ? "Signing In..."
              : "Login"}
          </Button>

          <div className="flex items-center gap-4 py-1">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">OR</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleAuth}
            disabled={loading}
            className="h-12 w-full justify-center gap-3 rounded-xl border-slate-200 bg-white font-medium text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900"
          >
            <FcGoogle size={22} />
            Continue with Google
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleGitHubAuth}
            disabled={loading}
            className="h-12 w-full justify-center gap-2 sm:gap-3 rounded-xl border-slate-200 bg-white font-medium text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900"
          >
            <FaGithub size={20} className="text-slate-900 shrink-0" />
            <span>Continue with GitHub</span>
            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 border border-amber-200 shrink-0">
              Coming Soon
            </span>
          </Button>

          <p className="pt-2 text-center text-sm text-slate-600">
            Don't have an account?{" "}
            <Link
              href="/signup"
              className="font-semibold text-indigo-600 hover:underline"
            >
              Sign Up
            </Link>
          </p>
        </form>
      </motion.div>
    </section>
  );
}