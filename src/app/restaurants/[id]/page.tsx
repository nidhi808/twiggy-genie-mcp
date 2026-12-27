"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

interface CartItem {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
}

interface CartState {
  restaurant?: { id: string; name: string; is_open: boolean } | null;
  items: CartItem[];
  total: number;
  eta_minutes: number | null;
}

interface ProfileState {
  diet: string;
  allergens: string[];
  budget: number;
}

type FilterTab = "all" | "veg" | "jain" | "spicy";

function formatDiet(diet: string): string {
  const d = diet.toLowerCase();
  if (d === "veg") return "Vegetarian";
  if (d === "jain") return "Jain";
  if (d === "eggetarian") return "Eggetarian";
  if (d === "nonveg") return "Non-veg";
  return diet;
}

function cuisineIcon(cuisine: string): string {
  const c = cuisine.toLowerCase();
  if (c.includes("south")) return "breakfast_dining";
  if (c.includes("biryani") || c.includes("hyderabadi")) return "rice_bowl";
  if (c.includes("chinese") || c.includes("asian")) return "ramen_dining";
  if (c.includes("pizza") || c.includes("italian")) return "local_pizza";
  if (c.includes("burger") || c.includes("fast")) return "lunch_dining";
  if (c.includes("dessert") || c.includes("bakery")) return "cake";
  return "restaurant";
}

export default function RestaurantMenuPage() {
  const params = useParams<{ id: string }>();
  const restId = params?.id ?? "";

  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [dishes, setDishes] = useState<MenuDish[]>([]);
  const [profile, setProfile] = useState<ProfileState | null>(null);
  const [cart, setCart] = useState<CartState>({
    restaurant: null,
    items: [],
    total: 0,
    eta_minutes: null,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showBlocked, setShowBlocked] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");

  const [selectedDish, setSelectedDish] = useState<MenuDish | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [cartOpen, setCartOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadCart = useCallback(async () => {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.cart) setCart(data.cart);
    } catch {
      // ignore
    }
  }, []);

  const loadMenu = useCallback(async () => {
    if (!restId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(restId)}/menu?includeBlocked=${showBlocked}`,
        { cache: "no-store" }
      );
      if (res.status === 401) {
        setError("Please sign in to view this restaurant menu.");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Failed to load menu.");
        return;
      }
      setRestaurant(data.restaurant ?? null);
      setDishes(data.dishes ?? []);
    } catch {
      setError("Network error while loading menu.");
    } finally {
      setLoading(false);
    }
  }, [restId, showBlocked]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    void loadCart();
    fetch("/api/profile", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (data?.profile) setProfile(data.profile);
      })
      .catch(() => {});
  }, [loadCart]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  const cartQtyByDish = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart.items) {
      map.set(item.dish_id, item.quantity);
    }
    return map;
  }, [cart.items]);

  const totalCartCount = useMemo(
    () => cart.items.reduce((sum, i) => sum + i.quantity, 0),
    [cart.items]
  );

  const visibleDishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => {
      if (tab === "veg" && d.veg_type !== "veg") return false;
      if (tab === "jain" && !d.is_jain) return false;
      if (tab === "spicy" && (d.spice_level ?? 0) < 3) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [dishes, search, tab]);

  async function mutateCart(
    dishId: string,
    quantity: number,
    mode: "add" | "set",
    label: string
  ) {
    setBusyId(dishId);
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId, quantity, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({
          type: "err",
          text: data?.error?.message ?? `Could not update ${label}.`,
        });
        return false;
      }
      if (data?.cart) setCart(data.cart);
      if (mode === "add") {
        setToast({ type: "ok", text: `Added ${label} to your bag.` });
      }
      return true;
    } catch {
      setToast({ type: "err", text: "Network error while updating bag." });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  function openModal(dish: MenuDish) {
    setSelectedDish(dish);
    setModalQty(1);
  }

  const safetyPillText = profile
    ? `Filtering safety for ${formatDiet(profile.diet)}${
        profile.allergens.length > 0
          ? ` · No ${profile.allergens.join(", ")}`
          : ""
      }`
    : "Safety checks based on menu data";

  const minPrep = useMemo(() => {
    if (dishes.length === 0) return null;
    return Math.min(...dishes.map((d) => d.prep_minutes));
  }, [dishes]);

  const filterTabs: Array<{ key: FilterTab; label: string }> = [
    { key: "all", label: "All Dishes" },
    { key: "veg", label: "Pure Veg" },
    { key: "jain", label: "Jain-Friendly" },
    { key: "spicy", label: "Spicy (3+/5)" },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-soft-white text-on-surface pb-20">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        {/* Back Breadcrumb + Profile Safety Pill + Bag trigger */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-deep-espresso hover:text-burnt-orange-hover transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Discover</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 bg-basil-soft text-basil-green-deep border border-basil-green/30 px-3 py-1 rounded-full text-xs font-semibold">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                verified_user
              </span>
              <span>{safetyPillText}</span>
            </div>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-1.5 bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-sm transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                shopping_bag
              </span>
              <span className="tabular-nums">Bag ({totalCartCount})</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-[16px] bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
            <span>{error}</span>
            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-full bg-burnt-orange text-deep-espresso text-xs font-semibold shrink-0"
            >
              Sign in
            </Link>
          </div>
        )}

        {/* Restaurant Hero Banner Card */}
        {loading && !restaurant ? (
          <div className="h-56 bg-warm-cream border border-outline rounded-[24px] animate-pulse" />
        ) : (
          restaurant && (
            <section
              aria-label="Restaurant overview"
              className="bg-warm-cream rounded-[24px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)] overflow-hidden"
            >
              <div className="relative bg-apricot-peach px-6 lg:px-8 py-6 lg:py-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="hidden sm:inline-flex items-center justify-center w-16 h-16 rounded-[18px] bg-deep-espresso text-golden-yellow shrink-0 shadow-sm">
                    <span
                      className="material-symbols-outlined text-[32px]"
                      aria-hidden="true"
                    >
                      {cuisineIcon(restaurant.cuisine)}
                    </span>
                  </div>
                  <div className="min-w-0 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                          restaurant.is_open
                            ? "bg-basil-soft text-basil-green-deep border border-basil-green/30"
                            : "bg-red-100 text-red-800 border border-red-200"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            restaurant.is_open ? "bg-basil-green-deep" : "bg-red-600"
                          }`}
                          aria-hidden="true"
                        />
                        {restaurant.is_open ? "Open now" : "Closed"}
                      </span>
                      {restaurant.rating != null && (
                        <span className="inline-flex items-center gap-1 bg-soft-white text-deep-espresso px-3 py-1 rounded-full text-xs font-semibold tabular-nums">
                          <span
                            className="material-symbols-outlined text-[15px] text-burnt-orange"
                            aria-hidden="true"
                          >
                            star
                          </span>
                          {restaurant.rating}
                        </span>
                      )}
                      <span className="bg-warm-cream text-deep-espresso px-2.5 py-1 rounded-full text-xs font-semibold border border-outline/60">
                        {restaurant.cuisine}
                      </span>
                    </div>
                    <h1 className="font-headline text-2xl lg:text-3xl font-bold text-deep-espresso">
                      {restaurant.name}
                    </h1>
                    <p className="text-sm text-deep-espresso/80">
                      {restaurant.city} · Live menu with code-enforced diet &amp; allergen checks
                    </p>
                  </div>
                </div>

                {/* Delivery Info Strip */}
                <div className="grid grid-cols-3 gap-3 bg-soft-white border border-outline rounded-[16px] p-3.5 shrink-0">
                  <div className="flex flex-col">
                    <span className="text-[11px] font-medium text-on-surface-muted">
                      Prep time
                    </span>
                    <span className="text-sm font-bold text-deep-espresso tabular-nums">
                      {minPrep != null ? `~${minPrep} min` : "—"}
                    </span>
                  </div>
                  <div className="flex flex-col border-l border-outline pl-3">
                    <span className="text-[11px] font-medium text-on-surface-muted">
                      Dishes
                    </span>
                    <span className="text-sm font-bold text-deep-espresso tabular-nums">
                      {dishes.length}
                    </span>
                  </div>
                  <div className="flex flex-col border-l border-outline pl-3">
                    <span className="text-[11px] font-medium text-on-surface-muted">
                      Budget cap
                    </span>
                    <span className="text-sm font-bold text-basil-green-deep tabular-nums">
                      {profile ? `₹${profile.budget}` : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )
        )}

        {/* Menu Search, Category Tabs & Show Blocked toggle */}
        <section aria-label="Menu filters" className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <span
                className="material-symbols-outlined text-[20px] text-on-surface-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes on this menu..."
                aria-label="Search within menu"
                className="w-full bg-soft-white border border-outline-strong rounded-[12px] pl-10 pr-4 py-2.5 text-sm text-deep-espresso placeholder:text-on-surface-muted focus:outline-none focus:border-burnt-orange focus:ring-2 focus:ring-burnt-orange/30"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 bg-warm-cream border border-outline rounded-full px-3.5 py-2 text-xs font-semibold text-deep-espresso cursor-pointer">
                <input
                  type="checkbox"
                  checked={showBlocked}
                  onChange={(e) => setShowBlocked(e.target.checked)}
                  className="accent-burnt-orange rounded"
                />
                <span>Show blocked dishes</span>
              </label>

              <Link
                href="/chat"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-deep-espresso hover:text-burnt-orange-hover underline"
              >
                <span
                  className="material-symbols-outlined text-[16px] text-burnt-orange"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
                <span>Ask Genie about this menu</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Menu filters" className="flex flex-wrap gap-2">
              {filterTabs.map((t) => {
                const selected = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTab(t.key)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                      selected
                        ? "bg-burnt-orange text-deep-espresso border-burnt-orange shadow-sm"
                        : "bg-warm-cream hover:bg-apricot-tint text-deep-espresso border-outline"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-medium text-on-surface-muted tabular-nums">
              {visibleDishes.length} {visibleDishes.length === 1 ? "dish" : "dishes"}
            </span>
          </div>
        </section>

        {/* Dish Catalogue Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-48 bg-warm-cream border border-outline rounded-[20px] animate-pulse"
              />
            ))}
          </div>
        ) : visibleDishes.length === 0 ? (
          <div className="bg-warm-cream border border-outline rounded-[24px] p-10 text-center flex flex-col items-center gap-3">
            <span
              className="material-symbols-outlined text-[36px] text-on-surface-muted"
              aria-hidden="true"
            >
              restaurant_menu
            </span>
            <p className="font-headline text-lg font-semibold text-deep-espresso">
              No dishes match that filter
            </p>
            <p className="text-sm text-on-surface-muted">
              Try clearing your search or switching back to All Dishes.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTab("all");
              }}
              className="bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-xs font-semibold px-4 py-2 rounded-full"
            >
              Show all dishes
            </button>
          </div>
        ) : (
          <section
            aria-label="Menu dishes"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch"
          >
            {visibleDishes.map((dish) => {
              const qty = cartQtyByDish.get(dish.id) ?? 0;
              const isVeg = dish.veg_type === "veg";
              const isEgg = dish.veg_type === "egg";
              const canOrder = dish.allowed && Boolean(restaurant?.is_open);

              return (
                <article
                  key={dish.id}
                  onClick={() => openModal(dish)}
                  className={`cursor-pointer rounded-[20px] border p-5 flex flex-col justify-between gap-4 transition-shadow ${
                    dish.allowed
                      ? "bg-warm-cream border-outline shadow-[0_10px_28px_-10px_rgba(56,35,23,0.10)] hover:shadow-[0_14px_32px_-10px_rgba(56,35,23,0.16)]"
                      : "bg-stone-50 border-stone-200 opacity-85"
                  }`}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-muted">
                        <span
                          className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[4px] border shrink-0 ${
                            isVeg
                              ? "border-basil-green-deep"
                              : isEgg
                              ? "border-golden-yellow"
                              : "border-red-600"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isVeg
                                ? "bg-basil-green-deep"
                                : isEgg
                                ? "bg-golden-yellow"
                                : "bg-red-600"
                            }`}
                          />
                        </span>
                        {dish.is_jain
                          ? "Veg · Jain"
                          : isVeg
                          ? "Veg"
                          : isEgg
                          ? "Egg"
                          : "Non-veg"}
                      </span>

                      <span className="text-[11px] font-medium text-on-surface-muted tabular-nums">
                        ~{dish.prep_minutes} min
                      </span>
                    </div>

                    <h2 className="font-headline text-base font-semibold text-deep-espresso">
                      {dish.name}
                    </h2>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {dish.spice_level != null && dish.spice_level > 0 && (
                        <span className="bg-apricot-tint text-deep-espresso text-[11px] font-semibold px-2 py-0.5 rounded-full">
                          Spice {dish.spice_level}/5
                        </span>
                      )}
                      {dish.allergens.length > 0 ? (
                        <span className="bg-soft-white border border-outline text-on-surface-muted text-[11px] font-medium px-2 py-0.5 rounded-full">
                          Contains: {dish.allergens.join(", ")}
                        </span>
                      ) : (
                        <span className="bg-basil-soft/70 text-basil-green-deep text-[11px] font-medium px-2 py-0.5 rounded-full">
                          No listed allergens
                        </span>
                      )}
                    </div>

                    {!dish.allowed && dish.blocked_reason && (
                      <div className="mt-1 bg-red-50 border border-red-200 text-red-700 rounded-[12px] px-2.5 py-1.5 text-xs font-medium">
                        {dish.blocked_reason}
                      </div>
                    )}
                  </div>

                  <div
                    className="pt-3 border-t border-outline/80 flex items-center justify-between gap-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-headline text-lg font-bold text-deep-espresso tabular-nums">
                      ₹{dish.price}
                    </span>

                    {!canOrder ? (
                      <button
                        type="button"
                        disabled
                        className="px-3.5 py-2 rounded-[12px] bg-apricot-tint text-on-surface-muted text-xs font-semibold cursor-not-allowed"
                      >
                        {dish.allowed ? "Closed" : "Blocked"}
                      </button>
                    ) : qty > 0 ? (
                      <div className="inline-flex items-center gap-1.5 bg-burnt-orange text-deep-espresso rounded-[12px] px-1.5 py-1 shadow-sm">
                        <button
                          type="button"
                          disabled={busyId === dish.id}
                          aria-label={`Decrease quantity of ${dish.name}`}
                          onClick={() =>
                            void mutateCart(dish.id, qty - 1, "set", dish.name)
                          }
                          className="w-7 h-7 rounded-[8px] hover:bg-burnt-orange-hover flex items-center justify-center font-bold"
                        >
                          −
                        </button>
                        <span className="px-1.5 text-xs font-bold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === dish.id}
                          aria-label={`Increase quantity of ${dish.name}`}
                          onClick={() =>
                            void mutateCart(dish.id, qty + 1, "set", dish.name)
                          }
                          className="w-7 h-7 rounded-[8px] hover:bg-burnt-orange-hover flex items-center justify-center font-bold"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === dish.id}
                        onClick={() =>
                          void mutateCart(dish.id, 1, "add", dish.name)
                        }
                        className="px-4 py-2 rounded-[12px] bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
                      >
                        {busyId === dish.id ? "Adding..." : "+ Add"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      {/* Dish Detail Modal */}
      {selectedDish && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dish-modal-title"
          onClick={() => setSelectedDish(null)}
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-deep-espresso/60"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-warm-cream border border-outline rounded-[24px] shadow-xl max-w-lg w-full overflow-hidden flex flex-col"
          >
            <div className="bg-apricot-peach px-6 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-[22px] text-deep-espresso"
                  aria-hidden="true"
                >
                  restaurant_menu
                </span>
                <span className="text-xs font-semibold text-deep-espresso uppercase tracking-wide">
                  Dish details
                </span>
              </div>
              <button
                type="button"
                aria-label="Close dish details"
                onClick={() => setSelectedDish(null)}
                className="w-8 h-8 rounded-full bg-soft-white border border-outline text-deep-espresso flex items-center justify-center hover:bg-apricot-tint"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="dish-modal-title"
                    className="font-headline text-xl font-bold text-deep-espresso"
                  >
                    {selectedDish.name}
                  </h2>
                  <p className="text-xs text-on-surface-muted mt-1">
                    {selectedDish.is_jain
                      ? "Vegetarian · Jain-friendly"
                      : selectedDish.veg_type === "veg"
                      ? "Vegetarian"
                      : selectedDish.veg_type === "egg"
                      ? "Eggetarian"
                      : "Non-vegetarian"}{" "}
                    · Prep ~{selectedDish.prep_minutes} min
                    {selectedDish.spice_level != null
                      ? ` · Spice ${selectedDish.spice_level}/5`
                      : ""}
                  </p>
                </div>
                <span className="font-headline text-xl font-bold text-deep-espresso tabular-nums shrink-0">
                  ₹{selectedDish.price}
                </span>
              </div>

              {/* Safety & Allergen Box */}
              <div
                className={`rounded-[16px] p-3.5 border flex items-start gap-2.5 ${
                  selectedDish.allowed
                    ? "bg-basil-soft border-basil-green/40 text-basil-green-deep"
                    : "bg-red-50 border-red-200 text-red-700"
                }`}
              >
                <span
                  className="material-symbols-outlined text-[20px] shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  {selectedDish.allowed ? "check_circle" : "block"}
                </span>
                <div className="text-xs flex flex-col gap-1">
                  <p className="font-semibold">
                    {selectedDish.allowed
                      ? "Allowed for your profile (based on menu data)"
                      : selectedDish.blocked_reason ??
                        "Blocked by your profile constraints"}
                  </p>
                  <p>
                    Allergens (menu data):{" "}
                    {selectedDish.allergens.length > 0
                      ? selectedDish.allergens.join(" · ")
                      : "None listed"}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-outline flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 bg-soft-white border border-outline rounded-[12px] px-2 py-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    className="w-8 h-8 rounded-[8px] hover:bg-apricot-tint text-deep-espresso font-bold"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm font-bold tabular-nums">
                    {modalQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setModalQty((q) => Math.min(20, q + 1))}
                    className="w-8 h-8 rounded-[8px] hover:bg-apricot-tint text-deep-espresso font-bold"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={
                    !selectedDish.allowed ||
                    !restaurant?.is_open ||
                    busyId === selectedDish.id
                  }
                  onClick={async () => {
                    const ok = await mutateCart(
                      selectedDish.id,
                      modalQty,
                      "add",
                      selectedDish.name
                    );
                    if (ok) setSelectedDish(null);
                  }}
                  className="flex-1 bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm px-5 py-2.5 rounded-[12px] shadow-sm disabled:bg-apricot-tint disabled:text-on-surface-muted disabled:cursor-not-allowed tabular-nums"
                >
                  {selectedDish.allowed && restaurant?.is_open
                    ? `Add to Bag · ₹${selectedDish.price * modalQty}`
                    : selectedDish.allowed
                    ? "Restaurant closed"
                    : "Blocked by profile"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Cart Summary Drawer */}
      {cartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Your Food Bag"
          onClick={() => setCartOpen(false)}
          className="fixed inset-0 z-40 flex justify-end bg-deep-espresso/50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-warm-cream border-l border-outline w-full max-w-md min-h-screen p-6 flex flex-col justify-between gap-4 shadow-xl"
          >
            <div className="flex flex-col gap-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-outline pb-3">
                <div>
                  <h2 className="font-headline text-lg font-semibold text-deep-espresso">
                    Your Food Bag
                  </h2>
                  {cart.restaurant?.name && (
                    <p className="text-xs text-on-surface-muted">
                      {cart.restaurant.name}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close bag"
                  onClick={() => setCartOpen(false)}
                  className="w-9 h-9 rounded-full bg-soft-white border border-outline text-deep-espresso flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              {cart.items.length === 0 ? (
                <p className="text-sm text-on-surface-muted py-8 text-center">
                  Your bag is empty. Add a safe dish from this menu to begin.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {cart.items.map((item) => (
                    <div
                      key={item.dish_id}
                      className="bg-soft-white border border-outline rounded-[14px] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-deep-espresso truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-on-surface-muted tabular-nums">
                          ₹{item.unit_price} each
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1.5 bg-warm-cream border border-outline rounded-[10px] px-1.5 py-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === item.dish_id}
                          onClick={() =>
                            void mutateCart(
                              item.dish_id,
                              item.quantity - 1,
                              "set",
                              item.name
                            )
                          }
                          className="w-6 h-6 rounded-[6px] hover:bg-apricot-tint font-bold text-deep-espresso"
                        >
                          −
                        </button>
                        <span className="text-xs font-bold px-1 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === item.dish_id}
                          onClick={() =>
                            void mutateCart(
                              item.dish_id,
                              item.quantity + 1,
                              "set",
                              item.name
                            )
                          }
                          className="w-6 h-6 rounded-[6px] hover:bg-apricot-tint font-bold text-deep-espresso"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-outline pt-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-on-surface-muted">Total</span>
                <span className="font-headline text-xl font-bold text-deep-espresso tabular-nums">
                  ₹{cart.total}
                </span>
              </div>
              <Link
                href="/cart"
                className="w-full text-center bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm py-3 rounded-[12px] shadow-sm transition-colors"
              >
                Open Your Food Bag
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-[14px] shadow-lg flex items-center gap-3 text-sm font-medium ${
            toast.type === "ok"
              ? "bg-deep-espresso text-on-deep-espresso"
              : "bg-red-700 text-white"
          }`}
        >
          <span
            className="material-symbols-outlined text-[18px] text-golden-yellow"
            aria-hidden="true"
          >
            {toast.type === "ok" ? "check_circle" : "error"}
          </span>
          <span>{toast.text}</span>
          {toast.type === "ok" && (
            <button
              type="button"
              onClick={() => {
                setToast(null);
                setCartOpen(true);
              }}
              className="text-golden-yellow underline text-xs font-semibold ml-1"
            >
              View Bag
            </button>
          )}
        </div>
      )}
    </div>
  );
}
