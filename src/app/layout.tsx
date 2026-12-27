import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Order Food via AI & MCP",
  description:
    "Order safely from any AI assistant over MCP with code-enforced diet, allergen, budget, and confirmation guardrails.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <header className="border-b border-orange-200/60 bg-white/90 backdrop-blur-md sticky top-0 z-20 shadow-[0_1px_12px_rgba(234,88,12,0.06)]">
          <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight text-orange-600"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-red-500 text-white text-sm shadow-sm">
                TG
              </span>
              <span>
                Twiggy <span className="text-stone-900">Genie</span>
              </span>
            </Link>
            <nav className="flex items-center gap-1 sm:gap-2 text-sm font-medium text-stone-700">
              <Link
                href="/chat"
                className="px-3 py-1.5 rounded-lg hover:bg-orange-50 hover:text-orange-600 transition"
              >
                Genie Chat
              </Link>
              <Link
                href="/orders"
                className="px-3 py-1.5 rounded-lg hover:bg-orange-50 hover:text-orange-600 transition"
              >
                Orders
              </Link>
              <Link
                href="/profile"
                className="px-3 py-1.5 rounded-lg hover:bg-orange-50 hover:text-orange-600 transition"
              >
                Profile
              </Link>
              <Link
                href="/login"
                className="ml-1 px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 text-white font-semibold shadow-sm hover:from-orange-600 hover:to-orange-700 transition"
              >
                Sign in
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
