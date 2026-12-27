import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { carts, dishes, restaurants, type Diet } from "@/server/db/schema";
import { AppError } from "@/server/lib/errors";
import { isRestaurantCurrentlyOpen } from "@/server/lib/time";
import { paiseToRupees, rupeesToPaise } from "@/server/lib/money";
import { getProfileRow } from "@/server/services/profile";
import {
  checkDish,
  computeEffectiveConstraints,
  sanitizeName,
} from "@/server/services/guardrails";

export async function getMenu(input: {
  userId: string;
  restaurantId: string;
  diet?: Diet;
  excludeAllergens?: string[];
  maxPrice?: number;
  includeBlocked?: boolean;
}) {
  const profile = await getProfileRow(input.userId);
  const [rest] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      openMinute: restaurants.openMinute,
      closeMinute: restaurants.closeMinute,
      isOpen: restaurants.isOpen,
      rating: restaurants.rating,
    })
    .from(restaurants)
    .where(eq(restaurants.id, input.restaurantId))
    .limit(1);

  if (!rest) {
    throw new AppError("NOT_FOUND", `Restaurant "${input.restaurantId}" not found.`);
  }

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
    requestDiet: input.diet,
    requestAllergens: input.excludeAllergens,
  });

  const rows = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, rest.id));

  const maxPricePaise =
    input.maxPrice != null ? rupeesToPaise(input.maxPrice) : null;

  const out = [];
  for (const d of rows) {
    if (maxPricePaise != null && d.pricePaise > maxPricePaise) continue;
    const check = checkDish(d, constraints);
    if (!check.allowed && !input.includeBlocked) continue;
    out.push({
      id: d.id,
      name: sanitizeName(d.name),
      price: paiseToRupees(d.pricePaise),
      is_veg: d.vegType === "veg",
      is_jain: d.jainFriendly,
      veg_type: d.vegType,
      spice_level: d.spiceLevel,
      allergens: d.allergens ?? [],
      prep_minutes: d.prepMinutes,
      allowed: check.allowed,
      ...(check.allowed ? {} : { blocked_reason: check.reason }),
    });
  }

  return {
    restaurant: {
      id: rest.id,
      name: sanitizeName(rest.name),
      cuisine: sanitizeName(rest.cuisine),
      city: rest.city,
      rating: rest.rating != null ? Number(rest.rating) : null,
      is_open: isRestaurantCurrentlyOpen(rest),
    },
    dishes: out,
  };
}
