"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface CartItem {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface CartDTO {
  restaurant: { id: string; name: string; is_open: boolean } | null;
  items: CartItem[];
  subtotal: number;
  total: number;
  budget: number;
  eta_minutes: number | null;
  applied_constraints: { diet: string; allergens: string[] };
  warnings: string[];
}

interface SafetyReport {
  note: string;
  diet: string;
  all_diet_ok: boolean;
  allergens_checked: string[];
  items: Array<{
    dish_id: string;
    name: string;
    diet_ok: boolean;
    allergens_checked: string[];
    allergens_found: string[];
  }>;
  total: number;
  budget: number;
  within_budget: boolean;
  eta_minutes: number | null;
  restaurant_open: boolean;
  high_value: boolean;
}

interface PreviewData {
  confirmation_id: string;
  delivery_address: string;
  expires_at: string;
  high_value: boolean;
  safety_report: SafetyReport;
}

export default function CartPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [placing, setPlacing] = useState(false);
  const [stage2ConfId, setStage2ConfId] = useState<string | null>(null);

  async function loadCart() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.status === 401) {
        setError("Please sign in to view your Food Bag.");
        setCart(null);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Failed to load cart.");
        return;
      }
      setCart(data.cart ?? null);
    } catch {
      setError("Network error while loading cart.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCart();
  }, []);

  async function updateQty(dishId: string, nextQty: number) {
    setError(null);
    setPreview(null);
    const res = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dishId, quantity: Math.max(0, nextQty), mode: "set" }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not update quantity.");
      return;
    }
    setCart(data.cart ?? null);
  }

  async function clearBag() {
    setPreview(null);
    const res = await fetch("/api/cart", { method: "DELETE" });
    if (res.ok) await loadCart();
  }

  async function openPreview() {
    setError(null);
    const res = await fetch("/api/orders/preview", { method: "POST" });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not preview order.");
      return;
    }
    setPreview(data);
    setStage2ConfId(null);
  }

  async function confirmOrder() {
    if (!preview) return;
    setPlacing(true);
    setError(null);
    try {
      const confId = stage2ConfId ?? preview.confirmation_id;
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmationId: confId }),
      });
      const data = await res.json().catch(() => null);
      if (
        res.status === 409 &&
        data?.error?.code === "HIGH_VALUE_CONFIRMATION_REQUIRED" &&
        data?.error?.details?.confirmation_id
      ) {
        setStage2ConfId(String(data.error.details.confirmation_id));
        setError(
          `Order is above ₹2,000. Click "Confirm Second Time" to place it.`
        );
        return;
      }
      if (!res.ok) {
        setError(data?.error?.message ?? "Order placement failed.");
        return;
      }
      setPreview(null);
      router.push("/orders");
      router.refresh();
    } finally {
      setPlacing(false);
    }
  }

  const totalQty =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const budgetPct = cart
    ? Math.min(100, Math.round((cart.total / Math.max(1, cart.budget)) * 100))
    : 0;
  const overBudget = cart ? cart.total > cart.budget : false;

  return (
    <div className="max-w-6xl w-full mx-auto px-4 md:px-8 py-8 flex flex-col gap-8">
      {/* Stitch Warm Apricot Page Header */}
      <section className="bg-apricot-peach rounded-[28px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] p-6 lg:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-headline text-3xl font-semibold text-deep-espresso">
            Your Food Bag
          </h1>
          <p className="text-base text-deep-espresso/90">
            Almost time to enjoy something delicious.
          </p>
        </div>
        {cart?.restaurant && (
          <div className="bg-warm-cream border border-outline rounded-[20px] px-4 py-2.5 flex items-center gap-3 self-start sm:self-auto shadow-sm">
            <span className="text-burnt-orange text-lg" aria-hidden="true">●</span>
            <div className="flex flex-col">
              <span className="text-xs font-medium text-on-surface-muted">
                {cart.restaurant.name} ({cart.restaurant.is_open ? "Open" : "Closed"})
              </span>
              <span className="text-sm font-semibold text-deep-espresso tabular-nums">
                {cart.eta_minutes != null ? `ETA ~${cart.eta_minutes} min` : "Ready to preview"}
              </span>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="bg-burnt-orange-soft border border-red-300 text-red-800 rounded-[20px] p-4 text-sm flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          {error.includes("sign in") && (
            <Link
              href="/login"
              className="px-4 py-1.5 rounded-full bg-burnt-orange text-deep-espresso text-xs font-semibold"
            >
              Sign in
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <div className="h-56 rounded-[24px] bg-warm-cream border border-outline animate-pulse" />
      ) : !cart || cart.items.length === 0 ? (
        <section className="bg-warm-cream border border-outline rounded-[28px] p-10 text-center flex flex-col items-center gap-4 max-w-lg mx-auto shadow-sm">
          <div className="h-16 w-16 rounded-full bg-apricot-tint flex items-center justify-center text-2xl font-bold text-burnt-orange">
            TG
          </div>
          <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
            Your food bag is empty
          </h2>
          <p className="text-sm text-on-surface-muted">
            Browse nearby kitchens or ask Genie for a tailored recommendation.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/discover"
              className="bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm px-5 py-2.5 rounded-full shadow-sm"
            >
              Continue Exploring
            </Link>
            <Link
              href="/chat"
              className="bg-soft-white hover:bg-apricot-tint text-deep-espresso border border-outline font-semibold text-sm px-5 py-2.5 rounded-full"
            >
              Chat with Genie
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Selected Dishes */}
          <section className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
                Selected Dishes
              </h2>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-on-surface-muted tabular-nums">
                  {totalQty} {totalQty === 1 ? "item" : "items"}
                </span>
                <button
                  type="button"
                  onClick={clearBag}
                  className="text-xs font-semibold text-red-700 underline"
                >
                  Clear bag
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              {cart.items.map((item) => (
                <article
                  key={item.dish_id}
                  className="bg-warm-cream rounded-[20px] border border-outline shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-apricot-tint to-golden-soft border border-outline flex items-center justify-center font-mono text-xs text-deep-espresso shrink-0">
                      {item.dish_id}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-base text-deep-espresso truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs text-on-surface-muted tabular-nums">
                        {cart.restaurant?.name} · ₹{item.unit_price} each
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <span className="font-headline text-base font-semibold text-deep-espresso tabular-nums">
                      ₹{item.line_total}
                    </span>
                    <div className="inline-flex items-center gap-1 bg-soft-white border border-outline rounded-xl px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.name}`}
                        className="w-7 h-7 rounded-lg hover:bg-apricot-tint text-deep-espresso font-bold"
                      >
                        −
                      </button>
                      <span className="text-xs font-semibold text-deep-espresso w-6 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                        aria-label={`Increase quantity of ${item.name}`}
                        className="w-7 h-7 rounded-lg hover:bg-apricot-tint text-deep-espresso font-bold"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateQty(item.dish_id, 0)}
                      aria-label={`Remove ${item.name}`}
                      className="text-on-surface-muted hover:text-red-700 text-xs font-semibold px-2 py-1"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/discover"
                className="bg-warm-cream hover:bg-apricot-tint text-deep-espresso border border-outline text-xs font-semibold px-4 py-2.5 rounded-full"
              >
                Continue Exploring
              </Link>
              <Link
                href="/chat"
                className="bg-warm-cream hover:bg-apricot-tint text-deep-espresso border border-outline text-xs font-semibold px-4 py-2.5 rounded-full"
              >
                Chat with Genie
              </Link>
            </div>
          </section>

          {/* Right: Order Summary */}
          <aside className="lg:col-span-5 xl:col-span-4 bg-warm-cream rounded-[28px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] p-6 flex flex-col gap-4 lg:sticky lg:top-24">
            <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
              Order Summary
            </h2>

            <div className="flex flex-col gap-2.5 border-b border-outline pb-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-muted">Item subtotal</span>
                <span className="font-semibold text-deep-espresso tabular-nums">
                  ₹{cart.subtotal}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-muted">Diet applied</span>
                <span className="px-2 py-0.5 rounded-full bg-basil-soft text-basil-green-deep text-xs font-semibold">
                  {cart.applied_constraints.diet}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-muted">Allergens excluded</span>
                <span className="text-xs font-semibold text-deep-espresso">
                  {cart.applied_constraints.allergens.join(", ") || "none"}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-headline text-lg font-semibold text-deep-espresso">
                Final Total
              </span>
              <span className="font-headline text-2xl font-semibold text-deep-espresso tabular-nums">
                ₹{cart.total}
              </span>
            </div>

            <div className="bg-soft-white border border-outline rounded-2xl p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-deep-espresso">Your configured budget</span>
                <span className="text-deep-espresso tabular-nums">
                  ₹{cart.budget}
                </span>
              </div>
              <div className="w-full h-2.5 bg-apricot-tint rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    overBudget ? "bg-red-600" : "bg-basil-green"
                  }`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
              <p
                className={`text-xs font-medium tabular-nums ${
                  overBudget ? "text-red-700" : "text-basil-green-deep"
                }`}
              >
                {overBudget
                  ? `₹${cart.total - cart.budget} over your ₹${cart.budget} budget`
                  : `₹${cart.budget - cart.total} remaining within your ₹${cart.budget} budget`}
              </p>
            </div>

            <button
              type="button"
              onClick={openPreview}
              disabled={!cart.restaurant?.is_open || overBudget}
              className="w-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm py-3 rounded-full shadow-sm disabled:opacity-50 transition-colors"
            >
              Preview Order & Safety Receipt →
            </button>

            <p className="text-[11px] text-on-surface-muted text-center">
              Totals are verified against restaurant pricing. Nothing is placed
              without your explicit confirmation.
            </p>
          </aside>
        </div>
      )}

      {/* Order Preview & Safety Receipt Modal */}
      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-deep-espresso/60"
        >
          <div className="bg-warm-cream border border-outline rounded-[28px] shadow-xl max-w-lg w-full p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline pb-3">
              <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
                Order Preview
              </h2>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="w-9 h-9 rounded-full bg-soft-white border border-outline text-deep-espresso font-bold"
              >
                ×
              </button>
            </div>

            <div className="rounded-2xl bg-basil-soft/70 border border-basil-green/40 p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between font-semibold text-deep-espresso">
                <span>Safety Receipt</span>
                <span className="font-normal">{preview.safety_report.note}</span>
              </div>
              <p>
                Diet ({preview.safety_report.diet}):{" "}
                {preview.safety_report.all_diet_ok ? "OK" : "Blocked"} · Budget: ₹
                {preview.safety_report.total}/₹{preview.safety_report.budget} ·
                Restaurant: {preview.safety_report.restaurant_open ? "Open" : "Closed"}
              </p>
            </div>

            <div className="bg-soft-white border border-outline rounded-2xl p-3.5 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Delivering to</span>
                <span className="font-medium text-deep-espresso text-right">
                  {preview.delivery_address}
                </span>
              </div>
              <div className="flex justify-between font-bold text-base pt-1">
                <span>Total Payable</span>
                <span className="tabular-nums">₹{preview.safety_report.total}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="flex-1 bg-soft-white hover:bg-apricot-tint text-deep-espresso border border-outline font-semibold text-sm py-2.5 rounded-full"
              >
                Edit Bag
              </button>
              <button
                type="button"
                disabled={placing}
                onClick={confirmOrder}
                className="flex-1 bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm py-2.5 rounded-full shadow-sm disabled:opacity-50"
              >
                {placing
                  ? "Placing..."
                  : stage2ConfId
                  ? "Confirm Second Time (>₹2,000)"
                  : "Place Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
