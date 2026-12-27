"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

interface OrderItem {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
}

interface TrackedOrder {
  order_id: string;
  restaurant_name: string;
  status: string;
  total: number;
  address: string;
  eta_minutes_left: number;
  timeline: Array<{ status: string; at: string }>;
  items: OrderItem[];
}

const STAGES = [
  { code: "PLACED", title: "Order Placed", desc: "Your order has been received." },
  { code: "ACCEPTED", title: "Restaurant Accepted", desc: "The restaurant has confirmed your order." },
  { code: "PREPARING", title: "Preparing Your Food", desc: "Your delicious food is being prepared." },
  { code: "OUT_FOR_DELIVERY", title: "Out for Delivery", desc: "Your delivery partner is on the way!" },
  { code: "DELIVERED", title: "Delivered", desc: "Enjoy your meal!" },
];

export default function LiveOrderTrackingPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [streamState, setStreamState] = useState<"live" | "done" | "error">("live");
  const [lastUpdated, setLastUpdated] = useState<string>("Just now");
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  async function loadOrder() {
    if (!orderId) return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setError("Please sign in to track this order.");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Order not found.");
        return;
      }
      setOrder(data.order);
      setLastUpdated(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
      if (data.order.status === "DELIVERED" || data.order.status === "CANCELLED") {
        setStreamState("done");
      }
    } catch {
      setError("Network error while loading order.");
    }
  }

  useEffect(() => {
    void loadOrder();
    if (!orderId) return;
    const es = new EventSource(`/api/orders/${encodeURIComponent(orderId)}/stream`);
    es.addEventListener("status", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          status: string;
          etaMinutesLeft: number;
          timeline: Array<{ status: string; at: string }>;
        };
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                status: data.status,
                eta_minutes_left: data.etaMinutesLeft,
                timeline: data.timeline ?? prev.timeline,
              }
            : prev
        );
        setLastUpdated(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
        if (data.status === "DELIVERED" || data.status === "CANCELLED") {
          setStreamState("done");
          es.close();
        } else {
          setStreamState("live");
        }
      } catch {
        // ignore
      }
    });
    es.onerror = () => {
      setStreamState("error");
      es.close();
    };
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  async function cancelOrder() {
    if (!order) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.order_id)}/cancel`, {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not cancel order.");
        return;
      }
      await loadOrder();
    } finally {
      setCancelling(false);
    }
  }

  if (error && !order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="rounded-[24px] bg-burnt-orange-soft border border-red-300 p-6 text-red-800 text-sm flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <Link
            href="/login"
            className="px-4 py-1.5 rounded-full bg-burnt-orange text-deep-espresso text-xs font-semibold"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-8">
        <div className="h-64 rounded-[28px] bg-warm-cream border border-outline animate-pulse" />
      </div>
    );
  }

  const isCancelled = order.status === "CANCELLED";
  const isDelivered = order.status === "DELIVERED";
  const activeIdx = isCancelled ? -1 : Math.max(0, STAGES.findIndex((s) => s.code === order.status));
  const currentStage = STAGES[activeIdx] ?? STAGES[0]!;
  const cancellable = order.status === "PLACED" || order.status === "ACCEPTED";
  const progressPct = isDelivered ? 100 : (activeIdx / (STAGES.length - 1)) * 100;

  return (
    <div className="max-w-6xl w-full mx-auto px-4 md:px-8 py-8 flex flex-col gap-8">
      {/* Stitch Warm Apricot Hero */}
      <section className="bg-apricot-peach rounded-[28px] border border-outline shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <BrandLogo variant="icon" surface="light" className="h-9 w-9" />
            <span className="bg-warm-cream border border-outline px-3 py-1 rounded-full font-mono text-xs text-deep-espresso">
              Order #{order.order_id.slice(0, 8)}
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                isCancelled
                  ? "bg-burnt-orange-soft text-red-800"
                  : streamState === "error"
                  ? "bg-golden-soft text-deep-espresso"
                  : "bg-basil-soft text-basil-green-deep"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isCancelled ? "bg-red-700" : "bg-basil-green-deep"
                }`}
              />
              {isCancelled
                ? "Order cancelled"
                : isDelivered
                ? "Delivered"
                : streamState === "error"
                ? "Reconnecting..."
                : "Live updates active"}
            </span>
          </div>
          <h1 className="font-headline text-3xl font-semibold text-deep-espresso">
            {isCancelled
              ? "This order was cancelled"
              : isDelivered
              ? "Your order has been delivered!"
              : "Your food is on its way!"}
          </h1>
          <p className="text-sm text-deep-espresso/90 tabular-nums">
            Last updated: {lastUpdated}
          </p>
        </div>

        <div className="bg-warm-cream border border-outline rounded-[24px] p-4 flex items-center gap-4 shadow-sm self-start lg:self-auto">
          <BrandLogo variant="icon" surface="light" className="h-14 w-14" />
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-base text-deep-espresso">
              {order.restaurant_name}
            </span>
            <span className="text-xs text-on-surface-muted">Estimated arrival</span>
            <span className="font-headline font-semibold text-base text-deep-espresso tabular-nums">
              {isCancelled
                ? "Cancelled"
                : isDelivered
                ? "Delivered"
                : `~${order.eta_minutes_left} mins`}
            </span>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-burnt-orange-soft border border-red-300 text-red-800 p-4 text-sm">
          {error}
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Animated Vertical Scooter Timeline */}
        <section className="lg:col-span-7 xl:col-span-8 bg-warm-cream rounded-[28px] border border-outline shadow-sm p-6 flex flex-col gap-6">
          <div className="flex items-center justify-between border-b border-outline pb-4">
            <div>
              <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
                Delivery Progress
              </h2>
              <p className="text-sm text-on-surface-muted">
                {isCancelled ? "This order was cancelled." : currentStage.desc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOrder()}
              className="bg-soft-white hover:bg-apricot-tint border border-outline text-deep-espresso text-xs font-semibold px-3.5 py-2 rounded-xl"
            >
              Refresh
            </button>
          </div>

          {isCancelled ? (
            <div className="bg-soft-white border border-red-200 rounded-[20px] p-6 space-y-4">
              <h3 className="font-headline text-xl font-semibold text-deep-espresso">
                Order Cancelled
              </h3>
              <p className="text-sm text-on-surface-muted">
                This order was cancelled and will not be prepared or delivered.
              </p>
              <Link
                href="/discover"
                className="inline-block bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-xs px-4 py-2 rounded-full"
              >
                Explore Kitchens
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* 5-Stage Timeline */}
              <div className="md:col-span-7 relative bg-soft-white border border-outline rounded-[20px] p-5">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className="absolute left-5 -translate-x-1/2 top-5 bottom-5 w-1 rounded-full bg-outline/70 overflow-hidden"
                  >
                    <div
                      className="w-full rounded-full transition-all duration-700"
                      style={{
                        height: `${progressPct}%`,
                        background: "linear-gradient(to bottom, #66865A 0%, #E98232 100%)",
                      }}
                    />
                  </div>

                  {/* Animated Scooter Icon aligned with active stage */}
                  <div
                    aria-hidden="true"
                    className="absolute -left-2 z-20 pointer-events-none transition-all duration-700"
                    style={{ top: `calc(${progressPct}% - 10px)` }}
                  >
                    <div
                      className={`w-11 h-11 rounded-full bg-warm-cream border-2 border-burnt-orange shadow-md flex items-center justify-center ${
                        isDelivered ? "" : "tg-scooter-moving"
                      }`}
                    >
                      <svg width="32" height="32" viewBox="0 0 48 48" fill="none">
                        <rect x="6" y="19" width="11" height="10" rx="2.5" fill="#E98232" stroke="#382317" strokeWidth="1.8" />
                        <path d="M9 22H14" stroke="#FFF5E8" strokeWidth="1.6" strokeLinecap="round" />
                        <path d="M19 21C19 18.5 21 17 23.5 17H25.5C27.5 17 29 18.5 29.5 20.5L31 24H21L19 21Z" fill="#66865A" stroke="#382317" strokeWidth="1.6" strokeLinejoin="round" />
                        <circle cx="25" cy="12.5" r="4.5" fill="#F6B887" stroke="#382317" strokeWidth="1.7" />
                        <path d="M10 31C10 27.5 13 25.5 17 25.5H28.5L32 21H35.5" stroke="#382317" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M12 31H35.5C37.2 31 38.5 32.2 38.5 33.8H11.5L12 31Z" fill="#E98232" stroke="#382317" strokeWidth="1.7" strokeLinejoin="round" />
                        <g className="tg-wheel">
                          <circle cx="14" cy="36" r="4.5" fill="#FFF5E8" stroke="#382317" strokeWidth="2" />
                          <circle cx="14" cy="36" r="1.4" fill="#E98232" />
                        </g>
                        <g className="tg-wheel">
                          <circle cx="35" cy="36" r="4.5" fill="#FFF5E8" stroke="#382317" strokeWidth="2" />
                          <circle cx="35" cy="36" r="1.4" fill="#E98232" />
                        </g>
                      </svg>
                    </div>
                  </div>

                  <ol className="flex flex-col gap-5 relative z-10">
                    {STAGES.map((st, i) => {
                      const completed = isDelivered || i < activeIdx;
                      const active = !isDelivered && i === activeIdx;
                      return (
                        <li key={st.code} className="flex items-start gap-3.5">
                          <span
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 border-soft-white text-xs font-bold ${
                              completed
                                ? "bg-basil-green text-soft-white shadow-sm"
                                : active
                                ? "tg-active-dot bg-burnt-orange text-deep-espresso shadow-md"
                                : "bg-warm-cream border-outline-strong text-on-surface-muted"
                            }`}
                          >
                            {completed ? "✓" : i + 1}
                          </span>
                          <div
                            className={`flex-1 rounded-xl px-3.5 py-2.5 border ${
                              completed
                                ? "border-basil-green/35 bg-basil-soft/35"
                                : active
                                ? "border-2 border-burnt-orange bg-apricot-tint/70 shadow-sm"
                                : "border-outline bg-soft-white"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-deep-espresso">
                                {st.title}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  completed
                                    ? "bg-basil-soft text-basil-green-deep"
                                    : active
                                    ? "bg-burnt-orange text-deep-espresso"
                                    : "bg-warm-cream border border-outline text-on-surface-muted"
                                }`}
                              >
                                {completed ? "Done" : active ? "Active" : "Upcoming"}
                              </span>
                            </div>
                            <p className="text-xs text-on-surface-muted mt-0.5">
                              {st.desc}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>

              {/* Status Highlight Card */}
              <div className="md:col-span-5 flex flex-col gap-4">
                <div className="bg-apricot-peach/65 border border-outline rounded-[20px] p-5 shadow-sm flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-deep-espresso">
                      Current Status
                    </span>
                    <span className="bg-burnt-orange text-deep-espresso px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                      Stage {activeIdx + 1} of 5
                    </span>
                  </div>
                  <h3 className="font-headline text-2xl font-semibold text-deep-espresso">
                    {currentStage.title}
                  </h3>
                  <p className="text-sm text-deep-espresso">{currentStage.desc}</p>
                  {order.status === "PREPARING" && (
                    <div className="tg-prep-steam bg-warm-cream border border-burnt-orange/50 rounded-xl px-3 py-2 text-xs font-semibold text-deep-espresso">
                      Freshly cooking in the kitchen...
                    </div>
                  )}
                  <div className="bg-warm-cream border border-outline rounded-xl p-3 text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-on-surface-muted">ETA remaining</span>
                      <span className="font-semibold text-deep-espresso tabular-nums">
                        {isDelivered ? "Arrived" : `~${order.eta_minutes_left} min`}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-outline pt-2">
                      <span className="text-on-surface-muted">Last updated</span>
                      <span className="font-semibold text-deep-espresso tabular-nums">
                        {lastUpdated}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: Order Summary & Actions */}
        <aside className="lg:col-span-5 xl:col-span-4 flex flex-col gap-6">
          <div className="bg-warm-cream rounded-[24px] border border-outline shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline pb-3">
              <h2 className="font-headline text-lg font-semibold text-deep-espresso">
                Your Order
              </h2>
              <span className="font-headline text-base font-semibold text-deep-espresso tabular-nums">
                ₹{order.total}
              </span>
            </div>

            <div className="flex flex-col gap-2 text-sm text-deep-espresso">
              {order.items.map((item) => (
                <div key={item.dish_id} className="flex justify-between">
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-semibold tabular-nums">
                    ₹{item.unit_price * item.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-outline pt-3">
              <span className="text-xs text-on-surface-muted">Delivery address</span>
              <p className="text-sm text-deep-espresso mt-0.5">{order.address}</p>
            </div>
          </div>

          <div className="bg-warm-cream rounded-[24px] border border-outline shadow-sm p-6 flex flex-col gap-3">
            {cancellable ? (
              <button
                type="button"
                disabled={cancelling}
                onClick={cancelOrder}
                className="w-full bg-burnt-orange-soft hover:bg-apricot-tint text-red-800 border border-red-300 font-semibold text-sm py-2.5 rounded-full disabled:opacity-50"
              >
                {cancelling ? "Cancelling..." : "Cancel Order"}
              </button>
            ) : (
              <p className="text-xs text-on-surface-muted text-center">
                {isCancelled
                  ? "Order cancelled."
                  : isDelivered
                  ? "This order has been delivered."
                  : "Cancellation is closed once your food starts preparing."}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/orders"
                className="text-center bg-soft-white hover:bg-apricot-tint text-deep-espresso border border-outline font-semibold text-xs py-2.5 rounded-full"
              >
                All Orders
              </Link>
              <Link
                href="/"
                className="text-center bg-soft-white hover:bg-apricot-tint text-deep-espresso border border-outline font-semibold text-xs py-2.5 rounded-full"
              >
                Back to Home
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
