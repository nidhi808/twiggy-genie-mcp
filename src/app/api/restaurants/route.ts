import { requireSession } from "@/server/services/auth";
import { searchRestaurants } from "@/server/services/search";
import { toHttpResponse } from "@/server/lib/errors";
import type { Diet } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const url = new URL(req.url);
    const num = (k: string) => {
      const v = url.searchParams.get(k);
      if (v == null || v === "") return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const dietParam = url.searchParams.get("diet");
    const validDiets = new Set(["veg", "jain", "eggetarian", "nonveg"]);
    const res = await searchRestaurants({
      userId,
      query: url.searchParams.get("q") ?? undefined,
      cuisine: url.searchParams.get("cuisine") ?? undefined,
      vegOnly: url.searchParams.get("veg") === "true",
      maxPrice: num("maxPrice"),
      minRating: num("minRating"),
      maxEtaMinutes: num("maxEta"),
      spiceLevel: num("spice"),
      diet: dietParam && validDiets.has(dietParam) ? (dietParam as Diet) : undefined,
      limit: num("limit"),
    });
    return Response.json({ items: res.restaurants, note: res.note ?? null });
  } catch (err) {
    return toHttpResponse(err);
  }
}
