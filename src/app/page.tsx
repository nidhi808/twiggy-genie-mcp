import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

const CUISINES = [
  { name: "South Indian", desc: "Dosa, Idli & Sambar", bg: "bg-warm-cream" },
  { name: "Biryani", desc: "Fragrant Dum & Spice", bg: "bg-apricot-tint" },
  { name: "Street Food", desc: "Chaat, Vada & Tadka", bg: "bg-golden-soft" },
  { name: "North Indian", desc: "Curries & Tandoor", bg: "bg-burnt-orange-soft" },
  { name: "Chinese", desc: "Wok Noodles & Bowls", bg: "bg-apricot-tint" },
  { name: "Pure Veg & Jain", desc: "Light, Fresh & Safe", bg: "bg-basil-soft" },
];

const FEATURED_PICKS = [
  {
    restaurant: "Chaat Hub 1",
    dish: "Mysore Masala Dosa",
    price: "₹343",
    eta: "22 min",
    rating: "4.7",
    tag: "Pure Veg",
  },
  {
    restaurant: "Dosa Express 2",
    dish: "Rava Upma (Special)",
    price: "₹272",
    eta: "26 min",
    rating: "4.5",
    tag: "Jain",
  },
  {
    restaurant: "Royal Corner 4",
    dish: "Hyderabadi Dum Biryani",
    price: "₹286",
    eta: "29 min",
    rating: "4.6",
    tag: "Popular",
  },
];

export default function HomePage() {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-12">
      {/* Stitch Hero: Apricot Peach canvas + Deep Espresso display typography */}
      <section className="rounded-[28px] bg-apricot-peach border border-outline p-8 md:p-12 shadow-[0_16px_40px_-12px_rgba(56,35,23,0.16)]">
        <div className="grid lg:grid-cols-[1.2fr_0.95fr] gap-10 items-center">
          <div className="space-y-5">
            <BrandLogo variant="full" surface="light" className="h-14 md:h-16 w-auto" />
            <span className="inline-flex items-center gap-2 bg-warm-cream text-deep-espresso border border-outline text-xs font-semibold px-3.5 py-1.5 rounded-full">
              120 kitchens · 3,000 dishes · 6 Indian cities
            </span>
            <h1 className="font-headline text-4xl md:text-[48px] font-bold leading-[1.15] tracking-[-0.75px] text-deep-espresso text-balance">
              Your cravings.
              <br />
              One Genie.
            </h1>
            <p className="text-base md:text-lg text-deep-espresso/85 max-w-xl leading-relaxed text-pretty">
              Say <em>&ldquo;spicy veg under ₹300 within 30 min, no peanuts&rdquo;</em>{" "}
              and let Genie handle the rest. Every allergen, diet, budget, and
              confirmation rule is enforced in code — with a live Safety Receipt
              before you place any order.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/chat"
                className="inline-flex items-center justify-center bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold text-sm px-7 py-3.5 rounded-full shadow-sm transition-colors"
              >
                Start Ordering
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center justify-center bg-deep-espresso hover:bg-deep-espresso/90 text-soft-white font-semibold text-sm px-6 py-3.5 rounded-full transition-colors"
              >
                Set Taste Profile
              </Link>
            </div>
          </div>

          {/* Elevated Warm Cream Dish Cards */}
          <div className="space-y-3">
            {FEATURED_PICKS.map((item) => (
              <article
                key={item.dish}
                className="rounded-[20px] bg-warm-cream border border-outline p-4 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.12)] flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-headline text-base font-semibold text-deep-espresso">
                      {item.dish}
                    </h3>
                    <span className="inline-flex items-center bg-golden-soft text-deep-espresso px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums">
                      ★ {item.rating}
                    </span>
                  </div>
                  <p className="text-sm text-on-surface-muted">
                    {item.restaurant} · {item.eta}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="font-semibold text-base text-deep-espresso tabular-nums">
                    {item.price}
                  </div>
                  <span className="inline-block bg-basil-soft text-basil-green-deep text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                    {item.tag}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Cuisines */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-headline text-2xl font-semibold text-deep-espresso">
            What are you craving tonight?
          </h2>
          <Link
            href="/chat"
            className="text-sm font-semibold text-burnt-orange hover:text-burnt-orange-hover"
          >
            Ask Genie →
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {CUISINES.map((c) => (
            <Link
              key={c.name}
              href="/chat"
              className={`rounded-[20px] ${c.bg} border border-outline p-4 shadow-[0_6px_18px_-8px_rgba(56,35,23,0.10)] hover:-translate-y-0.5 transition-transform`}
            >
              <div className="font-headline font-semibold text-sm text-deep-espresso">
                {c.name}
              </div>
              <div className="text-xs text-on-surface-muted mt-1">{c.desc}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust & MCP Strip */}
      <section className="grid md:grid-cols-3 gap-6">
        <article className="rounded-[20px] bg-warm-cream border border-outline p-6 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)] space-y-2">
          <span className="inline-block bg-basil-soft text-basil-green-deep text-xs font-semibold px-3 py-1 rounded-full">
            Safety Receipt
          </span>
          <h3 className="font-headline text-lg font-semibold text-deep-espresso">
            Proof before you place
          </h3>
          <p className="text-sm text-on-surface-muted leading-relaxed">
            Every preview verifies diet, allergens (based on menu data), budget,
            ETA, and kitchen status in code.
          </p>
        </article>
        <article className="rounded-[20px] bg-warm-cream border border-outline p-6 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)] space-y-2">
          <span className="inline-block bg-golden-soft text-deep-espresso text-xs font-semibold px-3 py-1 rounded-full">
            8 Typed MCP Tools
          </span>
          <h3 className="font-headline text-lg font-semibold text-deep-espresso">
            Order from any assistant
          </h3>
          <p className="text-sm text-on-surface-muted leading-relaxed">
            Connect Claude Desktop, Cursor, or MCP Inspector directly to{" "}
            <code className="font-mono text-xs bg-soft-white border border-outline px-1.5 py-0.5 rounded">
              /mcp
            </code>{" "}
            with a personal bearer token.
          </p>
        </article>
        <article className="rounded-[20px] bg-warm-cream border border-outline p-6 shadow-[0_12px_32px_-8px_rgba(56,35,23,0.10)] space-y-2">
          <span className="inline-block bg-apricot-tint text-deep-espresso text-xs font-semibold px-3 py-1 rounded-full">
            Zero Accidental Orders
          </span>
          <h3 className="font-headline text-lg font-semibold text-deep-espresso">
            Two-step confirmation
          </h3>
          <p className="text-sm text-on-surface-muted leading-relaxed">
            Single-use 5-minute confirmation IDs bound to your cart hash. Orders
            above ₹2,000 require a second confirmation.
          </p>
        </article>
      </section>
    </div>
  );
}
