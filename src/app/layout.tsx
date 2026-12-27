import type { Metadata } from "next";
import Link from "next/link";
import NavbarAuth from "@/components/NavbarAuth";
import BrandLogo from "@/components/BrandLogo";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Order Food via AI & MCP",
  description:
    "Warm, appetizing AI food ordering powered by MCP with code-enforced diet, allergen, budget, and confirmation guardrails.",
  icons: {
    icon: "/twiggy-genie-icon.svg",
    apple: "/twiggy-genie-icon.svg",
  },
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
              className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burnt-orange rounded-md"
              aria-label="Twiggy Genie Home"
            >
              <span className="hidden sm:inline-flex">
                <BrandLogo variant="full" surface="light" className="h-11 w-auto" />
              </span>
              <span className="inline-flex sm:hidden">
                <BrandLogo variant="icon" surface="light" className="h-10 w-10" />
              </span>
            </Link>
            <nav className="flex items-center gap-0.5 lg:gap-1.5 text-sm font-semibold text-deep-espresso whitespace-nowrap overflow-x-auto max-w-[calc(100%-56px)] sm:max-w-none">
              <Link
                href="/discover"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Discover
              </Link>
              <Link
                href="/favourites"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Favourites
              </Link>
              <Link
                href="/cart"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Bag
              </Link>
              <Link
                href="/chat"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Genie Chat
              </Link>
              <Link
                href="/orders"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Orders
              </Link>
              <Link
                href="/profile"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Profile
              </Link>
              <Link
                href="/settings"
                className="px-2.5 lg:px-3 py-2 rounded-full hover:bg-burnt-orange-soft transition-colors whitespace-nowrap"
              >
                Settings
              </Link>
              <NavbarAuth />
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="bg-deep-espresso text-on-deep-espresso border-t border-outline-strong/20 mt-12">
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <Link href="/" aria-label="Twiggy Genie Home" className="inline-flex">
              <BrandLogo variant="full" surface="dark" className="h-11 w-auto" />
            </Link>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-warm-cream/85">
              <Link href="/discover" className="hover:text-golden-yellow transition-colors">
                Discover
              </Link>
              <Link href="/chat" className="hover:text-golden-yellow transition-colors">
                Genie Chat
              </Link>
              <Link href="/orders" className="hover:text-golden-yellow transition-colors">
                Your Orders
              </Link>
              <Link href="/settings" className="hover:text-golden-yellow transition-colors">
                Settings &amp; MCP
              </Link>
            </div>
            <p className="text-xs text-warm-cream/70">
              MCP-powered ordering · Guardrails in code
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
