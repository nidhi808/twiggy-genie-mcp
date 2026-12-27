import { z } from "zod";

export const DietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const OrderStatusSchema = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);
export const AllergensSchema = z.array(z.string().min(1).max(30)).max(15);
export const IdSchema = z.string().min(1).max(64);
export const UuidSchema = z.string().uuid();

export const DishOutSchema = z.object({
  id: IdSchema,
  name: z.string(),
  price: z.number(),
  is_veg: z.boolean(),
  is_jain: z.boolean(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  spice_level: z.number().nullable(),
  allergens: z.array(z.string()),
  prep_minutes: z.number(),
});

export const CartOutSchema = z.object({
  restaurant: z
    .object({ id: IdSchema, name: z.string(), is_open: z.boolean() })
    .nullable(),
  items: z.array(
    z.object({
      dish_id: IdSchema,
      name: z.string(),
      quantity: z.number(),
      unit_price: z.number(),
      line_total: z.number(),
    })
  ),
  subtotal: z.number(),
  total: z.number(),
  budget: z.number(),
  eta_minutes: z.number().nullable(),
  applied_constraints: z.object({
    diet: DietSchema,
    allergens: z.array(z.string()),
  }),
  warnings: z.array(z.string()),
});

export const SearchInputSchema = {
  query: z.string().max(100).optional(),
  cuisine: z.string().max(50).optional(),
  veg_only: z.boolean().optional(),
  max_price: z.number().positive().optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_minutes: z.number().int().positive().optional(),
  spice_level: z.number().int().min(0).max(5).optional(),
  diet: DietSchema.optional(),
  exclude_allergens: AllergensSchema.optional(),
  limit: z.number().int().min(1).max(10).optional(),
};

export const SearchOutputSchema = {
  restaurants: z.array(
    z.object({
      id: IdSchema,
      name: z.string(),
      cuisines: z.array(z.string()),
      rating: z.number().nullable(),
      eta_minutes: z.number(),
      matching_dishes: z.array(DishOutSchema),
    })
  ),
  note: z.string().optional(),
  closest_safe_option: z
    .object({
      restaurant_id: IdSchema,
      restaurant_name: z.string(),
      dish_id: IdSchema,
      dish_name: z.string(),
      price: z.number(),
      eta_minutes: z.number(),
      miss_by_price: z.number().optional(),
      miss_by_eta_minutes: z.number().optional(),
    })
    .optional(),
  applied_constraints: z.object({
    diet: DietSchema,
    allergens: z.array(z.string()),
  }),
};

export const GetMenuInputSchema = {
  restaurant_id: IdSchema,
  diet: DietSchema.optional(),
  exclude_allergens: AllergensSchema.optional(),
  max_price: z.number().positive().optional(),
  include_blocked: z.boolean().optional(),
};

export const GetMenuOutputSchema = {
  restaurant: z.object({
    id: IdSchema,
    name: z.string(),
    cuisine: z.string(),
    city: z.string(),
    rating: z.number().nullable(),
    is_open: z.boolean(),
  }),
  dishes: z.array(
    DishOutSchema.extend({
      allowed: z.boolean(),
      blocked_reason: z.string().optional(),
    })
  ),
};

export const AddToCartInputSchema = {
  dish_id: IdSchema,
  quantity: z.number().int().min(0).max(20).optional(),
  mode: z.enum(["add", "set"]).optional(),
  budget: z.number().positive().optional(),
  diet: DietSchema.optional(),
  exclude_allergens: AllergensSchema.optional(),
  replace_cart: z.boolean().optional(),
};

export const CartOutputSchema = {
  cart: CartOutSchema,
};

export const SafetyReportSchema = z.object({
  note: z.string(),
  diet: DietSchema,
  all_diet_ok: z.boolean(),
  allergens_checked: z.array(z.string()),
  items: z.array(
    z.object({
      dish_id: IdSchema,
      name: z.string(),
      diet_ok: z.boolean(),
      allergens_checked: z.array(z.string()),
      allergens_found: z.array(z.string()),
    })
  ),
  total: z.number(),
  budget: z.number(),
  within_budget: z.boolean(),
  eta_minutes: z.number().nullable(),
  restaurant_open: z.boolean(),
  high_value: z.boolean(),
});

export const PreviewOrderOutputSchema = {
  confirmation_id: UuidSchema,
  cart: CartOutSchema,
  delivery_address: z.string(),
  expires_at: z.string(),
  high_value: z.boolean(),
  safety_report: SafetyReportSchema,
};

export const PlaceOrderInputSchema = {
  confirmation_id: UuidSchema,
};

export const PlaceOrderOutputSchema = {
  order_id: UuidSchema,
  status: OrderStatusSchema,
  total: z.number(),
  eta_minutes: z.number(),
};

export const TrackOrderInputSchema = {
  order_id: UuidSchema.optional(),
};

export const TrackOrderOutputSchema = {
  order_id: UuidSchema,
  restaurant_name: z.string(),
  status: OrderStatusSchema,
  total: z.number(),
  address: z.string(),
  eta_minutes_left: z.number(),
  timeline: z.array(
    z.object({
      status: OrderStatusSchema,
      at: z.string(),
    })
  ),
  items: z.array(
    z.object({
      dish_id: IdSchema,
      name: z.string(),
      unit_price: z.number(),
      quantity: z.number(),
    })
  ),
};

export const CancelOrderInputSchema = {
  order_id: UuidSchema,
};

export const CancelOrderOutputSchema = {
  order_id: UuidSchema,
  status: z.literal("CANCELLED"),
};
