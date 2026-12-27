"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface ProfileData {
  name: string | null;
  diet: string;
  allergens: string[];
  city: string;
  address: string;
  budget: number;
}

interface TokenRow {
  id: string;
  label: string;
  expiresAt?: string;
  expires_at?: string;
  revokedAt?: string | null;
  revoked_at?: string | null;
  createdAt?: string;
  created_at?: string;
}

const MCP_TOOLS = [
  {
    name: "search_restaurants",
    desc: "Find open kitchens by cuisine, rating, price, or ETA.",
  },
  {
    name: "get_menu",
    desc: "Fetch dishes, INR prices, spice level, and allergen info.",
  },
  {
    name: "add_to_cart",
    desc: "Add safe, available dishes to your shared bag.",
  },
  {
    name: "view_cart",
    desc: "Inspect items, total, ETA, and budget progress.",
  },
  {
    name: "preview_order",
    desc: "Verify totals and safety receipt before ordering.",
  },
  {
    name: "place_order",
    desc: "Submit order only with a valid confirmation ID.",
  },
  {
    name: "track_order",
    desc: "Read live kitchen and delivery progress.",
  },
  {
    name: "cancel_order",
    desc: "Cancel an order while PLACED or ACCEPTED.",
  },
];

function formatDiet(diet: string): string {
  const d = diet.toLowerCase();
  if (d === "veg") return "Vegetarian";
  if (d === "jain") return "Jain";
  if (d === "eggetarian") return "Eggetarian";
  if (d === "nonveg") return "Non-veg";
  return diet;
}

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [email, setEmail] = useState<string>("");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [endpoint, setEndpoint] = useState<string>("/mcp");
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  const [newLabel, setNewLabel] = useState("claude-desktop");
  const [newTtlDays, setNewTtlDays] = useState(30);
  const [minting, setMinting] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Local UI notification toggles (persisted in localStorage)
  const [liveUpdates, setLiveUpdates] = useState(true);
  const [delayAlerts, setDelayAlerts] = useState(true);

  useEffect(() => {
    setEndpoint(`${window.location.origin}/mcp`);
    try {
      const savedLive = localStorage.getItem("tg_pref_live_updates");
      const savedDelay = localStorage.getItem("tg_pref_delay_alerts");
      if (savedLive !== null) setLiveUpdates(savedLive === "1");
      if (savedDelay !== null) setDelayAlerts(savedDelay === "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function loadAll() {
    setLoading(true);
    try {
      const [meRes, tokRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/tokens", { cache: "no-store" }),
      ]);
      if (meRes.status === 401) {
        setSignedOut(true);
        return;
      }
      if (meRes.ok) {
        const meData = await meRes.json();
        setEmail(meData?.user?.email ?? "");
        setProfile(meData?.profile ?? null);
        setSignedOut(false);
      }
      if (tokRes.ok) {
        const tokData = await tokRes.json();
        setTokens(tokData?.tokens ?? []);
      }
    } catch {
      setToast({ type: "err", text: "Network error while loading settings." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function copyText(value: string, which: "endpoint" | "token") {
    try {
      await navigator.clipboard.writeText(value);
      if (which === "endpoint") {
        setCopiedEndpoint(true);
        window.setTimeout(() => setCopiedEndpoint(false), 2000);
      } else {
        setCopiedToken(true);
        window.setTimeout(() => setCopiedToken(false), 2000);
      }
    } catch {
      setToast({ type: "err", text: "Could not copy to clipboard." });
    }
  }

  async function mintToken() {
    setMinting(true);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newLabel.trim() || "mcp-client",
          ttlDays: Number(newTtlDays) || 30,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({
          type: "err",
          text: data?.error?.message ?? "Could not create MCP token.",
        });
        return;
      }
      setFreshToken(data.token ?? null);
      setToast({
        type: "ok",
        text: "Bearer token created. Copy it now — it won't be shown again.",
      });
      await loadAll();
    } catch {
      setToast({ type: "err", text: "Network error while creating token." });
    } finally {
      setMinting(false);
    }
  }

  async function revokeToken(id: string) {
    setRevokingId(id);
    try {
      const res = await fetch(`/api/tokens/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 204) {
        setToast({ type: "err", text: "Could not revoke token." });
        return;
      }
      setToast({ type: "ok", text: "Token revoked." });
      await loadAll();
    } catch {
      setToast({ type: "err", text: "Network error while revoking token." });
    } finally {
      setRevokingId(null);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      setToast({ type: "err", text: "Could not sign out right now." });
      setSigningOut(false);
    }
  }

  function togglePref(key: "live" | "delay", checked: boolean) {
    if (key === "live") {
      setLiveUpdates(checked);
      try {
        localStorage.setItem("tg_pref_live_updates", checked ? "1" : "0");
      } catch {
        // ignore
      }
    } else {
      setDelayAlerts(checked);
      try {
        localStorage.setItem("tg_pref_delay_alerts", checked ? "1" : "0");
      } catch {
        // ignore
      }
    }
  }

  const activeTokens = tokens.filter((t) => !(t.revokedAt ?? t.revoked_at));
  const allergyNote =
    profile && profile.allergens.length > 0
      ? ` · No ${profile.allergens.join(", ")}`
      : "";
  const dietSummary = profile
    ? `${formatDiet(profile.diet)}${allergyNote} · ₹${profile.budget} cap`
    : "Set your dietary guardrails";
  const addressSummary = profile
    ? `${profile.city} · ${profile.address}`
    : "Add your delivery address";

  return (
    <div className="min-h-[calc(100vh-64px)] bg-soft-white text-on-surface pb-16">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 lg:py-8 flex flex-col gap-6 lg:gap-8">
        {/* Toast feedback */}
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-[14px] border text-sm font-medium shadow-[0_12px_32px_-8px_rgba(56,35,23,0.18)] ${
              toast.type === "ok"
                ? "bg-basil-soft text-basil-green-deep border-basil-green/40"
                : "bg-red-50 text-red-800 border-red-200"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {toast.type === "ok" ? "check_circle" : "error"}
            </span>
            <span>{toast.text}</span>
          </div>
        )}

        {/* Warm Apricot Header */}
        <section
          aria-label="Settings header"
          className="bg-apricot-peach rounded-[28px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] p-6 lg:p-8 flex flex-col gap-1.5"
        >
          <h1 className="font-headline text-2xl lg:text-3xl font-bold text-deep-espresso">
            Settings &amp; Integrations
          </h1>
          <p className="text-base text-deep-espresso">
            Manage your account, notifications, and AI assistant connections.
          </p>
        </section>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-72 bg-warm-cream border border-outline rounded-[24px] animate-pulse" />
            <div className="lg:col-span-7 h-72 bg-warm-cream border border-outline rounded-[24px] animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Account, Shortcuts, Notifications, Sign Out */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Account Settings */}
              <section
                aria-label="Account settings"
                className="bg-warm-cream rounded-[24px] border border-outline shadow-sm p-5 lg:p-6 flex flex-col gap-3"
              >
                <h2 className="font-headline text-lg font-semibold text-deep-espresso">
                  Account
                </h2>
                {signedOut ? (
                  <div className="bg-soft-white border border-outline rounded-[16px] p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-deep-espresso">
                        Not signed in
                      </p>
                      <p className="text-xs text-on-surface-muted mt-0.5">
                        Sign in to manage tokens and preferences.
                      </p>
                    </div>
                    <Link
                      href="/login"
                      className="px-4 py-2 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-xs font-semibold shrink-0"
                    >
                      Sign in
                    </Link>
                  </div>
                ) : (
                  <div className="bg-soft-white border border-outline rounded-[16px] p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-deep-espresso truncate">
                        {profile?.name?.trim() || email.split("@")[0] || "Account"}
                      </p>
                      <p className="text-xs text-on-surface-muted truncate">
                        {email}
                      </p>
                    </div>
                    <Link
                      href="/profile"
                      className="text-xs font-semibold text-deep-espresso underline hover:text-burnt-orange-hover shrink-0"
                    >
                      Edit
                    </Link>
                  </div>
                )}
              </section>

              {/* Food Preferences & Address Shortcuts */}
              <section
                aria-label="Shortcuts"
                className="bg-warm-cream rounded-[24px] border border-outline shadow-sm p-5 lg:p-6 flex flex-col gap-2.5"
              >
                <h2 className="font-headline text-lg font-semibold text-deep-espresso">
                  Food &amp; Delivery
                </h2>

                <Link
                  href="/profile"
                  className="bg-soft-white hover:bg-apricot-tint border border-outline rounded-[16px] p-3.5 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="material-symbols-outlined text-[20px] text-basil-green-deep shrink-0"
                      aria-hidden="true"
                    >
                      restaurant
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-deep-espresso">
                        Food Preferences
                      </p>
                      <p className="text-xs text-on-surface-muted truncate">
                        {dietSummary}
                      </p>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined text-[20px] text-on-surface-muted"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </Link>

                <Link
                  href="/profile"
                  className="bg-soft-white hover:bg-apricot-tint border border-outline rounded-[16px] p-3.5 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="material-symbols-outlined text-[20px] text-burnt-orange shrink-0"
                      aria-hidden="true"
                    >
                      location_on
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-deep-espresso">
                        Delivery Addresses
                      </p>
                      <p className="text-xs text-on-surface-muted truncate">
                        {addressSummary}
                      </p>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined text-[20px] text-on-surface-muted"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </Link>
              </section>

              {/* Notifications & Theme */}
              <section
                aria-label="Notifications and theme"
                className="bg-warm-cream rounded-[24px] border border-outline shadow-sm p-5 lg:p-6 flex flex-col gap-3"
              >
                <h2 className="font-headline text-lg font-semibold text-deep-espresso">
                  Notifications &amp; Theme
                </h2>

                <label className="bg-soft-white border border-outline rounded-[16px] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-sm text-deep-espresso">
                    Live order &amp; rider updates
                  </span>
                  <input
                    type="checkbox"
                    checked={liveUpdates}
                    onChange={(e) => togglePref("live", e.target.checked)}
                    className="rounded border-outline-strong text-burnt-orange focus:ring-burnt-orange"
                  />
                </label>

                <label className="bg-soft-white border border-outline rounded-[16px] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-sm text-deep-espresso">
                    Kitchen prep &amp; delay alerts
                  </span>
                  <input
                    type="checkbox"
                    checked={delayAlerts}
                    onChange={(e) => togglePref("delay", e.target.checked)}
                    className="rounded border-outline-strong text-burnt-orange focus:ring-burnt-orange"
                  />
                </label>

                <div className="bg-soft-white border border-outline rounded-[16px] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-deep-espresso">Theme</p>
                    <p className="text-xs text-on-surface-muted">
                      Warm Peach &amp; Cream (Light)
                    </p>
                  </div>
                  <span className="bg-apricot-tint text-deep-espresso px-2.5 py-0.5 rounded-full text-xs font-semibold">
                    Default
                  </span>
                </div>
              </section>

              {/* Sign Out */}
              {!signedOut && (
                <section
                  aria-label="Sign out"
                  className="bg-warm-cream rounded-[24px] border border-outline shadow-sm p-5"
                >
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="w-full inline-flex items-center justify-center gap-2 bg-burnt-orange-soft hover:bg-apricot-tint text-red-700 border border-red-300 text-sm font-semibold py-2.5 rounded-[12px] transition-colors disabled:opacity-60"
                  >
                    <span
                      className="material-symbols-outlined text-[20px]"
                      aria-hidden="true"
                    >
                      logout
                    </span>
                    <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                  </button>
                </section>
              )}
            </div>

            {/* Right Column: MCP Integrations Section */}
            <section
              aria-label="MCP integrations"
              className="lg:col-span-7 bg-warm-cream rounded-[24px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)] p-6 lg:p-8 flex flex-col gap-6"
            >
              <div className="flex flex-col gap-2 border-b border-outline pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 border px-3 py-1 rounded-full text-xs font-semibold ${
                      activeTokens.length > 0
                        ? "bg-basil-soft border-basil-green/40 text-basil-green-deep"
                        : "bg-soft-white border-outline text-deep-espresso"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        activeTokens.length > 0
                          ? "bg-basil-green"
                          : "bg-on-surface-muted"
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {activeTokens.length > 0
                        ? `${activeTokens.length} active bearer token${activeTokens.length === 1 ? "" : "s"}`
                        : "No active tokens · Generate one below"}
                    </span>
                  </span>
                  <span className="text-xs font-medium text-on-surface-muted">
                    Streamable HTTP · MCP
                  </span>
                </div>
                <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
                  Connect Twiggy to your AI assistant.
                </h2>
                <p className="text-sm text-on-surface-muted">
                  Twiggy Genie works with Claude Desktop, Cursor, and MCP Inspector so your preferred assistant can browse nearby kitchens, check allergens against your profile, and prepare orders safely.
                </p>
              </div>

              {/* MCP Endpoint Card */}
              <div className="bg-soft-white border border-outline rounded-[16px] p-4 flex flex-col gap-2">
                <span className="text-xs font-semibold text-deep-espresso">
                  MCP Server Endpoint
                </span>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <code className="flex-1 bg-warm-cream border border-outline rounded-[12px] px-3 py-2 font-mono text-xs text-deep-espresso overflow-x-auto">
                    {endpoint}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText(endpoint, "endpoint")}
                    className="inline-flex items-center justify-center gap-1.5 bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-xs font-semibold px-4 py-2 rounded-[12px] shadow-sm shrink-0 transition-colors"
                  >
                    <span
                      className="material-symbols-outlined text-[18px]"
                      aria-hidden="true"
                    >
                      content_copy
                    </span>
                    <span>{copiedEndpoint ? "Copied!" : "Copy"}</span>
                  </button>
                </div>
              </div>

              {/* Bearer-Token Authentication */}
              <div className="bg-soft-white border border-outline rounded-[16px] p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-deep-espresso">
                    Bearer Token Auth
                  </span>
                  <span className="bg-apricot-tint text-deep-espresso px-2.5 py-0.5 rounded-full text-xs font-semibold">
                    Protected
                  </span>
                </div>
                <p className="text-xs text-on-surface-muted">
                  Compatible MCP clients send your personal bearer token in the{" "}
                  <code className="font-mono bg-warm-cream px-1.5 py-0.5 rounded">
                    Authorization
                  </code>{" "}
                  header. Tokens are hashed in Postgres and shown only once on creation.
                </p>

                {signedOut ? (
                  <div className="bg-warm-cream border border-outline rounded-[12px] px-3 py-2.5 text-xs text-on-surface-muted">
                    Sign in to generate or revoke personal MCP bearer tokens.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newLabel}
                        onChange={(e) => setNewLabel(e.target.value)}
                        placeholder="Label (e.g. claude-desktop)"
                        className="flex-1 bg-warm-cream border border-outline rounded-[12px] px-3 py-2 text-xs text-deep-espresso focus:outline-none focus:ring-2 focus:ring-burnt-orange"
                      />
                      <select
                        value={newTtlDays}
                        onChange={(e) => setNewTtlDays(Number(e.target.value))}
                        aria-label="Token expiration"
                        className="bg-warm-cream border border-outline rounded-[12px] px-3 py-2 text-xs text-deep-espresso focus:outline-none focus:ring-2 focus:ring-burnt-orange"
                      >
                        <option value={7}>7 days</option>
                        <option value={30}>30 days</option>
                        <option value={90}>90 days</option>
                      </select>
                      <button
                        type="button"
                        disabled={minting}
                        onClick={() => void mintToken()}
                        className="inline-flex items-center justify-center gap-1.5 bg-deep-espresso hover:bg-deep-espresso/90 text-on-deep-espresso text-xs font-semibold px-4 py-2 rounded-[12px] shrink-0 disabled:opacity-60"
                      >
                        <span
                          className="material-symbols-outlined text-[16px]"
                          aria-hidden="true"
                        >
                          key
                        </span>
                        <span>{minting ? "Creating..." : "New Token"}</span>
                      </button>
                    </div>

                    {freshToken && (
                      <div className="bg-basil-soft border border-basil-green/40 rounded-[12px] p-3 flex flex-col gap-2">
                        <div className="text-xs font-semibold text-basil-green-deep">
                          New token created — copy it now (won&apos;t be shown again):
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <code className="flex-1 bg-soft-white border border-basil-green/30 rounded-[8px] px-2.5 py-1.5 font-mono text-[11px] text-deep-espresso break-all">
                            {freshToken}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyText(freshToken, "token")}
                            className="px-3 py-1.5 rounded-[8px] bg-deep-espresso text-on-deep-espresso text-xs font-semibold shrink-0"
                          >
                            {copiedToken ? "Copied!" : "Copy token"}
                          </button>
                        </div>
                      </div>
                    )}

                    {tokens.length > 0 && (
                      <div className="flex flex-col gap-2 pt-1">
                        {tokens.map((t) => {
                          const revoked = Boolean(t.revokedAt ?? t.revoked_at);
                          const exp = t.expiresAt ?? t.expires_at ?? "";
                          return (
                            <div
                              key={t.id}
                              className="bg-warm-cream border border-outline rounded-[12px] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-deep-espresso truncate">
                                    {t.label}
                                  </span>
                                  {revoked && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                      Revoked
                                    </span>
                                  )}
                                </div>
                                {exp && (
                                  <div className="text-[11px] text-on-surface-muted">
                                    Expires{" "}
                                    {new Date(exp).toLocaleDateString("en-IN", {
                                      day: "numeric",
                                      month: "short",
                                      year: "numeric",
                                    })}
                                  </div>
                                )}
                              </div>
                              {!revoked && (
                                <button
                                  type="button"
                                  disabled={revokingId === t.id}
                                  onClick={() => void revokeToken(t.id)}
                                  className="px-3 py-1 rounded-full border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold disabled:opacity-60"
                                >
                                  {revokingId === t.id ? "Revoking..." : "Revoke"}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Expandable Supported Tools List */}
              <details
                className="bg-soft-white border border-outline rounded-[16px] p-4"
                open
              >
                <summary className="flex items-center justify-between cursor-pointer list-none font-semibold text-sm text-deep-espresso">
                  <span>Supported MCP Tools (8)</span>
                  <span
                    className="material-symbols-outlined text-[20px] text-on-surface-muted"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="pt-3 mt-3 border-t border-outline grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {MCP_TOOLS.map((tool) => (
                    <div
                      key={tool.name}
                      className="bg-warm-cream border border-outline rounded-[12px] p-2.5"
                    >
                      <code className="font-mono text-xs text-deep-espresso block">
                        {tool.name}
                      </code>
                      <span className="text-xs text-on-surface-muted">
                        {tool.desc}
                      </span>
                    </div>
                  ))}
                </div>
              </details>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
