import { and, eq, sql } from "drizzle-orm";
import { db, type DbClient } from "@/server/db/client";
import {
  cartItems,
  carts,
  dishes,
  profiles,
  restaurants,
  type Diet,
} from "@/server/db/schema";
import { AppError } from "@/server/lib/errors";
import { isRestaurantCurrentlyOpen } from "@/server/lib/time";
import { paiseToRupees, rupeesToPaise } from "@/server/lib/money";
import { etaMinutes } from "@/server/services/geo";
import { getProfileRow } from "@/server/services/profile";
import {
  checkDish,
  computeEffectiveConstraints,
  sanitizeName,
} from "@/server/services/guardrails";

const CONSTRAINTS_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface CartDTO {
  restaurant: { id: string; name: string; is_open: boolean } | null;
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
  subtotal: number;
  total: number;
  budget: number;
  eta_minutes: number | null;
  applied_constraints: { diet: Diet; allergens: string[] };
  warnings: string[];
  version: number;
}

export async function getOrCreateCart(userId: string, client: Pick<DbClient, "insert" | "select"> = db) {
  await client
    .insert(carts)
    .values({ userId })
    .onConflictDoNothing({ target: carts.userId });

  const [cart] = await client
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);

  if (!cart) {
    throw new AppError("INTERNAL", "Failed to load cart.");
  }
  return cart;
}

export async function buildCartDTO(
  userId: string,
  overrideBudgetPaise?: number | null,
  client: Pick<DbClient, "insert" | "select"> = db
): Promise<{
  dto: CartDTO;
  rawTotalPaise: number;
  restaurantId: string | null;
  address: string;
  constraints: ReturnType<typeof computeEffectiveConstraints>;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    vegType: "veg" | "egg" | "nonveg";
    jainFriendly: boolean;
    allergens: string[] | null;
    prepMinutes: number;
  }>;
}> {
  const [profile] =
    client === db
      ? [await getProfileRow(userId)]
      : await client
          .select()
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1);
  if (!profile) {
    throw new AppError("NOT_FOUND", "Profile not found.");
  }
  const cart = await getOrCreateCart(userId, client);
  const constraintsValid =
    cart.constraintsExpiresAt != null &&
    cart.constraintsExpiresAt.getTime() > Date.now();

  const constraints = computeEffectiveConstraints({
    profileDiet: profile.diet,
    profileAllergens: profile.allergens,
    profileBudgetPaise: profile.defaultBudgetPaise,
    cartDiet: cart.extraDiet,
    cartAllergens: cart.extraAllergens,
    cartBudgetPaise: cart.budgetPaise,
    cartConstraintsValid: constraintsValid,
    requestBudgetPaise: overrideBudgetPaise,
  });

  const rows = await client
    .select({
      dishId: cartItems.dishId,
      quantity: cartItems.quantity,
      name: dishes.name,
      unitPricePaise: dishes.pricePaise,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      allergens: dishes.allergens,
      prepMinutes: dishes.prepMinutes,
      restaurantId: dishes.restaurantId,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.cartId, cart.id));

  let restInfo: {
    id: string;
    name: string;
    is_open: boolean;
    lat: number;
    lng: number;
  } | null = null;

  if (cart.restaurantId) {
    const [r] = await client
      .select({
        id: restaurants.id,
        name: restaurants.name,
        isOpen: restaurants.isOpen,
        openMinute: restaurants.openMinute,
        closeMinute: restaurants.closeMinute,
        lat: restaurants.lat,
        lng: restaurants.lng,
      })
      .from(restaurants)
      .where(eq(restaurants.id, cart.restaurantId))
      .limit(1);
    if (r) {
      restInfo = {
        id: r.id,
        name: sanitizeName(r.name),
        is_open: isRestaurantCurrentlyOpen(r),
        lat: r.lat,
        lng: r.lng,
      };
    }
  }

  let subtotalPaise = 0;
  let slowestPrep = 0;
  const warnings = [...constraints.warnings];

  const itemsDto = rows.map((row) => {
    const linePaise = row.unitPricePaise * row.quantity;
    subtotalPaise += linePaise;
    if (row.prepMinutes > slowestPrep) slowestPrep = row.prepMinutes;
    return {
      dish_id: row.dishId,
      name: sanitizeName(row.name),
      quantity: row.quantity,
      unit_price: paiseToRupees(row.unitPricePaise),
      line_total: paiseToRupees(linePaise),
    };
  });

  if (restInfo && !restInfo.is_open && rows.length > 0) {
    warnings.push(`${restInfo.name} is currently closed.`);
  }

  const eta =
    restInfo && rows.length > 0
      ? etaMinutes(
          slowestPrep,
          { lat: restInfo.lat, lng: restInfo.lng },
          { lat: profile.lat, lng: profile.lng }
        )
      : null;

  return {
    dto: {
      restaurant: restInfo
        ? { id: restInfo.id, name: restInfo.name, is_open: restInfo.is_open }
        : null,
      items: itemsDto,
      subtotal: paiseToRupees(subtotalPaise),
      total: paiseToRupees(subtotalPaise),
      budget: paiseToRupees(constraints.budgetPaise),
      eta_minutes: eta,
      applied_constraints: {
        diet: constraints.diet,
        allergens: constraints.allergens,
      },
      warnings,
      version: cart.version,
    },
    rawTotalPaise: subtotalPaise,
    restaurantId: cart.restaurantId,
    address: profile.address,
    constraints,
    items: rows.map((r) => ({
      dishId: r.dishId,
      name: r.name,
      quantity: r.quantity,
      unitPricePaise: r.unitPricePaise,
      vegType: r.vegType,
      jainFriendly: r.jainFriendly,
      allergens: r.allergens,
      prepMinutes: r.prepMinutes,
    })),
  };
}

export async function getCart(userId: string): Promise<CartDTO> {
  const { dto } = await buildCartDTO(userId);
  return dto;
}

export async function setCartItem(input: {
  userId: string;
  dishId: string;
  quantity: number;
  mode: "add" | "set";
  budget?: number; // rupees
  diet?: Diet;
  excludeAllergens?: string[];
  replaceCart?: boolean;
}): Promise<CartDTO> {
  const profile = await getProfileRow(input.userId);
  await getOrCreateCart(input.userId);

  await db.transaction(async (tx) => {
    // Lock cart row FOR UPDATE
    const [cart] = await tx
      .select()
      .from(carts)
      .where(eq(carts.userId, input.userId))
      .for("update");

    if (!cart) throw new AppError("INTERNAL", "Cart not found.");

    const constraintsValid =
      cart.constraintsExpiresAt != null &&
      cart.constraintsExpiresAt.getTime() > Date.now();

    const effective = computeEffectiveConstraints({
      profileDiet: profile.diet,
      profileAllergens: profile.allergens,
      profileBudgetPaise: profile.defaultBudgetPaise,
      cartDiet: cart.extraDiet,
      cartAllergens: cart.extraAllergens,
      cartBudgetPaise: cart.budgetPaise,
      cartConstraintsValid: constraintsValid,
      requestDiet: input.diet,
      requestAllergens: input.excludeAllergens,
      requestBudgetPaise:
        input.budget != null ? rupeesToPaise(input.budget) : null,
    });

    // Lookup dish + restaurant
    const [dish] = await tx
      .select({
        id: dishes.id,
        name: dishes.name,
        pricePaise: dishes.pricePaise,
        vegType: dishes.vegType,
        jainFriendly: dishes.jainFriendly,
        allergens: dishes.allergens,
        restaurantId: dishes.restaurantId,
        restCity: restaurants.city,
        restName: restaurants.name,
        restIsOpen: restaurants.isOpen,
        restOpenMin: restaurants.openMinute,
        restCloseMin: restaurants.closeMinute,
      })
      .from(dishes)
      .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
      .where(eq(dishes.id, input.dishId))
      .limit(1);

    if (!dish) {
      throw new AppError("NOT_FOUND", `Dish "${input.dishId}" not found.`);
    }

    // Handle removal (mode=set, quantity=0)
    if (input.mode === "set" && input.quantity === 0) {
      await tx
        .delete(cartItems)
        .where(
          and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dish.id))
        );

      const remaining = await tx
        .select({ dishId: cartItems.dishId })
        .from(cartItems)
        .where(eq(cartItems.cartId, cart.id));

      await tx
        .update(carts)
        .set({
          restaurantId: remaining.length === 0 ? null : cart.restaurantId,
          version: sql`${carts.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(carts.id, cart.id));
      return;
    }

    // Same city check
    if (dish.restCity.toLowerCase() !== profile.city.toLowerCase()) {
      throw new AppError(
        "VALIDATION_ERROR",
        `${sanitizeName(dish.restName)} is in ${dish.restCity}, not your city (${profile.city}).`
      );
    }

    // Open check
    if (
      !isRestaurantCurrentlyOpen({
        isOpen: dish.restIsOpen,
        openMinute: dish.restOpenMin,
        closeMinute: dish.restCloseMin,
      })
    ) {
      throw new AppError(
        "RESTAURANT_CLOSED",
        `${sanitizeName(dish.restName)} is currently closed and cannot accept orders.`
      );
    }

    // Single-restaurant rule
    const switchingRestaurant =
      cart.restaurantId != null && cart.restaurantId !== dish.restaurantId;
    if (switchingRestaurant && !input.replaceCart) {
      throw new AppError(
        "CART_HAS_OTHER_RESTAURANT",
        `Your cart already has items from another restaurant. Set replace_cart=true to switch to ${sanitizeName(dish.restName)}.`
      );
    }

    // Guardrail check (allergen + diet)
    const check = checkDish(dish, effective);
    if (!check.allowed) {
      throw new AppError(check.code, check.reason, { dish_id: dish.id });
    }

    // Quantity bounds
    const existingRows = switchingRestaurant
      ? []
      : await tx
          .select({
            dishId: cartItems.dishId,
            quantity: cartItems.quantity,
            pricePaise: dishes.pricePaise,
          })
          .from(cartItems)
          .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
          .where(eq(cartItems.cartId, cart.id));

    const currentItem = existingRows.find((r) => r.dishId === dish.id);
    const newQty =
      input.mode === "add"
        ? (currentItem?.quantity ?? 0) + input.quantity
        : input.quantity;

    if (!Number.isInteger(newQty) || newQty < 1 || newQty > 20) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Quantity must be between 1 and 20 (got ${newQty}).`
      );
    }

    // Projected total within budget
    let projectedPaise = 0;
    for (const r of existingRows) {
      if (r.dishId !== dish.id) {
        projectedPaise += r.pricePaise * r.quantity;
      }
    }
    projectedPaise += dish.pricePaise * newQty;

    if (projectedPaise > effective.budgetPaise) {
      throw new AppError(
        "OVER_BUDGET",
        `Adding ${newQty}x ${sanitizeName(dish.name)} brings total to ₹${paiseToRupees(projectedPaise)}, exceeding your budget of ₹${paiseToRupees(effective.budgetPaise)}.`,
        {
          projected_total: paiseToRupees(projectedPaise),
          budget: paiseToRupees(effective.budgetPaise),
        }
      );
    }

    // Only clear old cart AFTER all checks pass
    if (switchingRestaurant && input.replaceCart) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    }

    await tx
      .insert(cartItems)
      .values({
        cartId: cart.id,
        dishId: dish.id,
        quantity: newQty,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: { quantity: newQty },
      });

    await tx
      .update(carts)
      .set({
        restaurantId: dish.restaurantId,
        extraDiet: effective.diet,
        extraAllergens: effective.allergens,
        budgetPaise: effective.budgetPaise,
        constraintsExpiresAt: new Date(Date.now() + CONSTRAINTS_TTL_MS),
        version: sql`${carts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(carts.id, cart.id));
  });

  return getCart(input.userId);
}

export async function clearCart(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [cart] = await tx
      .select()
      .from(carts)
      .where(eq(carts.userId, userId))
      .for("update");
    if (!cart) return;
    await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await tx
      .update(carts)
      .set({
        restaurantId: null,
        version: sql`${carts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(carts.id, cart.id));
  });
}
