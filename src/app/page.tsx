import Link from "next/link";

export default function HomePage() {
  return (
    <section className="max-w-5xl mx-auto px-4 py-16">
      <div className="bg-white border border-orange-200/70 rounded-2xl p-8 md:p-12 shadow-sm">
        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-orange-700 bg-orange-100 px-3 py-1 rounded-full mb-4">
          Remote MCP Server + Web Agent
        </span>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-stone-900 mb-4">
          Order food from any AI assistant — safely, over MCP.
        </h1>
        <p className="text-stone-600 text-lg max-w-2xl mb-8">
          Twiggy Genie exposes 120 restaurants and 3,000 dishes across 6 Indian
          cities via Streamable HTTP MCP with code-enforced allergen, diet,
          budget, high-value confirmation, and prompt-injection guardrails.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/chat"
            className="px-5 py-3 rounded-xl bg-orange-600 text-white font-semibold hover:bg-orange-700"
          >
            Open Genie Chat
          </Link>
          <Link
            href="/signup"
            className="px-5 py-3 rounded-xl border border-stone-300 bg-white text-stone-800 font-semibold hover:bg-stone-50"
          >
            Create Account
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mt-10 text-sm">
          <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-100">
            <div className="font-semibold text-stone-900 mb-1">
              8 Typed MCP Tools
            </div>
            <p className="text-stone-600">
              `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`,
              `preview_order`, `place_order`, `track_order`, `cancel_order`.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-100">
            <div className="font-semibold text-stone-900 mb-1">
              Fail-Closed Guardrails
            </div>
            <p className="text-stone-600">
              Allergen & diet rules enforced in the service layer. Descriptions
              are stripped before leaving the server.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-100">
            <div className="font-semibold text-stone-900 mb-1">
              Two-Step Confirmation
            </div>
            <p className="text-stone-600">
              Single-use 5-minute confirmation IDs bound to cart hash. Orders
              above ₹2,000 require stage-2 confirmation.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
