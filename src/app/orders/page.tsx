"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface OrderSummary {
  order_id: string;
  restaurant_name: string;
  status: string;
  total: number;
  address: string;
  eta_minutes_left: number;
  placed_at: string;
}

const STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/orders");
    if (!res.ok) {
      setMsg("Please sign in to view your orders.");
      return;
    }
    const data = await res.json();
    setOrders(data.orders ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function cancel(id: string) {
    const res = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data?.error?.message ?? "Could not cancel order.");
      return;
    }
    setMsg(`Order ${id} cancelled.`);
    load();
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-4">Your Orders</h1>
      {msg && (
        <div className="mb-4 p-3 rounded-lg bg-orange-50 border border-orange-200 text-sm text-orange-800">
          {msg}
        </div>
      )}
      {orders.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-stone-500">
          No orders yet. Ask Genie to place your first order!
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const idx = STEPS.indexOf(o.status);
            return (
              <div
                key={o.order_id}
                className="bg-warm-cream border border-outline rounded-[20px] p-5 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)]"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="font-semibold text-stone-900">
                      {o.restaurant_name}
                    </div>
                    <div className="text-xs text-stone-500">
                      ID: {o.order_id} · ₹{o.total} · {o.address}
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-orange-100 text-orange-700">
                    {o.status}
                  </span>
                </div>
                {o.status !== "CANCELLED" && (
                  <div className="grid grid-cols-5 gap-1 mb-3">
                    {STEPS.map((step, i) => (
                      <div key={step} className="text-center">
                        <div
                          className={`h-1.5 rounded-full mb-1 ${
                            i <= idx ? "bg-orange-600" : "bg-stone-200"
                          }`}
                        />
                        <div className="text-[10px] text-stone-500 truncate">
                          {step.replaceAll("_", " ")}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/orders/${o.order_id}`}
                    className="text-xs px-3.5 py-1.5 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold"
                  >
                    Track live →
                  </Link>
                  {(o.status === "PLACED" || o.status === "ACCEPTED") && (
                    <button
                      onClick={() => cancel(o.order_id)}
                      className="text-xs px-3 py-1.5 rounded-full border border-red-300 text-red-700 hover:bg-red-50"
                    >
                      Cancel order
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
