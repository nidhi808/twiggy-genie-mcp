import Link from "next/link";

const CUISINES = [
  { name: "South Indian", desc: "Dosa, Idli & Filter Coffee", color: "from-amber-100 to-orange-100" },
  { name: "Biryani", desc: "Fragrant Dum & Spice", color: "from-orange-100 to-red-100" },
  { name: "Street Food", desc: "Chaat, Vada & Tadka", color: "from-yellow-100 to-amber-100" },
  { name: "North Indian", desc: "Curries & Tandoor", color: "from-rose-100 to-orange-100" },
  { name: "Chinese", desc: "Wok Noodles & Manchurian", color: "from-red-100 to-orange-100" },
  { name: "Healthy & Jain", desc: "Light, Fresh & Clean", color: "from-emerald-100 to-lime-100" },
];

const FEATURED_PICKS = [
  {
    restaurant: "Chaat Hub 1",
    dish: "Mysore Masala Dosa",
    price: "₹343",
    eta: "22 min",
    rating: "4.7",
    tag: "Veg · Spicy",
    dot: "bg-emerald-600",
  },
  {
    restaurant: "Dosa Express 2",
    dish: "Rava Upma (Special)",
    price: "₹272",
    eta: "26 min",
    rating: "4.5",
    tag: "Jain-friendly",
    dot: "bg-amber-500",
  },
  {
    restaurant: "Royal Corner 4",
    dish: "Hyderabadi Dum Biryani",
    price: "₹286",
    eta: "29 min",
    rating: "4.6",
    tag: "Popular",
    dot: "bg-orange-600",
  },
];

export default function HomePage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-12 space-y-10">
      {/* Foodie Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 via-orange-600 to-red-600 text-white p-8 md:p-12 shadow-[0_20px_50px_rgba(234,88,12,0.22)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-red-900/25 blur-3xl" />

        <div className="relative grid lg:grid-cols-[1.25fr_0.9fr] gap-8 items-center">
          <div>
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider bg-white/15 backdrop-blur px-3.5 py-1.5 rounded-full mb-5 border border-white/20">
              120 Restaurants · 3,000 Dishes · 6 Cities
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight mb-4">
              Crave it. Say it.
              <br />
              Order safely over MCP.
            </h1>
            <p className="text-orange-50 text-base md:text-lg max-w-xl mb-7 leading-relaxed">
              Just tell Genie <em>&ldquo;spicy veg under ₹300 in 30 min, no peanuts&rdquo;</em>{" "}
              — every allergen, diet, budget, and confirmation rule is enforced in
              code, with a live <strong>Safety Receipt</strong> before you pay.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/chat"
                className="px-6 py-3.5 rounded-2xl bg-white text-orange-600 font-bold shadow-md hover:bg-orange-50 transition"
              >
                Order with Genie →
              </Link>
              <Link
                href="/signup"
                className="px-6 py-3.5 rounded-2xl bg-white/15 border border-white/30 text-white font-semibold hover:bg-white/25 transition"
              >
                Create Taste Profile
              </Link>
            </div>
          </div>

          {/* Preview Menu Cards */}
          <div className="space-y-3">
            {FEATURED_PICKS.map((item) => (
              <div
                key={item.dish}
                className="rounded-2xl bg-white/95 text-stone-900 p-4 shadow-lg flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 mb-0.5">
                    <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                    <span>{item.restaurant}</span>
                    <span>·</span>
                    <span className="text-emerald-700">★ {item.rating}</span>
                  </div>
                  <div className="font-bold text-sm">{item.dish}</div>
                  <div className="text-[11px] text-orange-600 font-medium mt-0.5">
                    {item.tag} · {item.eta}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-extrabold text-base text-stone-900">
                    {item.price}
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                    Sample menu
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cuisine Chips */}
      <section>
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="text-xl font-extrabold text-stone-900">
            Popular cuisines across 6 cities
          </h2>
          <Link
            href="/chat"
            className="text-sm font-semibold text-orange-600 hover:underline"
          >
            Ask Genie →
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {CUISINES.map((c) => (
            <Link
              key={c.name}
              href="/chat"
              className={`rounded-2xl p-4 bg-gradient-to-br ${c.color} border border-orange-200/50 hover:shadow-md hover:-translate-y-0.5 transition`}
            >
              <div className="font-bold text-sm text-stone-900">{c.name}</div>
              <div className="text-[11px] text-stone-600 mt-1">{c.desc}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust & MCP Strip */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-orange-100 p-5 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-1.5">
            Safety Receipt
          </div>
          <h3 className="font-bold text-stone-900 mb-1">
            Proof before you place
          </h3>
          <p className="text-sm text-stone-600">
            Every preview verifies diet, allergens (from menu data), budget,
            ETA, and restaurant status in code.
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-orange-100 p-5 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-1.5">
            8 Typed MCP Tools
          </div>
          <h3 className="font-bold text-stone-900 mb-1">
            Works from any AI app
          </h3>
          <p className="text-sm text-stone-600">
            Connect Claude Desktop, Cursor, or MCP Inspector directly to{" "}
            <code className="text-xs bg-orange-50 px-1 py-0.5 rounded">/mcp</code>{" "}
            with a per-user bearer token.
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-orange-100 p-5 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-1.5">
            Zero Accidental Orders
          </div>
          <h3 className="font-bold text-stone-900 mb-1">
            Two-step confirmation
          </h3>
          <p className="text-sm text-stone-600">
            Single-use 5-minute confirmation IDs bound to your cart hash. Orders
            above ₹2,000 require a second yes.
          </p>
        </div>
      </section>
    </div>
  );
}
