import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { carts, dishes, restaurants, type Diet } from "@/server/db/schema";
import { isRestaurantCurrentlyOpen, now } from "@/server/lib/time";
import { paiseToRupees, rupeesToPaise } from "@/server/lib/money";
import { etaMinutes } from "@/server/services/geo";
import { getProfileRow } from "@/server/services/profile";
import {
  checkDish,
  computeEffectiveConstraints,
  sanitizeName,
} from "@/server/services/guardrails";

export interface SearchInput {
  userId: string;
  query?: string;
  cuisine?: string;
  vegOnly?: boolean;
  maxPrice?: number; // rupees per dish
  minRating?: number;
  maxEtaMinutes?: number;
  spiceLevel?: number;
  diet?: Diet;
  excludeAllergens?: string[];
  limit?: number;
}

export interface DishSummary {
  id: string;
  name: string;
  price: number;
  is_veg: boolean;
  is_jain: boolean;
  veg_type: "veg" | "egg" | "nonveg";
  spice_level: number | null;
  allergens: string[];
  prep_minutes: number;
}

export interface RestaurantSearchResult {
  id: string;
  name: string;
  cuisines: string[];
  rating: number | null;
  eta_minutes: number;
  matching_dishes: DishSummary[];
}

export interface ClosestSafeOption {
  restaurant_id: string;
  restaurant_name: string;
  dish_id: string;
  dish_name: string;
  price: number;
  eta_minutes: number;
  miss_by_price?: number;
  miss_by_eta_minutes?: number;
}

export async function searchRestaurants(input: SearchInput): Promise<{
  restaurants: RestaurantSearchResult[];
  note?: string;
  closest_safe_option?: ClosestSafeOption;
  applied_constraints: { diet: Diet; allergens: string[] };
}> {
  const profile = await getProfileRow(input.userId);
  const [cart] = await db
    .select({
      extraDiet: carts.extraDiet,
      extraAllergens: carts.extraAllergens,
      budgetPaise: carts.budgetPaise,
      constraintsExpiresAt: carts.constraintsExpiresAt,
    })
    .from(carts)
    .where(eq(carts.userId, input.userId))
    .limit(1);

  const cartConstraintsValid =
    cart?.constraintsExpiresAt != null &&
    cart.constraintsExpiresAt.getTime() > Date.now();

  const constraints = computeEffectiveConstraints({
    profileDiet: profile.diet,
    profileAllergens: profile.allergens,
    profileBudgetPaise: profile.defaultBudgetPaise,
    cartDiet: cart?.extraDiet,
    cartAllergens: cart?.extraAllergens,
    cartBudgetPaise: cart?.budgetPaise,
    cartConstraintsValid,
    requestDiet: input.vegOnly ? "veg" : input.diet,
    requestAllergens: input.excludeAllergens,
  });

  const currentTime = now();
  const limit = Math.min(Math.max(input.limit ?? 6, 1), 10);
  const maxPricePaise =
    input.maxPrice != null ? rupeesToPaise(input.maxPrice) : null;
  const FILLER = new Set([
    "light",
    "heavy",
    "lunch",
    "dinner",
    "breakfast",
    "meal",
    "food",
    "something",
    "nice",
    "tasty",
    "spicy",
    "veg",
    "vegetarian",
    "jain",
  ]);
  const queryLower = (input.query ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w))
    .join(" ");
  const cuisineLower = input.cuisine?.trim().toLowerCase() ?? "";

  // Fetch all restaurants in user's city (20 per city -> tiny, fast)
  const cityRestaurants = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      lat: restaurants.lat,
      lng: restaurants.lng,
      rating: restaurants.rating,
      openMinute: restaurants.openMinute,
      closeMinute: restaurants.closeMinute,
      isOpen: restaurants.isOpen,
    })
    .from(restaurants)
    .where(sql`lower(${restaurants.city}) = lower(${profile.city})`);

  // Check whether `query` matches ANY dish, restaurant, or cuisine name in the city
  // BEFORE applying diet, allergen, price, ETA, or open-status filters.
  const rawQueryDisplay = input.query?.trim() ?? "";
  if (queryLower) {
    const cityRestMatches = cityRestaurants.some(
      (r) =>
        r.name.toLowerCase().includes(queryLower) ||
        r.cuisine.toLowerCase().includes(queryLower)
    );
    let cityDishMatches = false;
    if (!cityRestMatches && cityRestaurants.length > 0) {
      const cityDishRows = await db
        .select({ name: dishes.name })
        .from(dishes)
        .where(
          inArray(
            dishes.restaurantId,
            cityRestaurants.map((r) => r.id)
          )
        );
      cityDishMatches = cityDishRows.some((d) =>
        d.name.toLowerCase().includes(queryLower)
      );
    }
    if (!cityRestMatches && !cityDishMatches) {
      return {
        restaurants: [],
        note: `No dish or restaurant named '${rawQueryDisplay}' is available in ${profile.city}.`,
        applied_constraints: {
          diet: constraints.diet,
          allergens: constraints.allergens,
        },
      };
    }
  }

  const openRestaurants = cityRestaurants.filter((r) =>
    isRestaurantCurrentlyOpen(r, currentTime)
  );

  const removedByFilter = {
    closed: cityRestaurants.length - openRestaurants.length,
    cuisine: 0,
    rating: 0,
    query: 0,
    price: 0,
    spice: 0,
    eta: 0,
    diet_or_allergen: 0,
  };

  let filteredRests = openRestaurants;
  if (cuisineLower) {
    const next = filteredRests.filter((r) =>
      r.cuisine.toLowerCase().includes(cuisineLower)
    );
    removedByFilter.cuisine = filteredRests.length - next.length;
    filteredRests = next;
  }
  if (input.minRating != null) {
    const next = filteredRests.filter(
      (r) => (r.rating != null ? Number(r.rating) : 0) >= input.minRating!
    );
    removedByFilter.rating = filteredRests.length - next.length;
    filteredRests = next;
  }

  const userLoc = { lat: profile.lat, lng: profile.lng };
  const results: Array<{
    rest: (typeof filteredRests)[number];
    eta: number;
    matching: DishSummary[];
  }> = [];

  // Single batched query over all matching restaurant IDs (eliminates N+1)
  const restIds = filteredRests.map((r) => r.id);
  const allDishes =
    restIds.length > 0
      ? await db
          .select()
          .from(dishes)
          .where(inArray(dishes.restaurantId, restIds))
      : [];

  const dishesByRestaurant = new Map<string, typeof allDishes>();
  for (const d of allDishes) {
    const list = dishesByRestaurant.get(d.restaurantId);
    if (list) list.push(d);
    else dishesByRestaurant.set(d.restaurantId, [d]);
  }

  for (const r of filteredRests) {
    const restDishes = dishesByRestaurant.get(r.id) ?? [];

    const restMatchesQuery =
      !queryLower ||
      r.name.toLowerCase().includes(queryLower) ||
      r.cuisine.toLowerCase().includes(queryLower);

    const safeDishes: Array<{ dish: (typeof restDishes)[number]; eta: number }> =
      [];

    for (const d of restDishes) {
      // Never match on restaurant description!
      if (queryLower && !restMatchesQuery && !d.name.toLowerCase().includes(queryLower)) {
        removedByFilter.query++;
        continue;
      }
      if (maxPricePaise != null && d.pricePaise > maxPricePaise) {
        removedByFilter.price++;
        continue;
      }
      if (
        input.spiceLevel != null &&
        (d.spiceLevel == null || d.spiceLevel < input.spiceLevel)
      ) {
        removedByFilter.spice++;
        continue;
      }
      const check = checkDish(d, constraints);
      if (!check.allowed) {
        removedByFilter.diet_or_allergen++;
        continue;
      }
      const dishEta = etaMinutes(d.prepMinutes, { lat: r.lat, lng: r.lng }, userLoc);
      if (input.maxEtaMinutes != null && dishEta > input.maxEtaMinutes) {
        removedByFilter.eta++;
        continue;
      }
      safeDishes.push({ dish: d, eta: dishEta });
    }

    if (safeDishes.length === 0) continue;

    safeDishes.sort(
      (a, b) =>
        a.eta - b.eta ||
        a.dish.pricePaise - b.dish.pricePaise ||
        Number(b.dish.rating ?? 0) - Number(a.dish.rating ?? 0)
    );

    const fastestEta = safeDishes[0]!.eta;
    // Deduplicate by base dish name (strip "(Regular)", "(Large)", "(Combo)", "(Special)")
    const seenBase = new Set<string>();
    const uniqueDishes: typeof safeDishes = [];
    for (const entry of safeDishes) {
      const base = entry.dish.name
        .toLowerCase()
        .replace(/\s*\([^)]*\)\s*/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (seenBase.has(base)) continue;
      seenBase.add(base);
      uniqueDishes.push(entry);
      if (uniqueDishes.length >= 3) break;
    }

    const top3: DishSummary[] = uniqueDishes.map(({ dish: d }) => ({
      id: d.id,
      name: sanitizeName(d.name),
      price: paiseToRupees(d.pricePaise),
      is_veg: d.vegType === "veg",
      is_jain: d.jainFriendly,
      veg_type: d.vegType,
      spice_level: d.spiceLevel,
      allergens: d.allergens ?? [],
      prep_minutes: d.prepMinutes,
    }));

    results.push({ rest: r, eta: fastestEta, matching: top3 });
  }

  // Pick top-ranked matches, with gentle variety across restaurants when many match
  results.sort((a, b) => {
    const ratingDiff =
      Number(b.rest.rating ?? 0) - Number(a.rest.rating ?? 0);
    if (Math.abs(ratingDiff) > 0.3) return ratingDiff;
    if (a.eta !== b.eta) return a.eta - b.eta;
    return (a.matching[0]?.price ?? 0) - (b.matching[0]?.price ?? 0);
  });

  // Rotate evenly across the pool so repeated searches don't always show the exact same 3
  const poolSize = Math.min(results.length, Math.max(limit * 2, limit));
  const pool = results.slice(0, poolSize);
  const rotated =
    pool.length > limit
      ? [
          ...pool.slice(new Date().getMinutes() % pool.length),
          ...pool.slice(0, new Date().getMinutes() % pool.length),
        ]
      : pool;

  const payload: RestaurantSearchResult[] = rotated.slice(0, limit).map((item) => ({
    id: item.rest.id,
    name: sanitizeName(item.rest.name),
    cuisines: [sanitizeName(item.rest.cuisine)],
    rating: item.rest.rating != null ? Number(item.rest.rating) : null,
    eta_minutes: item.eta,
    matching_dishes: item.matching,
  }));

  let note: string | undefined;
  let closestSafeOption: ClosestSafeOption | undefined;
  if (payload.length === 0) {
    // Name the real filter that removed the most matching options.
    // Never suggest relaxing diet or allergen constraints.
    const candidates = [
      { name: "diet/allergen", count: removedByFilter.diet_or_allergen, relaxable: false },
      { name: "price", count: removedByFilter.price, relaxable: true },
      { name: "eta", count: removedByFilter.eta, relaxable: true },
      { name: "spice", count: removedByFilter.spice, relaxable: true },
      { name: "rating", count: removedByFilter.rating, relaxable: true },
      { name: "cuisine", count: removedByFilter.cuisine, relaxable: true },
    ];
    candidates.sort((a, b) => b.count - a.count);
    const top = candidates[0];

    // Honest no-match: if missed due to price or ETA, find the closest SAFE option
    // (still strictly enforcing diet & allergen checks!).
    if (input.maxPrice != null || input.maxEtaMinutes != null) {
      const safeCandidates: Array<{
        rest: (typeof filteredRests)[number];
        dish: (typeof allDishes)[number];
        eta: number;
        missPrice: number;
        missEta: number;
      }> = [];
      for (const r of filteredRests) {
        for (const d of dishesByRestaurant.get(r.id) ?? []) {
          if (
            queryLower &&
            !r.name.toLowerCase().includes(queryLower) &&
            !r.cuisine.toLowerCase().includes(queryLower) &&
            !d.name.toLowerCase().includes(queryLower)
          ) {
            continue;
          }
          if (!checkDish(d, constraints).allowed) continue;
          const dishEta = etaMinutes(d.prepMinutes, { lat: r.lat, lng: r.lng }, userLoc);
          const priceR = paiseToRupees(d.pricePaise);
          const missPrice =
            input.maxPrice != null ? Math.max(0, priceR - input.maxPrice) : 0;
          const missEta =
            input.maxEtaMinutes != null ? Math.max(0, dishEta - input.maxEtaMinutes) : 0;
          safeCandidates.push({ rest: r, dish: d, eta: dishEta, missPrice, missEta });
        }
      }
      safeCandidates.sort(
        (a, b) =>
          a.missPrice - b.missPrice ||
          a.missEta - b.missEta ||
          a.dish.pricePaise - b.dish.pricePaise
      );
      const best = safeCandidates[0];
      if (best && (best.missPrice > 0 || best.missEta > 0)) {
        closestSafeOption = {
          restaurant_id: best.rest.id,
          restaurant_name: sanitizeName(best.rest.name),
          dish_id: best.dish.id,
          dish_name: sanitizeName(best.dish.name),
          price: paiseToRupees(best.dish.pricePaise),
          eta_minutes: best.eta,
          ...(best.missPrice > 0 ? { miss_by_price: best.missPrice } : {}),
          ...(best.missEta > 0 ? { miss_by_eta_minutes: best.missEta } : {}),
        };
      }
    }

    if (closestSafeOption) {
      const missParts: string[] = [];
      if (closestSafeOption.miss_by_price) {
        missParts.push(`₹${closestSafeOption.miss_by_price} over your price limit`);
      }
      if (closestSafeOption.miss_by_eta_minutes) {
        missParts.push(`${closestSafeOption.miss_by_eta_minutes} min over your ETA limit`);
      }
      note = `Nothing matched your exact limits. Closest safe option (based on menu data): ${closestSafeOption.dish_name} from ${closestSafeOption.restaurant_name} (id=${closestSafeOption.dish_id}, ₹${closestSafeOption.price}, ${closestSafeOption.eta_minutes} min) — ${missParts.join(", ")}. Diet and allergen rules were not relaxed.`;
    } else if (top && top.count > 0) {
      if (!top.relaxable) {
        note = `No matching restaurants found. All matches were removed by your ${top.name} rules (diet=${constraints.diet}, excluded allergens=${constraints.allergens.join(", ") || "none"}). Never relax diet or allergen rules.`;
      } else {
        note = `No matching restaurants found. The "${top.name}" filter removed the most options; consider asking the user if they want to relax it. Never relax diet or allergen rules.`;
      }
    } else if (removedByFilter.closed === cityRestaurants.length) {
      note = `All restaurants in ${profile.city} are currently closed.`;
    } else {
      note = `No safe matching dishes found in ${profile.city} for the current diet and allergen rules.`;
    }
  }

  return {
    restaurants: payload,
    note,
    ...(closestSafeOption ? { closest_safe_option: closestSafeOption } : {}),
    applied_constraints: {
      diet: constraints.diet,
      allergens: constraints.allergens,
    },
  };
}
