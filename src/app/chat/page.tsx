"use client";

import { useEffect, useRef, useState } from "react";

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
}

interface CartDTO {
  restaurant: { id: string; name: string; is_open: boolean } | null;
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
  total: number;
  budget: number;
  eta_minutes: number | null;
  applied_constraints: { diet: string; allergens: string[] };
}

const SUGGESTIONS = [
  "Order something spicy under ₹300 within 30 min, no peanuts",
  "Get me a light Jain lunch",
  "Koi tasty veg biryani dikhao under ₹400",
  "My usual",
];

export default function ChatPage() {
  const [conversationId] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : "00000000-0000-4000-8000-000000000001"
  );
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [cart, setCart] = useState<CartDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function refreshCart() {
    const res = await fetch("/api/cart");
    if (res.ok) {
      const data = await res.json();
      setCart(data.cart ?? null);
    }
  }

  useEffect(() => {
    refreshCart();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    setError(null);
    setInput("");
    setMessages((prev) => [
      ...prev,
      { role: "user", text: trimmed },
      { role: "assistant", text: "" },
    ]);
    setStreaming(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId, message: trimmed }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(
          res.status === 401
            ? "Please sign in first to chat with Genie."
            : (data?.error?.message ?? `Request failed (${res.status})`)
        );
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          setMessages((prev) => {
            const copy = [...prev];
            copy[copy.length - 1] = { role: "assistant", text: acc };
            return copy;
          });
        }
      }
      await refreshCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  }

  function startVoice() {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        start: () => void;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        start: () => void;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      };
    };
    const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Rec) {
      setError("Voice input is not supported in this browser.");
      return;
    }
    const rec = new Rec();
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) setInput(transcript);
    };
    rec.start();
  }

  const budgetPct = cart
    ? Math.min(100, Math.round((cart.total / Math.max(1, cart.budget)) * 100))
    : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 grid md:grid-cols-[1fr_340px] gap-4 h-[calc(100vh-3.5rem)]">
      {/* Chat panel */}
      <div className="flex flex-col bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-stone-100 flex items-center justify-between">
          <div>
            <h1 className="font-bold text-stone-900">Genie Assistant</h1>
            <p className="text-xs text-stone-500">
              English & Hinglish · Waits for your explicit “yes” before ordering
            </p>
          </div>
          {cart?.applied_constraints && (
            <div className="flex gap-1.5 text-xs">
              <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 font-medium">
                {cart.applied_constraints.diet}
              </span>
              {cart.applied_constraints.allergens.map((a) => (
                <span
                  key={a}
                  className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium"
                >
                  no {a}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center gap-3">
              <div className="text-stone-700 font-medium">
                What would you like to eat today?
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-md">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="text-xs px-3 py-1.5 rounded-full border border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-orange-600 text-white"
                    : "bg-stone-100 text-stone-900"
                }`}
              >
                {m.text || (streaming ? "Thinking..." : "")}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-3 border-t border-stone-100 flex gap-2"
        >
          <button
            type="button"
            onClick={startVoice}
            aria-label="Voice input"
            className="px-3 py-2 rounded-xl border border-stone-300 text-sm hover:bg-stone-50"
          >
            Mic
          </button>
          <input
            aria-label="Message Genie"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie to find or order food..."
            className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>

      {/* Live Cart Panel */}
      <aside className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col shadow-sm overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-stone-900">Live Cart</h2>
          {cart?.eta_minutes != null && (
            <span className="text-xs font-medium text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
              ~{cart.eta_minutes} min
            </span>
          )}
        </div>

        {!cart || cart.items.length === 0 ? (
          <div className="text-sm text-stone-500 py-8 text-center">
            Your cart is empty.
          </div>
        ) : (
          <div className="space-y-3 flex-1">
            {cart.restaurant && (
              <div className="text-xs font-semibold text-stone-600 uppercase tracking-wide">
                {cart.restaurant.name}
              </div>
            )}
            <ul className="divide-y divide-stone-100">
              {cart.items.map((item) => (
                <li
                  key={item.dish_id}
                  className="py-2 flex justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="font-medium text-stone-900">{item.name}</div>
                    <div className="text-xs text-stone-500">
                      {item.quantity} × ₹{item.unit_price}
                    </div>
                  </div>
                  <div className="font-semibold">₹{item.line_total}</div>
                </li>
              ))}
            </ul>
            <div className="pt-3 border-t border-stone-200 space-y-2 text-sm">
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>₹{cart.total}</span>
              </div>
              <div>
                <div className="flex justify-between text-xs text-stone-500 mb-1">
                  <span>Budget used</span>
                  <span>
                    ₹{cart.total} / ₹{cart.budget}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className={`h-full ${
                      budgetPct >= 90 ? "bg-red-500" : "bg-orange-600"
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  onClick={() => sendMessage("yes")}
                  className="py-2 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700"
                >
                  Place order
                </button>
                <button
                  onClick={() => sendMessage("change my cart")}
                  className="py-2 rounded-lg border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-50"
                >
                  Change
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
