"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (code) {
      setError("Sign-in failed. Please try again.");
    }
  }, []);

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
