"use client";

import { useEffect, useRef, useState } from "react";
import BrandLogo from "@/components/BrandLogo";

interface ToolTraceItem {
  id: string;
  toolName: string;
  args?: unknown;
  output?: unknown;
  isError?: boolean;
}

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  tools?: ToolTraceItem[];
  error?: boolean;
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

interface SafetyReportItem {
  dish_id: string;
  name: string;
  diet_ok: boolean;
  allergens_checked: string[];
  allergens_found: string[];
}

interface SafetyReport {
  note: string;
  diet: string;
  all_diet_ok: boolean;
  allergens_checked: string[];
  items: SafetyReportItem[];
  total: number;
  budget: number;
  within_budget: boolean;
  eta_minutes: number | null;
  restaurant_open: boolean;
  high_value: boolean;
}

interface LiveOrder {
  orderId: string;
  status: string;
  etaMinutesLeft: number;
}

const SUGGESTIONS = [
  "Order something spicy under ₹300 within 30 min, no peanuts",
  "Get me a light Jain lunch",
  "Koi tasty veg biryani dikhao under ₹400",
  "My usual",
];

const ORDER_STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

const TOOL_LABELS: Record<string, { running: string; done: string }> = {
  search_restaurants: {
    running: "Searching restaurants…",
    done: "Searched restaurants",
  },
  get_menu: { running: "Checking menu…", done: "Checked menu" },
  add_to_cart: { running: "Updating cart…", done: "Updated cart" },
  view_cart: { running: "Checking cart…", done: "Checked cart" },
  preview_order: { running: "Preparing preview…", done: "Order preview ready" },
  place_order: { running: "Placing order…", done: "Placed order" },
  track_order: { running: "Checking order status…", done: "Checked order status" },
  cancel_order: { running: "Cancelling order…", done: "Cancelled order" },
};

function renderFormattedText(text: string): React.ReactNode {
  // Strip any stray lone asterisks and convert **bold** into <strong> cleanly
  const cleaned = text.replace(/\*{3,}/g, "**");
  const segments = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-stone-950">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{seg.replace(/\*/g, "")}</span>;
  });
}

function summarizeOutput(output: unknown): string {
  if (!output) return "";
  if (typeof output === "string") return output.slice(0, 220);
  if (typeof output === "object") {
    const o = output as Record<string, unknown>;
    const content = o.content as Array<{ text?: string }> | undefined;
    if (content?.[0]?.text) return content[0].text.slice(0, 220);
    if (typeof o.error === "string") return o.error.slice(0, 220);
    return JSON.stringify(output).slice(0, 220);
  }
  return String(output).slice(0, 220);
}

function ToolStepsDisclosure({ tools }: { tools: ToolTraceItem[] }) {
  const [open, setOpen] = useState(false);
  const runningTool = tools.find((t) => t.output === undefined);
  const errorCount = tools.filter((t) => t.isError).length;

  const summaryLabel = runningTool
    ? (TOOL_LABELS[runningTool.toolName]?.running ?? `Running ${runningTool.toolName}…`)
    : errorCount > 0
    ? `${tools.length} step${tools.length > 1 ? "s" : ""} · ${errorCount} issue${errorCount > 1 ? "s" : ""}`
    : `${tools.length} step${tools.length > 1 ? "s" : ""} completed`;

  return (
    <div className="max-w-[90%]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border transition ${
          runningTool
            ? "bg-orange-50 border-orange-200 text-orange-700 animate-pulse"
            : errorCount > 0
            ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
            : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
        }`}
      >
        <span>{summaryLabel}</span>
        <span className="text-[10px] opacity-70">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div className="mt-1.5 space-y-1.5">
          {tools.map((t) => (
            <div
              key={t.id}
              className={`text-[11px] rounded-lg border px-2.5 py-1.5 font-mono ${
                t.isError
                  ? "bg-red-50 border-red-200 text-red-800"
                  : "bg-stone-50 border-stone-200 text-stone-700"
              }`}
            >
              <div className="font-semibold">
                {t.toolName}
                {t.isError ? " (error)" : ""}
              </div>
              {t.args !== undefined && (
                <div className="truncate opacity-75">
                  args: {JSON.stringify(t.args)}
                </div>
              )}
              {t.output === undefined && (
                <div className="animate-pulse opacity-70">running…</div>
              )}
              {t.output !== undefined && (
                <div className="truncate opacity-90">
                  result: {summarizeOutput(t.output)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const CONV_STORAGE_KEY = "twiggy_chat_conversation_id";

function getOrCreateConversationId(): string {
  if (typeof window === "undefined") {
    return "00000000-0000-4000-8000-000000000001";
  }
  const saved = window.localStorage.getItem(CONV_STORAGE_KEY);
  if (saved && /^[0-9a-f-]{36}$/i.test(saved)) {
    return saved;
  }
  const fresh =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : "00000000-0000-4000-8000-000000000001";
  window.localStorage.setItem(CONV_STORAGE_KEY, fresh);
  return fresh;
}

export default function ChatPage() {
  const [conversationId, setConversationId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [cart, setCart] = useState<CartDTO | null>(null);
  const [hasPreview, setHasPreview] = useState(false);
  const [safetyReport, setSafetyReport] = useState<SafetyReport | null>(null);
  const [liveOrder, setLiveOrder] = useState<LiveOrder | null>(null);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function refreshCart() {
    const res = await fetch("/api/cart");
    if (res.ok) {
      const data = await res.json();
      setCart(data.cart ?? null);
    }
  }

  async function clearCart() {
      const res = await fetch("/api/cart", { method: "DELETE" });
    if (res.ok) {
      setHasPreview(false);
      setSafetyReport(null);
      await refreshCart();
    }
  }

  async function removeItem(dishId: string) {
    const res = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dishId, quantity: 0, mode: "set" }),
    });
    if (res.ok) {
      setHasPreview(false);
      await refreshCart();
    }
  }

  useEffect(() => {
    const id = getOrCreateConversationId();
    setConversationId(id);
    refreshCart();
    fetch(`/api/chat?conversationId=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.messages) && data.messages.length > 0) {
          setMessages(data.messages);
          const lastAssistant = [...data.messages]
            .reverse()
            .find((m: ChatMsg) => m.role === "assistant");
          const lastPreviewTool = [...(lastAssistant?.tools ?? [])]
            .reverse()
            .find(
              (t: ToolTraceItem) =>
                (t.toolName === "preview_order" || t.toolName === "place_order") &&
                !t.isError
            );
          if (lastPreviewTool?.toolName === "preview_order") {
            setHasPreview(true);
            const sr = (
              lastPreviewTool.output as {
                structuredContent?: { safety_report?: SafetyReport };
              }
            )?.structuredContent?.safety_report;
            if (sr) setSafetyReport(sr);
          }
        }
      })
      .catch(() => undefined);
  }, []);

  function startNewChat() {
    const fresh =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}`;
    window.localStorage.setItem(CONV_STORAGE_KEY, fresh);
    setConversationId(fresh);
    setMessages([]);
    setHasPreview(false);
    setSafetyReport(null);
    setLiveOrder(null);
    setError(null);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveOrder]);

  useEffect(() => {
    if (!liveOrder?.orderId) return;
    if (liveOrder.status === "DELIVERED" || liveOrder.status === "CANCELLED") {
      return;
    }
    const es = new EventSource(`/api/orders/${liveOrder.orderId}/stream`);
    es.addEventListener("status", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          status: string;
          etaMinutesLeft: number;
        };
        setLiveOrder({
          orderId: liveOrder.orderId,
          status: data.status,
          etaMinutesLeft: data.etaMinutesLeft,
        });
        if (data.status === "DELIVERED" || data.status === "CANCELLED") {
          es.close();
        }
      } catch {
        // ignore malformed chunk
      }
    });
    es.onerror = () => {
      es.close();
    };
    return () => es.close();
  }, [liveOrder?.orderId, liveOrder?.status]);

  function speakText(text: string) {
    if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-IN";
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech errors
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    setError(null);
    setInput("");
    setMessages((prev) => [
      ...prev,
      { role: "user", text: trimmed },
      { role: "assistant", text: "", tools: [] },
    ]);
    setStreaming(true);

    let finalText = "";
    let sawPreviewThisTurn = false;
    let placedOrderId: string | null = null;
    const toolsMap = new Map<string, ToolTraceItem>();

    const activeConvId = conversationId || getOrCreateConversationId();
    if (!conversationId) setConversationId(activeConvId);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: activeConvId, message: trimmed }),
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
      let buffer = "";

      const applyUpdate = (isErr = false) => {
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = {
            role: "assistant",
            text: finalText,
            tools: [...toolsMap.values()],
            error: isErr,
          };
          return copy;
        });
      };

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr || payloadStr === "[DONE]") continue;

            try {
              const ev = JSON.parse(payloadStr) as Record<string, unknown>;
              const type = String(ev.type ?? "");
              if (type === "text-delta" && typeof ev.delta === "string") {
                finalText += ev.delta;
                applyUpdate();
              } else if (type === "tool-input-available" || type === "tool-call") {
                const id = String(ev.toolCallId ?? ev.id ?? Math.random());
                const toolName = String(ev.toolName ?? "tool");
                toolsMap.set(id, {
                  id,
                  toolName,
                  args: ev.input ?? ev.args,
                });
                applyUpdate();
              } else if (type === "tool-output-available") {
                const id = String(ev.toolCallId ?? ev.id ?? "");
                const existing = toolsMap.get(id);
                const output = ev.output ?? ev.result;
                const isError =
                  typeof output === "object" &&
                  output !== null &&
                  Boolean((output as { isError?: unknown }).isError);
                const toolName = existing?.toolName ?? String(ev.toolName ?? "tool");
                toolsMap.set(id, {
                  id,
                  toolName,
                  args: existing?.args,
                  output,
                  isError,
                });
                if (["add_to_cart", "view_cart", "place_order"].includes(toolName)) {
                  void refreshCart();
                }
                if (toolName === "preview_order" && !isError) {
                  sawPreviewThisTurn = true;
                  const sr = (
                    output as { structuredContent?: { safety_report?: SafetyReport } }
                  )?.structuredContent?.safety_report;
                  if (sr) setSafetyReport(sr);
                }
                if (toolName === "place_order" && !isError) {
                  setSafetyReport(null);
                  const structured = (
                    output as { structuredContent?: { order_id?: string } }
                  )?.structuredContent;
                  if (structured?.order_id) {
                    placedOrderId = structured.order_id;
                  }
                }
                if (toolName === "place_order" && isError) {
                  const txt = summarizeOutput(output);
                  if (txt.includes("HIGH_VALUE_CONFIRMATION_REQUIRED")) {
                    sawPreviewThisTurn = true;
                  }
                }
                applyUpdate();
              } else if (type === "error") {
                const msg = String(ev.errorText ?? "Model call failed.");
                setError(msg);
                applyUpdate(true);
              }
            } catch {
              // ignore non-JSON SSE line
            }
          }
        }
      }

      setHasPreview(sawPreviewThisTurn);
      if (placedOrderId) {
        setLiveOrder({
          orderId: placedOrderId,
          status: "PLACED",
          etaMinutesLeft: cart?.eta_minutes ?? 30,
        });
      }
      if (finalText) {
        speakText(finalText);
      }
      await refreshCart();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Model call failed.";
      setError(msg);
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: "assistant",
          text: msg,
          tools: [...toolsMap.values()],
          error: true,
        };
        return copy;
      });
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
      <div className="flex flex-col bg-warm-cream border border-outline rounded-[24px] overflow-hidden shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)]">
        <div className="px-5 py-3.5 bg-apricot-peach/60 border-b border-outline flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="icon" surface="light" className="h-10 w-10" />
            <div className="min-w-0">
              <h1 className="font-headline font-semibold text-deep-espresso">Genie AI Chat</h1>
              <p className="text-xs text-on-surface-muted truncate">
                English &amp; Hinglish · Waits for your explicit “yes” before ordering
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {cart?.applied_constraints && (
              <>
                <span className="px-2.5 py-0.5 rounded-full bg-basil-soft text-basil-green-deep border border-basil-green/30 font-semibold">
                  {cart.applied_constraints.diet}
                </span>
                {cart.applied_constraints.allergens.map((a) => (
                  <span
                    key={a}
                    className="px-2.5 py-0.5 rounded-full bg-apricot-tint text-deep-espresso border border-apricot-peach font-semibold"
                  >
                    no {a}
                  </span>
                ))}
              </>
            )}
            <button
              type="button"
              onClick={startNewChat}
              className="px-3 py-1 rounded-full border border-outline-strong bg-soft-white text-deep-espresso hover:bg-burnt-orange-soft font-semibold transition-colors"
            >
              New chat
            </button>
          </div>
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
              className={`flex flex-col gap-1.5 ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              {m.tools && m.tools.length > 0 && (
                <ToolStepsDisclosure tools={m.tools} />
              )}
              {(m.text || (m.role === "assistant" && streaming && i === messages.length - 1)) && (
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-deep-espresso text-soft-white"
                      : m.error
                      ? "bg-red-50 border border-red-200 text-red-800"
                      : "bg-soft-white border border-outline text-deep-espresso"
                  }`}
                >
                  {m.text ? (
                    m.role === "assistant" ? renderFormattedText(m.text) : m.text
                  ) : (
                    <span className="inline-flex items-center gap-1 text-stone-500">
                      <span className="h-1.5 w-1.5 rounded-full bg-stone-400 animate-bounce" />
                      <span className="h-1.5 w-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:120ms]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:240ms]" />
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}

          {safetyReport && hasPreview && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between font-semibold text-emerald-900">
                <span>Safety Receipt</span>
                <span className="font-normal text-[11px] text-emerald-800">
                  {safetyReport.note}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-900">
                  Diet ({safetyReport.diet}): {safetyReport.all_diet_ok ? "OK" : "Blocked"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-900">
                  Budget: ₹{safetyReport.total}/₹{safetyReport.budget}{" "}
                  {safetyReport.within_budget ? "OK" : "Over"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-900">
                  Restaurant: {safetyReport.restaurant_open ? "Open" : "Closed"}
                </span>
                {safetyReport.eta_minutes != null && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-900">
                    ETA: ~{safetyReport.eta_minutes} min
                  </span>
                )}
                {safetyReport.high_value && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900">
                    High value (&gt;₹2,000): 2nd yes required
                  </span>
                )}
              </div>
              <ul className="space-y-1 text-[11px] text-emerald-950">
                {safetyReport.items.map((item) => (
                  <li key={item.dish_id}>
                    • {item.name}: diet {item.diet_ok ? "OK" : "FAIL"} · allergens
                    checked [{item.allergens_checked.join(", ") || "none"}] · found
                    per menu data [{item.allergens_found.join(", ") || "none"}]
                  </li>
                ))}
              </ul>
            </div>
          )}

          {liveOrder && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs">
              <div className="flex justify-between font-semibold text-orange-900 mb-2">
                <span>Live Order Tracking ({liveOrder.orderId.slice(0, 8)}…)</span>
                <span>
                  {liveOrder.status}
                  {liveOrder.etaMinutesLeft > 0
                    ? ` · ~${liveOrder.etaMinutesLeft} min`
                    : ""}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {ORDER_STEPS.map((step, idx) => {
                  const activeIdx = ORDER_STEPS.indexOf(liveOrder.status);
                  return (
                    <div key={step} className="text-center">
                      <div
                        className={`h-1.5 rounded-full mb-1 ${
                          idx <= activeIdx ? "bg-orange-600" : "bg-orange-200"
                        }`}
                      />
                      <div className="text-[10px] text-orange-900 truncate">
                        {step.replaceAll("_", " ")}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
            className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium hover:bg-stone-50"
          >
            Mic
          </button>
          <button
            type="button"
            onClick={() => setSpeakReplies((v) => !v)}
            aria-label="Toggle spoken replies"
            className={`px-3 py-2 rounded-xl border text-xs font-medium ${
              speakReplies
                ? "bg-orange-100 border-orange-300 text-orange-800"
                : "border-stone-300 hover:bg-stone-50"
            }`}
          >
            {speakReplies ? "Voice On" : "Speak"}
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
            className="px-5 py-2 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso text-sm font-semibold disabled:opacity-50 transition-colors"
          >
            Send
          </button>
        </form>
      </div>

      {/* Live Cart Panel */}
      <aside className="bg-warm-cream border border-outline rounded-[24px] p-5 flex flex-col shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-headline font-semibold text-deep-espresso">Your Food Bag</h2>
          <div className="flex items-center gap-2">
            {cart?.eta_minutes != null && (
              <span className="text-xs font-medium text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
                ~{cart.eta_minutes} min
              </span>
            )}
            {cart && cart.items.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-[11px] font-medium text-red-600 hover:text-red-700 underline"
              >
                Clear
              </button>
            )}
          </div>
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
                  className="py-2 flex items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="font-medium text-stone-900">{item.name}</div>
                    <div className="text-xs text-stone-500">
                      {item.quantity} × ₹{item.unit_price}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">₹{item.line_total}</span>
                    <button
                      type="button"
                      onClick={() => removeItem(item.dish_id)}
                      aria-label={`Remove ${item.name}`}
                      className="text-stone-400 hover:text-red-600 text-xs px-1"
                    >
                      ×
                    </button>
                  </div>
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
              {hasPreview ? (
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
              ) : (
                <div className="pt-2 text-xs text-stone-500 text-center">
                  Ask Genie to preview the order to enable “Place order”.
                </div>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
