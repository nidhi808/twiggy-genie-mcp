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
        <header className="border-b border-orange-200/70 bg-white/90 backdrop-blur sticky top-0 z-20">
          <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-2 font-bold text-lg text-orange-600"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white text-sm">
                TG
              </span>
              Twiggy Genie
            </Link>
            <nav className="flex items-center gap-4 text-sm font-medium text-stone-700">
              <Link href="/chat" className="hover:text-orange-600">
                Genie Chat
              </Link>
              <Link href="/orders" className="hover:text-orange-600">
                Orders
              </Link>
              <Link href="/profile" className="hover:text-orange-600">
                Profile
              </Link>
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-lg bg-orange-600 text-white hover:bg-orange-700"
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
