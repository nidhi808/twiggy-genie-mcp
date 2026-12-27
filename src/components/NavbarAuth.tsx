"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface MeState {
  email: string;
  name: string | null;
}

export default function NavbarAuth() {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<MeState | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setMe(null);
        } else {
          const data = await res.json();
          setMe({
            email: data?.user?.email ?? "",
            name: data?.profile?.name ?? null,
          });
        }
        setChecked(true);
      })
      .catch(() => {
        if (active) {
          setMe(null);
          setChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMe(null);
    router.push("/login");
    router.refresh();
  }

  if (!checked) {
    return (
      <span className="ml-1 px-5 py-2 rounded-full bg-burnt-orange/40 text-deep-espresso/60 text-sm font-semibold">
        …
      </span>
    );
  }

  if (!me) {
    return (
      <Link
        href="/login"
        className="ml-1 px-5 py-2 rounded-full bg-burnt-orange hover:bg-burnt-orange-hover text-deep-espresso font-semibold shadow-sm transition-colors"
      >
        Sign in
      </Link>
    );
  }

  const label = me.name?.trim() || me.email.split("@")[0] || "Account";

  return (
    <div className="ml-1 flex items-center gap-2">
      <Link
        href="/profile"
        className="px-3.5 py-1.5 rounded-full bg-basil-soft text-basil-green-deep border border-basil-green/30 text-xs font-semibold hover:bg-basil-soft/80 transition-colors max-w-[140px] truncate"
        title={me.email}
      >
        {label}
      </Link>
      <button
        type="button"
        onClick={signOut}
        className="px-3.5 py-1.5 rounded-full border border-outline-strong bg-soft-white text-deep-espresso hover:bg-burnt-orange-soft text-xs font-semibold transition-colors"
      >
        Sign out
      </button>
    </div>
  );
}
