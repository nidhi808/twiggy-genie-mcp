import type { Metadata } from "next";
import Link from "next/link";
import NavbarAuth from "@/components/NavbarAuth";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Order Food via AI & MCP",
  description:
    "Warm, appetizing AI food ordering powered by MCP with code-enforced diet, allergen, budget, and confirmation guardrails.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen flex flex-col bg-soft-white text-deep-espresso">
        <header className="sticky top-0 z-20 bg-warm-cream border-b border-outline">
          <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-headline font-bold text-xl tracking-tight text-deep-espresso"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-burnt-orange text-deep-espresso font-bold text-sm shadow-sm">
                TG
              </span>
              <span>
                Twiggy <span className="text-burnt-orange">Genie</span>
              </span>
            </Link>
            <nav className="flex items-center gap-1 sm:gap-2 text-sm font-semibold text-deep-espresso">
              <Link
                href="/discover"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Discover
              </Link>
              <Link
                href="/favourites"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Favourites
              </Link>
              <Link
                href="/cart"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Bag
              </Link>
              <Link
                href="/chat"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Genie Chat
              </Link>
              <Link
                href="/orders"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Your Orders
              </Link>
              <Link
                href="/profile"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Profile
              </Link>
              <Link
                href="/settings"
                className="px-3.5 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors"
              >
                Settings
              </Link>
              <NavbarAuth />
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
