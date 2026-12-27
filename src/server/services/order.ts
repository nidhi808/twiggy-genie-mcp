import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import {
  cartItems,
  carts,
  confirmations,
  dishes,
  orderItems,
  orders,
  restaurants,
} from "@/server/db/schema";
import { AppError } from "@/server/lib/errors";
import { isRestaurantCurrentlyOpen, now } from "@/server/lib/time";
import { paiseToRupees } from "@/server/lib/money";
import { buildCartDTO } from "@/server/services/cart";
import {
  HIGH_VALUE_THRESHOLD_PAISE,
  checkDish,
  computeCartHash,
  sanitizeName,
} from "@/server/services/guardrails";
import {
  buildTimeline,
  etaMinutesLeft,
  latestCancellablePlacedAtCutoff,
  statusAt,
} from "@/server/services/simulator";

const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function previewOrder(userId: string) {
  const { dto, rawTotalPaise, restaurantId, address, constraints, items } =
    await buildCartDTO(userId);

  if (items.length === 0 || !restaurantId) {
    throw new AppError("CART_EMPTY", "Your cart is empty.");
  }
  if (!dto.restaurant?.is_open) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      `${dto.restaurant?.name ?? "Restaurant"} is currently closed.`
    );
  }

  for (const item of items) {
    const check = checkDish(
      {
        id: item.dishId,
        name: item.name,
        vegType: item.vegType,
        jainFriendly: item.jainFriendly,
        allergens: item.allergens,
      },
      constraints
    );
    if (!check.allowed) {
      throw new AppError(check.code, check.reason, { dish_id: item.dishId });
    }
  }

  if (rawTotalPaise > constraints.budgetPaise) {
    throw new AppError(
      "OVER_BUDGET",
      `Cart total ₹${paiseToRupees(rawTotalPaise)} exceeds your budget of ₹${paiseToRupees(constraints.budgetPaise)}.`
    );
  }

  const cartHash = computeCartHash({
    restaurantId,
    items: items.map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
    diet: constraints.diet,
    allergens: constraints.allergens,
    budgetPaise: constraints.budgetPaise,
    address,
  });

  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);
  const [conf] = await db
    .insert(confirmations)
    .values({
      userId,
      cartHash,
      totalPaise: rawTotalPaise,
      stage: 1,
      expiresAt,
    })
    .returning();

  if (!conf) {
    throw new AppError("INTERNAL", "Failed to create confirmation.");
  }

  const safetyItems = items.map((item) => {
    const check = checkDish(
      {
        id: item.dishId,
        name: item.name,
        vegType: item.vegType,
        jainFriendly: item.jainFriendly,
        allergens: item.allergens,
      },
      constraints
    );
    return {
      dish_id: item.dishId,
      name: sanitizeName(item.name),
      diet_ok: check.allowed || check.code !== "DIET_CONFLICT",
      allergens_checked: constraints.allergens,
      allergens_found: item.allergens ?? [],
    };
  });

  const safety_report = {
    note: "Checks are based on menu data.",
    diet: constraints.diet,
    all_diet_ok: safetyItems.every((i) => i.diet_ok),
    allergens_checked: constraints.allergens,
    items: safetyItems,
    total: paiseToRupees(rawTotalPaise),
    budget: paiseToRupees(constraints.budgetPaise),
    within_budget: rawTotalPaise <= constraints.budgetPaise,
    eta_minutes: dto.eta_minutes,
    restaurant_open: Boolean(dto.restaurant?.is_open),
    high_value: rawTotalPaise > HIGH_VALUE_THRESHOLD_PAISE,
  };

  return {
    confirmation_id: conf.id,
    cart: dto,
    delivery_address: address,
    expires_at: conf.expiresAt.toISOString(),
    high_value: rawTotalPaise > HIGH_VALUE_THRESHOLD_PAISE,
    safety_report,
  };
}

export async function placeOrder(userId: string, confirmationId: string) {
  const result = await db.transaction(async (tx) => {
    // 1. Atomic single-use claim on confirmation
    const [claimed] = await tx
      .update(confirmations)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(confirmations.id, confirmationId),
          eq(confirmations.userId, userId),
          isNull(confirmations.usedAt),
          gt(confirmations.expiresAt, new Date())
        )
      )
      .returning();

    if (!claimed) {
      throw new AppError(
        "INVALID_CONFIRMATION",
        "Confirmation ID is invalid, expired, already used, or belongs to another user."
      );
    }

    // 2. Lock cart row FOR UPDATE and recompute state
    const [cart] = await tx
      .select()
      .from(carts)
      .where(eq(carts.userId, userId))
      .for("update");

    if (!cart || !cart.restaurantId) {
      throw new AppError("CART_EMPTY", "Your cart is empty.");
    }

    const { dto, rawTotalPaise, restaurantId, address, constraints, items } =
      await buildCartDTO(userId, null, tx);

    if (items.length === 0 || !restaurantId) {
      throw new AppError("CART_EMPTY", "Your cart is empty.");
    }

    const currentHash = computeCartHash({
      restaurantId,
      items: items.map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
      diet: constraints.diet,
      allergens: constraints.allergens,
      budgetPaise: constraints.budgetPaise,
      address,
    });

    if (currentHash !== claimed.cartHash) {
      throw new AppError(
        "CART_CHANGED",
        "Your cart or profile constraints changed after preview. Please preview again."
      );
    }

    // 3. Re-run guardrails & open check
    const [rest] = await tx
      .select({
        id: restaurants.id,
        name: restaurants.name,
        isOpen: restaurants.isOpen,
        openMinute: restaurants.openMinute,
        closeMinute: restaurants.closeMinute,
      })
      .from(restaurants)
      .where(eq(restaurants.id, restaurantId))
      .limit(1);

    if (
      !rest ||
      !isRestaurantCurrentlyOpen({
        isOpen: rest.isOpen,
        openMinute: rest.openMinute,
        closeMinute: rest.closeMinute,
      })
    ) {
      throw new AppError(
        "RESTAURANT_CLOSED",
        `${sanitizeName(rest?.name ?? "Restaurant")} is currently closed.`
      );
    }

    for (const item of items) {
      const check = checkDish(
        {
          id: item.dishId,
          name: item.name,
          vegType: item.vegType,
          jainFriendly: item.jainFriendly,
          allergens: item.allergens,
        },
        constraints
      );
      if (!check.allowed) {
        throw new AppError(check.code, check.reason, { dish_id: item.dishId });
      }
    }

    if (rawTotalPaise > constraints.budgetPaise) {
      throw new AppError(
        "OVER_BUDGET",
        `Total ₹${paiseToRupees(rawTotalPaise)} exceeds your budget of ₹${paiseToRupees(constraints.budgetPaise)}.`
      );
    }

    // 4. High-value (> ₹2,000) requires stage-2 confirmation
    if (rawTotalPaise > HIGH_VALUE_THRESHOLD_PAISE && claimed.stage === 1) {
      const [stage2] = await tx
        .insert(confirmations)
        .values({
          userId,
          cartHash: currentHash,
          totalPaise: rawTotalPaise,
          stage: 2,
          expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS),
        })
        .returning();

      return {
        type: "stage2" as const,
        confirmationId: stage2!.id,
        total: paiseToRupees(rawTotalPaise),
      };
    }

    // 5. Insert order + items and clear cart
    const eta = dto.eta_minutes ?? 30;
    const [order] = await tx
      .insert(orders)
      .values({
        userId,
        restaurantId,
        confirmationId: claimed.id,
        totalPaise: rawTotalPaise,
        address,
        etaMinutes: eta,
        placedAt: now(),
      })
      .returning();

    if (!order) {
      throw new AppError("INTERNAL", "Failed to create order.");
    }

    await tx.insert(orderItems).values(
      items.map((i) => ({
        orderId: order.id,
        dishId: i.dishId,
        name: i.name,
        unitPricePaise: i.unitPricePaise,
        quantity: i.quantity,
      }))
    );

    await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await tx
      .update(carts)
      .set({
        restaurantId: null,
        budgetPaise: null,
        extraDiet: null,
        extraAllergens: [],
        constraintsExpiresAt: null,
        version: sql`${carts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(carts.id, cart.id));

    return {
      type: "placed" as const,
      order_id: order.id,
      status: "PLACED" as const,
      total: paiseToRupees(order.totalPaise),
      eta_minutes: order.etaMinutes,
    };
  });

  if (result.type === "stage2") {
    throw new AppError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `This order totals ₹${result.total} (above ₹2,000) and requires a second confirmation.`,
      { confirmation_id: result.confirmationId, total: result.total }
    );
  }

  return {
    order_id: result.order_id,
    status: result.status,
    total: result.total,
    eta_minutes: result.eta_minutes,
  };
}

export async function listOrders(userId: string) {
  const rows = await db
    .select({
      id: orders.id,
      restaurantId: orders.restaurantId,
      restaurantName: restaurants.name,
      totalPaise: orders.totalPaise,
      address: orders.address,
      etaMinutes: orders.etaMinutes,
      cancelledAt: orders.cancelledAt,
      placedAt: orders.placedAt,
    })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt))
    .limit(50);

  const orderIds = rows.map((r) => r.id);
  const itemRows =
    orderIds.length > 0
      ? await db
          .select({
            orderId: orderItems.orderId,
            dishId: orderItems.dishId,
            name: orderItems.name,
            unitPricePaise: orderItems.unitPricePaise,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(inArray(orderItems.orderId, orderIds))
      : [];

  const itemsByOrder = new Map<
    string,
    Array<{ dish_id: string; name: string; unit_price: number; quantity: number }>
  >();
  for (const item of itemRows) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push({
      dish_id: item.dishId,
      name: sanitizeName(item.name),
      unit_price: paiseToRupees(item.unitPricePaise),
      quantity: item.quantity,
    });
    itemsByOrder.set(item.orderId, list);
  }

  const at = now();
  return rows.map((r) => {
    const status = statusAt(r.placedAt, r.cancelledAt, at);
    return {
      order_id: r.id,
      restaurant_id: r.restaurantId,
      restaurant_name: sanitizeName(r.restaurantName),
      status,
      total: paiseToRupees(r.totalPaise),
      address: r.address,
      eta_minutes: r.etaMinutes,
      eta_minutes_left: etaMinutesLeft(r.placedAt, r.etaMinutes, status, at),
      placed_at: r.placedAt.toISOString(),
      items: itemsByOrder.get(r.id) ?? [],
    };
  });
}

export async function trackOrder(userId: string, orderId?: string) {
  const query = orderId
    ? and(eq(orders.id, orderId), eq(orders.userId, userId))
    : eq(orders.userId, userId);

  const [order] = await db
    .select({
      id: orders.id,
      restaurantId: orders.restaurantId,
      restaurantName: restaurants.name,
      totalPaise: orders.totalPaise,
      address: orders.address,
      etaMinutes: orders.etaMinutes,
      cancelledAt: orders.cancelledAt,
      placedAt: orders.placedAt,
    })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(query)
    .orderBy(desc(orders.placedAt))
    .limit(1);

  if (!order) {
    throw new AppError("NOT_FOUND", "Order not found.");
  }

  const items = await db
    .select({
      dishId: orderItems.dishId,
      name: orderItems.name,
      unitPricePaise: orderItems.unitPricePaise,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id));

  const at = now();
  const status = statusAt(order.placedAt, order.cancelledAt, at);
  return {
    order_id: order.id,
    restaurant_name: sanitizeName(order.restaurantName),
    status,
    total: paiseToRupees(order.totalPaise),
    address: order.address,
    eta_minutes_left: etaMinutesLeft(order.placedAt, order.etaMinutes, status, at),
    timeline: buildTimeline(order.placedAt, order.cancelledAt, at),
    items: items.map((i) => ({
      dish_id: i.dishId,
      name: sanitizeName(i.name),
      unit_price: paiseToRupees(i.unitPricePaise),
      quantity: i.quantity,
    })),
  };
}

export async function cancelOrder(userId: string, orderId: string) {
  const at = now();
  const cutoff = latestCancellablePlacedAtCutoff(at);

  const [updated] = await db
    .update(orders)
    .set({ cancelledAt: at })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.userId, userId),
        isNull(orders.cancelledAt),
        gt(orders.placedAt, cutoff)
      )
    )
    .returning({ id: orders.id });

  if (!updated) {
    const [existing] = await db
      .select({
        id: orders.id,
        cancelledAt: orders.cancelledAt,
        placedAt: orders.placedAt,
      })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new AppError("NOT_FOUND", "Order not found.");
    }
    const status = statusAt(existing.placedAt, existing.cancelledAt, at);
    if (status === "CANCELLED") {
      return { order_id: existing.id, status: "CANCELLED" as const };
    }
    throw new AppError(
      "ORDER_NOT_CANCELLABLE",
      `Order is already ${status} and can no longer be cancelled.`
    );
  }

  return { order_id: updated.id, status: "CANCELLED" as const };
}
