"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

interface FavDish {
  id: string;
  name: string;
  restaurantId: string;
  restaurant: string;
  cuisine: string;
  price: number;
  eta: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  restaurantOpen: boolean;
}

const DEFAULT_FAVS: FavDish[] = [
  {
    id: "D0001",
    name: "Mysore Masala Dosa",
    restaurantId: "R001",
    restaurant: "Chaat Hub 1",
    cuisine: "South Indian",
    price: 343,
    eta: "22–28 min",
    vegType: "veg",
    jainFriendly: false,
    restaurantOpen: true,
  },
  {
    id: "D0003",
    name: "Rava Upma",
    restaurantId: "R001",
    restaurant: "Chaat Hub 1",
    cuisine: "South Indian",
    price: 343,
    eta: "20–26 min",
    vegType: "veg",
    jainFriendly: true,
    restaurantOpen: true,
  },
  {
    id: "D0006",
    name: "Medu Vada",
    restaurantId: "R001",
    restaurant: "Chaat Hub 1",
    cuisine: "South Indian",
    price: 343,
    eta: "24–30 min",
    vegType: "veg",
    jainFriendly: true,
    restaurantOpen: true,
  },
  {
    id: "D0026",
    name: "Dosa Express Special",
    restaurantId: "R002",
    restaurant: "Dosa Express 2",
    cuisine: "South Indian",
    price: 272,
    eta: "25–30 min",
    vegType: "veg",
    jainFriendly: true,
    restaurantOpen: true,
  },
];

const FAV_KEY = "twiggy_genie_favourites";

export default function FavouritesPage() {
  const [favourites, setFavourites] = useState<FavDish[]>(DEFAULT_FAVS);
  const [activeDiet, setActiveDiet] = useState<"all" | "Vegetarian" | "Jain">("all");
  const [cuisine, setCuisine] = useState("All");
  const [sort, setSort] = useState<"recent" | "price-asc" | "price-desc">("recent");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FAV_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FavDish[];
        if (Array.isArray(parsed)) setFavourites(parsed);
      } else {
        window.localStorage.setItem(FAV_KEY, JSON.stringify(DEFAULT_FAVS));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  function removeFavourite(id: string) {
    const next = favourites.filter((f) => f.id !== id);
    setFavourites(next);
    try {
      window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast("Removed from favourites");
  }

  async function addToCart(dish: FavDish) {
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dishId: dish.id, quantity: 1, mode: "add" }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        showToast("Please sign in to add items to your bag");
        return;
      }
      if (!res.ok) {
        showToast(data?.error?.message ?? "Blocked by your guardrails");
        return;
      }
      showToast(`Added ${dish.name} to cart`);
    } catch {
      showToast("Network error while adding item");
    }
  }

  const cuisines = useMemo(
    () => ["All", ...new Set(favourites.map((f) => f.cuisine))],
    [favourites]
  );

  const filtered = useMemo(() => {
    const list = favourites.filter((d) => {
      if (activeDiet === "Vegetarian" && d.vegType !== "veg") return false;
      if (activeDiet === "Jain" && !d.jainFriendly) return false;
      if (cuisine !== "All" && d.cuisine !== cuisine) return false;
      return true;
    });
    if (sort === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sort === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [favourites, activeDiet, cuisine, sort]);

  return (
    <div className="max-w-6xl w-full mx-auto px-4 md:px-8 py-8 flex flex-col gap-8">
      {/* Stitch Warm Apricot Page Header */}
      <section className="bg-apricot-peach rounded-[28px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] p-6 lg:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex flex-col gap-2 max-w-xl">
          <div className="inline-flex items-center gap-2 self-start bg-warm-cream px-3 py-1 rounded-full border border-outline">
            <span className="text-burnt-orange text-sm" aria-hidden="true">♥</span>
            <span className="text-xs font-semibold text-deep-espresso tabular-nums">
              {favourites.length} saved {favourites.length === 1 ? "dish" : "dishes"}
            </span>
          </div>
          <h1 className="font-headline text-3xl font-semibold text-deep-espresso">
            My Favourites
          </h1>
          <p className="text-base text-deep-espresso/90">
            All the dishes you love, in one place.
          </p>
        </div>

        <div className="bg-warm-cream rounded-[24px] border border-outline p-4 flex items-center gap-4 shadow-sm self-start md:self-auto">
          <div className="w-12 h-12 rounded-full bg-burnt-orange-soft flex items-center justify-center shrink-0">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 20.5C12 20.5 4.5 15.6 4.5 9.8C4.5 7.2 6.5 5.2 9 5.2C10.5 5.2 11.5 6 12 6.9C12.5 6 13.5 5.2 15 5.2C17.5 5.2 19.5 7.2 19.5 9.8C19.5 15.6 12 20.5 12 20.5Z"
                fill="#E98232"
                stroke="#382317"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="17.5" cy="5.5" r="2" fill="#F5C45E" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-base text-deep-espresso">
              Quick Reorder
            </span>
            <Link
              href="/discover"
              className="text-xs font-semibold text-deep-espresso underline hover:text-burnt-orange-hover"
            >
              Browse more dishes
            </Link>
          </div>
        </div>
      </section>

      {/* Filters & Sort Bar */}
      {favourites.length > 0 && (
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "Vegetarian", "Jain"] as const).map((f) => {
              const selected = activeDiet === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setActiveDiet(f)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                    selected
                      ? "bg-burnt-orange text-deep-espresso border-burnt-orange shadow-sm"
                      : "bg-warm-cream hover:bg-soft-white text-deep-espresso border-outline"
                  }`}
                >
                  {f === "all"
                    ? "All Favourites"
                    : f === "Jain"
                    ? "Jain-friendly"
                    : "Vegetarian"}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-muted">
              Cuisine
              <select
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                className="bg-soft-white border border-outline-strong rounded-xl pl-3 pr-8 py-1.5 text-xs text-deep-espresso"
              >
                {cuisines.map((c) => (
                  <option key={c} value={c}>
                    {c === "All" ? "All Cuisines" : c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-muted">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="bg-soft-white border border-outline-strong rounded-xl px-3 py-1.5 text-xs text-deep-espresso"
              >
                <option value="recent">Recently added</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </label>
          </div>
        </section>
      )}

      {/* Grid or Empty States */}
      {favourites.length === 0 ? (
        <div className="bg-warm-cream border border-outline rounded-[28px] p-10 text-center flex flex-col items-center gap-4 max-w-lg mx-auto shadow-sm">
          <div className="h-16 w-16 rounded-full bg-apricot-tint flex items-center justify-center text-3xl text-burnt-orange">
            ♥
          </div>
          <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
            Your favourites are waiting!
          </h2>
          <p className="text-sm text-on-surface-muted">
            Tap the heart on any dish to save it here.
          </p>
          <Link
            href="/discover"
            className="bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm px-6 py-2.5 rounded-full shadow-sm transition-colors"
          >
            Explore Dishes
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-warm-cream border border-outline rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
          <p className="font-semibold text-deep-espresso">
            No saved dishes match these filters
          </p>
          <button
            type="button"
            onClick={() => {
              setCuisine("All");
              setActiveDiet("all");
            }}
            className="bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-xs px-4 py-2 rounded-full"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((dish) => {
            const isClosed = !dish.restaurantOpen;
            return (
              <article
                key={dish.id}
                className="bg-warm-cream rounded-[20px] border border-outline shadow-[0_8px_24px_-10px_rgba(56,35,23,0.12)] overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div className="relative h-40 bg-gradient-to-br from-apricot-tint via-golden-soft to-apricot-peach/60 p-4 flex flex-col justify-between">
                  <div className="flex items-start justify-between">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-soft-white text-deep-espresso border border-outline tabular-nums">
                      {dish.eta}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFavourite(dish.id)}
                      aria-label={`Remove ${dish.name} from favourites`}
                      className="w-9 h-9 rounded-full bg-soft-white border border-outline text-burnt-orange flex items-center justify-center shadow-sm hover:bg-apricot-tint transition-colors"
                    >
                      ♥
                    </button>
                  </div>
                  <div className="text-xs font-semibold text-deep-espresso/75 uppercase tracking-wider">
                    {dish.cuisine}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-sm border border-basil-green-deep shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-basil-green-deep" />
                        </span>
                        <span className="text-xs font-medium text-on-surface-muted">
                          {dish.jainFriendly ? "Veg · Jain" : "Vegetarian"}
                        </span>
                      </span>
                      <span className="text-xs font-mono text-on-surface-muted">
                        {dish.id}
                      </span>
                    </div>
                    <Link
                      href={`/restaurants/${dish.restaurantId}`}
                      className="font-headline font-semibold text-base text-deep-espresso hover:text-burnt-orange-hover transition-colors"
                    >
                      {dish.name}
                    </Link>
                    <p className="text-sm text-on-surface-muted">{dish.restaurant}</p>
                  </div>

                  <div className="pt-3 border-t border-outline flex items-center justify-between gap-3">
                    <span className="font-headline text-xl font-semibold text-deep-espresso tabular-nums">
                      ₹{dish.price}
                    </span>
                    {isClosed ? (
                      <button
                        type="button"
                        disabled
                        className="bg-apricot-tint text-on-surface-muted px-4 py-2 rounded-xl text-xs font-semibold cursor-not-allowed"
                      >
                        Restaurant closed
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(dish)}
                        className="bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso px-4 py-2 rounded-xl text-xs font-semibold shadow-sm transition-colors"
                      >
                        Add to Cart
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-deep-espresso text-soft-white px-4 py-3 rounded-2xl shadow-lg flex items-center gap-3 text-xs font-semibold"
        >
          <span className="text-golden-yellow">●</span>
          <span>{toast}</span>
          <Link href="/chat" className="text-golden-yellow underline ml-1">
            View Bag
          </Link>
        </div>
      )}
    </div>
  );
}
