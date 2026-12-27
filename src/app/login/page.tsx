"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { signInWithPopup } from "firebase/auth";
import { getFirebaseAuth, googleProvider } from "@/lib/firebase";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (code) {
      setError("Sign-in failed. Please try again.");
    }
  }, []);

  async function continueWithGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch("/api/auth/firebase", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? "Google sign-in verification failed.");
        return;
      }
      router.push(data?.isNew ? "/profile" : "/chat");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("auth/configuration-not-found") || msg.includes("auth/operation-not-allowed")) {
        setError(
          "Enable Google Sign-In in Firebase Console (Authentication → Sign-in method → Google) for project twiggy-genie-mcp."
        );
      } else if (msg.includes("auth/popup-closed-by-user")) {
        setError(null);
      } else {
        setError(msg || "Google sign-in failed.");
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Login failed");
        return;
      }
      router.push("/chat");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function continueAsGuest() {
    setError(null);
    setGuestLoading(true);
    try {
      const res = await fetch("/api/auth/guest", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error?.message ?? "Could not start demo session.");
        return;
      }
      router.push("/chat");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setGuestLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-warm-cream border border-outline rounded-[24px] p-7 shadow-[0_16px_40px_-12px_rgba(56,35,23,0.14)]">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="full" surface="light" className="h-14 w-auto" />
        </div>
        <h1 className="font-headline text-2xl font-semibold text-deep-espresso mb-1">
          Sign in to Twiggy Genie
        </h1>
        <p className="text-sm text-on-surface-muted mb-6">
          Use your account to chat with Genie and manage MCP tokens.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-2.5 mb-5">
          <button
            type="button"
            onClick={continueWithGoogle}
            disabled={googleLoading}
            className="w-full py-2.5 px-4 rounded-lg border border-stone-300 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-50 flex items-center justify-center gap-2.5 transition disabled:opacity-50"
          >
            <GoogleIcon />
            {googleLoading ? "Signing in with Google..." : "Continue with Google"}
          </button>
          <button
            type="button"
            onClick={continueAsGuest}
            disabled={guestLoading}
            className="w-full py-2.5 px-4 rounded-lg border border-orange-200 bg-orange-50 text-orange-800 text-sm font-semibold hover:bg-orange-100 disabled:opacity-50 transition"
          >
            {guestLoading ? "Starting demo..." : "Try Demo Account (Guest)"}
          </button>
        </div>

        <div className="relative flex items-center my-5">
          <div className="flex-grow border-t border-stone-200" />
          <span className="mx-3 text-xs uppercase tracking-wider text-stone-400">
            or email
          </span>
          <div className="flex-grow border-t border-stone-200" />
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-orange-600 text-white font-semibold hover:bg-orange-700 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
        <p className="text-sm text-stone-600 mt-4 text-center">
          New here?{" "}
          <Link href="/signup" className="text-orange-600 font-medium underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
