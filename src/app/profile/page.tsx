"use client";

import { useEffect, useState } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
const COMMON_ALLERGENS = [
  "peanut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
  "tree_nut",
];

interface Profile {
  name: string | null;
  diet: (typeof DIETS)[number];
  allergens: string[];
  city: string;
  address: string;
  budget: number;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [customAllergen, setCustomAllergen] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [mcpToken, setMcpToken] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setProfile(d?.profile ?? null))
      .catch(() => setStatus("Please sign in to view your profile."));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setStatus("Saving...");
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(profile),
    });
    const data = await res.json();
    if (res.ok) {
      setProfile(data.profile);
      setStatus("Saved! Any previous order previews are now invalidated.");
    } else {
      setStatus(data?.error?.message ?? "Save failed");
    }
  }

  async function mintToken() {
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "web-profile" }),
    });
    const data = await res.json();
    if (res.ok) {
      setMcpToken(data.token);
    }
  }

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center text-stone-600">
        {status ?? "Loading profile... (Make sure you are signed in.)"}
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <h1 className="text-2xl font-bold mb-4">Your Profile & Guardrails</h1>
        {status && (
          <div className="mb-4 p-3 rounded-lg bg-orange-50 border border-orange-200 text-sm text-orange-800">
            {status}
          </div>
        )}
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Name</label>
              <input
                value={profile.name ?? ""}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">City</label>
              <select
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Address</label>
            <input
              value={profile.address}
              onChange={(e) => setProfile({ ...profile, address: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Diet</label>
              <select
                value={profile.diet}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    diet: e.target.value as (typeof DIETS)[number],
                  })
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {DIETS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Default Budget (₹)
              </label>
              <input
                type="number"
                min={50}
                value={profile.budget}
                onChange={(e) =>
                  setProfile({ ...profile, budget: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-stone-800 cursor-pointer select-none rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
            <input
              type="checkbox"
              checked={profile.diet === "jain"}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  diet: e.target.checked ? "jain" : "veg",
                })
              }
              className="h-4 w-4 accent-orange-600 rounded"
            />
            <span>
              <span className="font-medium">Are you Jain?</span>{" "}
              <span className="text-xs text-stone-600">
                (Strictly Jain-friendly dishes only)
              </span>
            </span>
          </label>
          <div>
            <label className="block text-sm font-medium mb-2">Allergens</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {COMMON_ALLERGENS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      allergens: profile.allergens.includes(a)
                        ? profile.allergens.filter((x) => x !== a)
                        : [...profile.allergens, a],
                    })
                  }
                  className={`px-3 py-1 rounded-full text-xs font-medium border ${
                    profile.allergens.includes(a)
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-stone-700 border-stone-300"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                placeholder="Add custom allergen..."
                value={customAllergen}
                onChange={(e) => setCustomAllergen(e.target.value)}
                className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const val = customAllergen.trim().toLowerCase();
                  if (!val) return;
                  if (!profile.allergens.includes(val)) {
                    setProfile({
                      ...profile,
                      allergens: [...profile.allergens, val],
                    });
                  }
                  setCustomAllergen("");
                }}
                className="px-3 py-1.5 rounded-lg bg-stone-200 text-sm font-medium"
              >
                Add
              </button>
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-orange-600 text-white font-semibold hover:bg-orange-700"
          >
            Save profile
          </button>
        </form>
      </div>

      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <h2 className="text-lg font-bold mb-2">MCP Bearer Token</h2>
        <p className="text-sm text-stone-600 mb-3">
          Generate a personal bearer token to connect Claude Desktop, Cursor, or
          MCP Inspector to <code>/mcp</code>.
        </p>
        <button
          type="button"
          onClick={mintToken}
          className="px-4 py-2 rounded-lg bg-stone-900 text-white text-sm font-medium hover:bg-stone-800"
        >
          Generate MCP Token
        </button>
        {mcpToken && (
          <div className="mt-3 p-3 rounded-lg bg-stone-100 border border-stone-300 text-xs break-all font-mono">
            {mcpToken}
          </div>
        )}
      </div>
    </div>
  );
}
