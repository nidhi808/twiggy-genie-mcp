import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { orderItems, orders, restaurants } from "@/server/db/schema";
import { sanitizeName } from "@/server/services/guardrails";

export async function topItems(userId: string, limit = 3) {
  const rows = await db
    .select({
      dishId: orderItems.dishId,
      dishName: orderItems.name,
      restaurantId: orders.restaurantId,
      restaurantName: restaurants.name,
      count: sql<number>`sum(${orderItems.quantity})::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(sql`${orders.userId} = ${userId} AND ${orders.cancelledAt} IS NULL`)
    .groupBy(
      orderItems.dishId,
      orderItems.name,
      orders.restaurantId,
      restaurants.name
    )
    .orderBy(desc(sql`sum(${orderItems.quantity})`))
    .limit(limit);

  return rows.map((r) => ({
    dish_id: r.dishId,
    dish_name: sanitizeName(r.dishName),
    restaurant_id: r.restaurantId,
    restaurant_name: sanitizeName(r.restaurantName),
    times_ordered: Number(r.count),
  }));
}
