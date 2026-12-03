import { api } from "@/lib/api";
import { saveToken } from "@/lib/auth";
import type { AuthResponse } from "@/types/auth";

export async function processOAuthCallbackFromUrl(): Promise<{
  authenticated: boolean;
  error?: string;
}> {
  if (typeof window === "undefined") {
    return { authenticated: false };
  }

  // Handle Google OAuth hash callback
  if (
    window.location.hash.includes("access_token=") ||
    window.location.hash.includes("id_token=")
  ) {
    const params = new URLSearchParams(window.location.hash.substring(1));
    const token = params.get("id_token") || params.get("access_token");
    if (token) {
      try {
        const res = await api.post<AuthResponse>("/auth/google", { token });
        saveToken(res.access_token);
        return { authenticated: true };
      } catch (err: any) {
        return {
          authenticated: false,
          error: err?.message || "Google authentication failed.",
        };
      }
    }
  }

  // Handle GitHub OAuth code callback
  const searchParams = new URLSearchParams(window.location.search);
  const code = searchParams.get("code");
  if (code) {
    try {
      const res = await api.post<AuthResponse>("/auth/github", { code });
      saveToken(res.access_token);
      return { authenticated: true };
    } catch (err: any) {
      return {
        authenticated: false,
        error: err?.message || "GitHub authentication failed.",
      };
    }
  }

  return { authenticated: false };
}

export function startGoogleOAuth(redirectPath: "/login" | "/signup") {
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "1091089553777-2jhcgt3fkrm1vf8aa3853a6j8li8mm6m.apps.googleusercontent.com";
  const redirectUri = encodeURIComponent(
    `${window.location.origin}${redirectPath}`
  );
  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=token%20id_token&scope=openid%20email%20profile&nonce=studysphere_${Date.now()}`;
}

export function startGitHubOAuth(redirectPath: "/login" | "/signup") {
  const clientId = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID;
  if (clientId && typeof window !== "undefined") {
    const redirectUri = encodeURIComponent(
      `${window.location.origin}${redirectPath}`
    );
    window.location.href = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=user:email`;
  } else {
    window.location.href = "https://github.com/login";
  }
}
