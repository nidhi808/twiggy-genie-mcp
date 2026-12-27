"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const CUISINES = [
  "All",
  "South Indian",
  "Biryani",
  "Street Food",
  "North Indian",
  "Chinese",
  "Healthy",
  "Desserts",
  "Seafood",
];

interface DishSummary {
  id: string;
  name: string;
  price: number;
  veg_type: "veg" | "egg" | "nonveg";
  is_jain: boolean;
  spice_level: number | null;
  prep_minutes: number;
}

interface RestaurantItem {
  id: string;
  name: string;
  cuisines: string[];
  rating: number | null;
  eta_minutes: number;
  matching_dishes: DishSummary[];
}

export default function DiscoverPage() {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("All");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [vegOnly, setVegOnly] = useState(false);
  const [items, setItems] = useState<RestaurantItem[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set("limit", "10");
    if (query.trim()) params.set("q", query.trim());
    if (cuisine !== "All") params.set("cuisine", cuisine);
    if (maxPrice && Number(maxPrice) > 0) params.set("maxPrice", maxPrice);
    if (vegOnly) params.set("veg", "true");

    try {
      const res = await fetch(`/api/restaurants?${params.toString()}`);
      if (res.status === 401) {
        setError("Please sign in first to browse restaurants in your city.");
        setItems([]);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Failed to load restaurants.");
        return;
      }
      setItems(data.items ?? []);
      setNote(data.note ?? null);
    } catch {
      setError("Network error while loading restaurants.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuisine, vegOnly]);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-6">
      {/* Banner */}
      <section className="rounded-[24px] bg-apricot-peach border border-outline p-6 md:p-8 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-block bg-warm-cream text-deep-espresso text-xs font-semibold px-3 py-1 rounded-full border border-outline mb-3">
            Discover · Guardrails Applied
          </span>
          <h1 className="font-headline text-3xl font-bold text-deep-espresso">
            Safe kitchens near you
          </h1>
          <p className="text-sm text-deep-espresso/80 mt-1">
            Every menu is automatically filtered by your diet and allergens.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="flex flex-wrap gap-2 w-full md:w-auto"
        >
          <input
            type="text"
            placeholder="Search dish, restaurant, cuisine..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 md:w-64 rounded-full border border-outline-strong bg-soft-white px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-burnt-orange"
          />
          <input
            type="number"
            min={50}
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-24 rounded-full border border-outline-strong bg-soft-white px-3 py-2 text-sm tabular-nums"
          />
          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-sm font-semibold transition-colors"
          >
            Search
          </button>
        </form>
      </section>

      {/* Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {CUISINES.map((c) => {
          const active = cuisine === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCuisine(c)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                active
                  ? "bg-burnt-orange text-deep-espresso border-burnt-orange shadow-sm"
                  : "bg-soft-white text-deep-espresso border-outline-strong hover:bg-burnt-orange-soft"
              }`}
            >
              {c}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setVegOnly((v) => !v)}
          className={`ml-auto px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
            vegOnly
              ? "bg-basil-soft text-basil-green-deep border-basil-green"
              : "bg-soft-white text-deep-espresso border-outline-strong hover:bg-basil-soft/50"
          }`}
        >
          {vegOnly ? "Pure Veg ✓" : "Pure Veg"}
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <Link
            href="/login"
            className="px-4 py-1.5 rounded-full bg-burnt-orange text-deep-espresso font-semibold text-xs"
          >
            Sign in
          </Link>
        </div>
      )}

      {note && !error && (
        <div className="rounded-2xl bg-golden-soft border border-outline p-4 text-sm text-deep-espresso">
          {note}
        </div>
      )}

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-52 rounded-[20px] bg-warm-cream border border-outline animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="rounded-[24px] bg-warm-cream border border-outline p-10 text-center space-y-3">
          <p className="font-headline text-lg font-semibold text-deep-espresso">
            No matching restaurants found
          </p>
          <p className="text-sm text-on-surface-muted">
            Try clearing your search, changing cuisine, or raising your max price.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCuisine("All");
              setMaxPrice("");
              setVegOnly(false);
            }}
            className="px-5 py-2 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-xs font-semibold"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((r) => (
            <Link
              key={r.id}
              href={`/restaurants/${r.id}`}
              className="group rounded-[20px] bg-warm-cream border border-outline p-5 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)] hover:shadow-[0_16px_36px_-10px_rgba(56,35,23,0.18)] hover:-translate-y-0.5 transition flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h2 className="font-headline font-semibold text-lg text-deep-espresso group-hover:text-burnt-orange transition-colors">
                    {r.name}
                  </h2>
                  {r.rating != null && (
                    <span className="inline-flex items-center bg-golden-soft text-deep-espresso px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums shrink-0">
                      ★ {r.rating}
                    </span>
                  )}
                </div>
                <p className="text-xs text-on-surface-muted">
                  {r.cuisines.join(", ")} · ~{r.eta_minutes} min
                </p>

                <ul className="mt-4 space-y-2 border-t border-outline/70 pt-3">
                  {r.matching_dishes.slice(0, 3).map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex items-center gap-1.5 text-deep-espresso truncate">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            d.veg_type === "veg"
                              ? "bg-basil-green"
                              : d.veg_type === "egg"
                              ? "bg-golden-yellow"
                              : "bg-red-600"
                          }`}
                        />
                        <span className="truncate font-medium">{d.name}</span>
                      </span>
                      <span className="font-semibold text-deep-espresso tabular-nums shrink-0">
                        ₹{d.price}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-outline/60 text-xs font-semibold">
                <span className="text-basil-green-deep">Safe menu matches</span>
                <span className="text-burnt-orange">View full menu →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
