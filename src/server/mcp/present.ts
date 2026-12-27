import { sanitizeName } from "@/server/services/guardrails";
import type { CartDTO } from "@/server/services/cart";

/**
 * Single boundary that serializes domain data into MCP tool output.
 * Descriptions are NEVER included; all untrusted names are sanitized.
 */
export function presentCart(cart: CartDTO) {
  return {
    restaurant: cart.restaurant
      ? {
          id: cart.restaurant.id,
          name: sanitizeName(cart.restaurant.name),
          is_open: cart.restaurant.is_open,
        }
      : null,
    items: cart.items.map((item) => ({
      dish_id: item.dish_id,
      name: sanitizeName(item.name),
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
    })),
    subtotal: cart.subtotal,
    total: cart.total,
    budget: cart.budget,
    eta_minutes: cart.eta_minutes,
    applied_constraints: cart.applied_constraints,
    warnings: cart.warnings,
  };
}

export function mcpJsonResult<T extends Record<string, unknown>>(
  summary: string,
  data: T
) {
  return {
    content: [{ type: "text" as const, text: summary }],
    structuredContent: data,
  };
}
