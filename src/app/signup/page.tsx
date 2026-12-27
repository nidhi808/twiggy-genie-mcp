"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import LocationPicker from "@/components/LocationPicker";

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

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("MG Road, Bengaluru");
  const [diet, setDiet] = useState<(typeof DIETS)[number]>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [customAllergen, setCustomAllergen] = useState("");
  const [budget, setBudget] = useState(500);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function toggleAllergen(a: string) {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  }

  function addCustomAllergen() {
    const items = customAllergen
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (items.length === 0) return;
    setAllergens((prev) => [...new Set([...prev, ...items])]);
    setCustomAllergen("");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          city,
          address,
          diet,
          allergens,
          budget: Number(budget),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Signup failed");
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

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <div className="bg-warm-cream border border-outline rounded-[24px] p-7 shadow-[0_16px_40px_-12px_rgba(56,35,23,0.14)]">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="full" surface="light" className="h-14 w-auto" />
        </div>
        <h1 className="font-headline text-2xl font-semibold text-deep-espresso mb-1">Create your Twiggy profile</h1>
        <p className="text-sm text-on-surface-muted mb-6">
          Guardrails use your diet, allergens, city, and budget on every order.
        </p>
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <LocationPicker
            value={{ city, address }}
            onChange={(next) => {
              setCity(next.city);
              setAddress(next.address);
            }}
          />
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Diet</label>
              <select
                value={diet}
                onChange={(e) =>
                  setDiet(e.target.value as (typeof DIETS)[number])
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
                Default budget (₹)
              </label>
              <input
                type="number"
                min={50}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-stone-800 cursor-pointer select-none rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
            <input
              type="checkbox"
              checked={diet === "jain"}
              onChange={(e) => setDiet(e.target.checked ? "jain" : "veg")}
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
            <div className="flex flex-wrap gap-2 mb-2.5">
              {COMMON_ALLERGENS.map((a) => (
                <button
                  type="button"
                  key={a}
                  onClick={() => toggleAllergen(a)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                    allergens.includes(a)
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
                  }`}
                >
                  {a}
                </button>
              ))}
              {allergens
                .filter((a) => !COMMON_ALLERGENS.includes(a))
                .map((a) => (
                  <button
                    type="button"
                    key={a}
                    onClick={() => toggleAllergen(a)}
                    title="Click to remove"
                    className="px-3 py-1 rounded-full text-xs font-medium border bg-red-600 text-white border-red-600 hover:bg-red-700 transition"
                  >
                    {a} ×
                  </button>
                ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add custom allergen (e.g. sesame, mustard)..."
                value={customAllergen}
                onChange={(e) => setCustomAllergen(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomAllergen();
                  }
                }}
                className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="button"
                onClick={addCustomAllergen}
                className="px-3.5 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-800 text-sm font-medium transition"
              >
                Add
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-orange-600 text-white font-semibold hover:bg-orange-700 disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Sign up"}
          </button>
        </form>
        <p className="text-sm text-stone-600 mt-4 text-center">
          Already have an account?{" "}
          <Link href="/login" className="text-orange-600 font-medium underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
