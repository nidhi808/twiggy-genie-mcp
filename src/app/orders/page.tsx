"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface OrderItemSummary {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
}

interface OrderSummary {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: string;
  total: number;
  address: string;
  eta_minutes?: number;
  eta_minutes_left: number;
  placed_at: string;
  items?: OrderItemSummary[];
}

type FilterTab = "all" | "active" | "delivered" | "cancelled";

const ACTIVE_STATUSES = new Set([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
]);

function bucketStatus(status: string): Exclude<FilterTab, "all"> {
  if (ACTIVE_STATUSES.has(status)) return "active";
  if (status === "DELIVERED") return "delivered";
  return "cancelled";
}

function statusMeta(status: string): {
  label: string;
  icon: string;
  className: string;
} {
  if (status === "DELIVERED") {
    return {
      label: "Delivered",
      icon: "check_circle",
      className: "bg-basil-soft text-basil-green-deep border border-basil-green/30",
    };
  }
  if (status === "CANCELLED") {
    return {
      label: "Cancelled",
      icon: "cancel",
      className: "bg-red-50 text-red-700 border border-red-200",
    };
  }
  const readable = status
    .toLowerCase()
    .split("_")
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");
  return {
    label: readable,
    icon: status === "OUT_FOR_DELIVERY" ? "two_wheeler" : "schedule",
    className: "bg-burnt-orange-soft text-deep-espresso border border-burnt-orange/40",
  };
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.status === 401) {
        setSignedOut(true);
        setOrders([]);
        return;
      }
      if (!res.ok) {
        setToast({ type: "err", text: "Could not load your orders right now." });
        return;
      }
      const data = await res.json();
      setOrders(data.orders ?? []);
      setSignedOut(false);
    } catch {
      setToast({ type: "err", text: "Network error while loading orders." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const counts = useMemo(() => {
    let active = 0;
    let delivered = 0;
    let cancelled = 0;
    for (const o of orders) {
      const b = bucketStatus(o.status);
      if (b === "active") active += 1;
      else if (b === "delivered") delivered += 1;
      else cancelled += 1;
    }
    return { all: orders.length, active, delivered, cancelled };
  }, [orders]);

  const visibleOrders = useMemo(() => {
    if (filter === "all") return orders;
    return orders.filter((o) => bucketStatus(o.status) === filter);
  }, [orders, filter]);

  async function cancelOrder(id: string) {
    setCancellingId(id);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({
          type: "err",
          text: data?.error?.message ?? "Could not cancel order.",
        });
        return;
      }
      setToast({ type: "ok", text: `Order #${id.slice(0, 8)} cancelled.` });
      await load();
    } catch {
      setToast({ type: "err", text: "Network error while cancelling order." });
    } finally {
      setCancellingId(null);
    }
  }

  async function reorder(order: OrderSummary) {
    const items = order.items ?? [];
    if (items.length === 0) {
      setToast({
        type: "err",
        text: "No item details available to reorder for this order.",
      });
      return;
    }
    setReorderingId(order.order_id);
    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i]!;
        const res = await fetch("/api/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dishId: item.dish_id,
            quantity: item.quantity,
            mode: "add",
            replaceCart: i === 0,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setToast({
            type: "err",
            text:
              data?.error?.message ??
              `Could not add ${item.name} back to your bag.`,
          });
          return;
        }
      }
      setToast({
        type: "ok",
        text: `Added items from ${order.restaurant_name} to your bag.`,
      });
      router.push("/cart");
    } catch {
      setToast({ type: "err", text: "Network error while reordering." });
    } finally {
      setReorderingId(null);
    }
  }

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: "all", label: "All Orders", count: counts.all },
    { key: "active", label: "Active", count: counts.active },
    { key: "delivered", label: "Delivered", count: counts.delivered },
    { key: "cancelled", label: "Cancelled", count: counts.cancelled },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-soft-white text-on-surface pb-16">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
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

        {/* Warm Apricot Header Banner */}
        <section className="bg-warm-cream border border-outline rounded-[24px] p-6 lg:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.08)]">
          <div className="flex flex-col gap-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-burnt-orange">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                receipt_long
              </span>
              <span>Order History</span>
            </div>
            <h1 className="font-headline text-2xl lg:text-3xl font-bold text-deep-espresso">
              Your Orders
            </h1>
            <p className="text-sm text-on-surface-muted">
              All your food memories in one place. Track live deliveries or reorder favourites safely.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-soft-white border border-outline rounded-[16px] px-4 py-2.5 flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-apricot-tint text-burnt-orange">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  shopping_bag
                </span>
              </span>
              <div>
                <div className="text-lg font-bold leading-none text-deep-espresso tabular-nums">
                  {counts.all}
                </div>
                <div className="text-[11px] font-medium text-on-surface-muted mt-0.5">
                  Total orders
                </div>
              </div>
            </div>

            <div className="bg-soft-white border border-outline rounded-[16px] px-4 py-2.5 flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-basil-soft text-basil-green-deep">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  two_wheeler
                </span>
              </span>
              <div>
                <div className="text-lg font-bold leading-none text-deep-espresso tabular-nums">
                  {counts.active}
                </div>
                <div className="text-[11px] font-medium text-on-surface-muted mt-0.5">
                  Active now
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Filter Pill Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter orders by status"
            className="flex flex-wrap items-center gap-2"
          >
            {tabs.map((tab) => {
              const selected = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(tab.key)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                    selected
                      ? "bg-burnt-orange text-deep-espresso border-burnt-orange shadow-sm"
                      : "bg-warm-cream text-deep-espresso border-outline hover:bg-apricot-tint"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs tabular-nums ${
                      selected
                        ? "bg-soft-white/90 text-deep-espresso"
                        : "bg-soft-white text-on-surface-muted border border-outline"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-xs font-medium text-on-surface-muted tabular-nums">
            Showing {visibleOrders.length} of {orders.length} orders
          </p>
        </div>

        {/* Content states */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="bg-warm-cream border border-outline rounded-[20px] p-5 h-56 animate-pulse"
              />
            ))}
          </div>
        ) : signedOut ? (
          <div className="bg-warm-cream border border-outline rounded-[24px] p-10 text-center flex flex-col items-center gap-4">
            <span className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-apricot-tint text-burnt-orange">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                lock
              </span>
            </span>
            <div>
              <h2 className="font-headline text-xl font-semibold text-deep-espresso">
                Sign in to view your orders
              </h2>
              <p className="text-sm text-on-surface-muted mt-1">
                Your order history, live tracking, and reorder actions are tied to your account.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-sm font-semibold"
            >
              Sign in
            </Link>
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="bg-warm-cream border border-outline rounded-[24px] p-10 text-center flex flex-col items-center gap-4">
            <span className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-apricot-tint text-burnt-orange">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                ramen_dining
              </span>
            </span>
            <div>
              <h2 className="font-headline text-xl font-semibold text-deep-espresso">
                {orders.length === 0
                  ? "No orders yet"
                  : `No ${filter} orders`}
              </h2>
              <p className="text-sm text-on-surface-muted mt-1">
                {orders.length === 0
                  ? "Ask Genie or browse Discover to place your first safe order."
                  : "Try switching filter tabs to see your other orders."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/chat"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  auto_awesome
                </span>
                Order with Genie
              </Link>
              <Link
                href="/discover"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-soft-white border border-outline hover:bg-apricot-tint text-deep-espresso text-sm font-semibold"
              >
                Explore Discover
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {visibleOrders.map((order) => {
              const meta = statusMeta(order.status);
              const isActive = ACTIVE_STATUSES.has(order.status);
              const canCancel =
                order.status === "PLACED" || order.status === "ACCEPTED";
              const items = order.items ?? [];

              return (
                <article
                  key={order.order_id}
                  className="bg-warm-cream border border-outline rounded-[20px] p-5 flex flex-col gap-4 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)]"
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-headline text-lg font-semibold text-deep-espresso truncate">
                        {order.restaurant_name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-muted mt-0.5">
                        <span>{formatDate(order.placed_at)}</span>
                        <span>·</span>
                        <span className="font-mono text-[11px] text-deep-espresso/80">
                          #{order.order_id.slice(0, 8)}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${meta.className}`}
                    >
                      <span
                        className="material-symbols-outlined text-[14px]"
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  {/* Active ETA strip */}
                  {isActive && (
                    <div className="bg-apricot-tint border border-burnt-orange/30 rounded-[12px] px-3 py-2 flex items-center justify-between text-xs text-deep-espresso">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <span
                          className="material-symbols-outlined text-[16px] text-burnt-orange"
                          aria-hidden="true"
                        >
                          timer
                        </span>
                        Live delivery in progress
                      </span>
                      <span className="font-semibold tabular-nums">
                        {order.eta_minutes_left > 0
                          ? `~${order.eta_minutes_left} min left`
                          : "Arriving soon"}
                      </span>
                    </div>
                  )}

                  {/* Line items */}
                  {items.length > 0 && (
                    <div className="flex flex-col gap-2">
                      {items.map((item, idx) => (
                        <div
                          key={`${order.order_id}-${item.dish_id}-${idx}`}
                          className="bg-soft-white border border-outline/80 rounded-[12px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-warm-cream border border-outline text-xs font-semibold text-deep-espresso tabular-nums shrink-0">
                              {item.quantity}×
                            </span>
                            <span className="text-deep-espresso font-medium truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-deep-espresso font-semibold tabular-nums shrink-0">
                            ₹{item.unit_price * item.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Address + total */}
                  <div className="flex items-end justify-between gap-3 pt-1 border-t border-outline/70">
                    <div className="min-w-0 flex items-start gap-1.5 text-xs text-on-surface-muted">
                      <span
                        className="material-symbols-outlined text-[15px] text-burnt-orange shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        location_on
                      </span>
                      <span className="truncate">{order.address}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] font-medium text-on-surface-muted">
                        Total paid
                      </div>
                      <div className="font-headline text-lg font-bold text-deep-espresso tabular-nums leading-tight">
                        ₹{order.total}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      href={`/orders/${order.order_id}`}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                        isActive
                          ? "bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso"
                          : "bg-deep-espresso hover:bg-deep-espresso/90 text-on-deep-espresso"
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-[15px]"
                        aria-hidden="true"
                      >
                        {isActive ? "two_wheeler" : "visibility"}
                      </span>
                      <span>
                        {isActive ? "Track Live Order" : "View Details"}
                      </span>
                    </Link>

                    {items.length > 0 && (
                      <button
                        type="button"
                        disabled={reorderingId === order.order_id}
                        onClick={() => void reorder(order)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-soft-white border border-outline hover:bg-apricot-tint text-deep-espresso disabled:opacity-60 transition-colors"
                      >
                        <span
                          className="material-symbols-outlined text-[15px]"
                          aria-hidden="true"
                        >
                          replay
                        </span>
                        <span>
                          {reorderingId === order.order_id
                            ? "Adding..."
                            : "Reorder"}
                        </span>
                      </button>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancellingId === order.order_id}
                        onClick={() => void cancelOrder(order.order_id)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-semibold border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-60 transition-colors ml-auto"
                      >
                        {cancellingId === order.order_id
                          ? "Cancelling..."
                          : "Cancel"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
