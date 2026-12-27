"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface MenuDish {
  id: string;
  name: string;
  price: number;
  veg_type: "veg" | "egg" | "nonveg";
  is_jain: boolean;
  spice_level: number | null;
  allergens: string[];
  prep_minutes: number;
  allowed: boolean;
  blocked_reason?: string;
}

interface RestaurantInfo {
  id: string;
  name: string;
  cuisine: string;
  city: string;
  rating: number | null;
  is_open: boolean;
}

export default function RestaurantMenuPage() {
  const params = useParams<{ id: string }>();
  const restId = params?.id ?? "";
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [dishes, setDishes] = useState<MenuDish[]>([]);
  const [showBlocked, setShowBlocked] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    if (!restId) return;
    setError(null);
    fetch(
      `/api/restaurants/${encodeURIComponent(restId)}/menu?includeBlocked=${showBlocked}`
    )
      .then(async (res) => {
        if (res.status === 401) {
          setError("Please sign in to view this restaurant menu.");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error?.message ?? "Failed to load menu.");
          return;
        }
        setRestaurant(data.restaurant);
        setDishes(data.dishes ?? []);
      })
      .catch(() => setError("Network error while loading menu."));
  }, [restId, showBlocked]);

  async function addToBag(dish: MenuDish) {
    setAddingId(dish.id);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dishId: dish.id, quantity: 1, mode: "add" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data?.error?.message ?? "Could not add dish.");
        return;
      }
      setStatusMsg(
        `Added ${dish.name} to your Food Bag (Total ₹${data.cart?.total ?? dish.price}).`
      );
    } catch {
      setStatusMsg("Network error while adding item.");
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/discover"
          className="text-sm font-semibold text-deep-espresso hover:text-burnt-orange"
        >
          ← Back to Discover
        </Link>
        <Link
          href="/chat"
          className="px-4 py-2 rounded-full bg-deep-espresso text-soft-white text-xs font-semibold hover:bg-deep-espresso/90"
        >
          Open Genie Chat & Bag
        </Link>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {restaurant && (
        <section className="rounded-[24px] bg-apricot-peach border border-outline p-6 md:p-8 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full ${
                  restaurant.is_open
                    ? "bg-basil-soft text-basil-green-deep"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {restaurant.is_open ? "Open now" : "Closed"}
              </span>
              {restaurant.rating != null && (
                <span className="bg-golden-soft text-deep-espresso text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums">
                  ★ {restaurant.rating}
                </span>
              )}
            </div>
            <h1 className="font-headline text-3xl font-bold text-deep-espresso">
              {restaurant.name}
            </h1>
            <p className="text-sm text-deep-espresso/80 mt-1">
              {restaurant.cuisine} · {restaurant.city}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 bg-warm-cream border border-outline rounded-full px-4 py-2 text-xs font-semibold text-deep-espresso cursor-pointer">
            <input
              type="checkbox"
              checked={showBlocked}
              onChange={(e) => setShowBlocked(e.target.checked)}
              className="accent-burnt-orange"
            />
            Show blocked dishes
          </label>
        </section>
      )}

      {statusMsg && (
        <div className="rounded-2xl bg-basil-soft border border-basil-green/40 px-4 py-3 text-sm text-deep-espresso flex items-center justify-between">
          <span>{statusMsg}</span>
          <Link
            href="/chat"
            className="text-xs font-bold text-deep-espresso underline ml-4 shrink-0"
          >
            Preview & order →
          </Link>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        {dishes.map((d) => (
          <article
            key={d.id}
            className={`rounded-[20px] border p-4 flex flex-col justify-between gap-3 ${
              d.allowed
                ? "bg-warm-cream border-outline shadow-[0_8px_24px_-10px_rgba(56,35,23,0.10)]"
                : "bg-stone-50 border-stone-200 opacity-75"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        d.veg_type === "veg"
                          ? "bg-basil-green"
                          : d.veg_type === "egg"
                          ? "bg-golden-yellow"
                          : "bg-red-600"
                      }`}
                    />
                    {d.is_jain && (
                      <span className="bg-basil-soft text-basil-green-deep text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Jain
                      </span>
                    )}
                    {d.spice_level != null && d.spice_level >= 3 && (
                      <span className="bg-apricot-tint text-deep-espresso text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Spice {d.spice_level}/5
                      </span>
                    )}
                  </div>
                  <h2 className="font-headline font-semibold text-base text-deep-espresso">
                    {d.name}
                  </h2>
                </div>
                <span className="font-semibold text-base text-deep-espresso tabular-nums">
                  ₹{d.price}
                </span>
              </div>
              <p className="text-xs text-on-surface-muted mt-1">
                Prep ~{d.prep_minutes} min · Allergens (menu data):{" "}
                {d.allergens.length > 0 ? d.allergens.join(", ") : "none listed"}
              </p>
              {!d.allowed && d.blocked_reason && (
                <p className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                  {d.blocked_reason}
                </p>
              )}
            </div>

            {d.allowed && (
              <button
                type="button"
                disabled={addingId === d.id || !restaurant?.is_open}
                onClick={() => addToBag(d)}
                className="self-start px-4 py-2 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-xs font-semibold disabled:opacity-50 transition-colors"
              >
                {addingId === d.id ? "Adding..." : "Add to bag"}
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
