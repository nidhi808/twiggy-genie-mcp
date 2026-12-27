import { createHash } from "crypto";
import type { Diet, VegType } from "@/server/db/schema";

const DIET_STRICTNESS: Record<Diet, number> = {
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

const KNOWN_ALLERGENS = new Set([
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
]);

const ALLERGEN_SYNONYMS: Record<string, string> = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  dairy: "dairy",
  milk: "dairy",
  lactose: "dairy",
  cheese: "dairy",
  paneer: "dairy",
  butter: "dairy",
  ghee: "dairy",
  egg: "egg",
  eggs: "egg",
  anda: "egg",
  gluten: "gluten",
  wheat: "gluten",
  maida: "gluten",
  shellfish: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  soy: "soy",
  soya: "soy",
  soybean: "soy",
  soybeans: "soy",
  tofu: "soy",
  tree_nut: "tree_nut",
  treenut: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  nut: "tree_nut",
  nuts: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  pistachio: "tree_nut",
  walnut: "tree_nut",
};

export const HIGH_VALUE_THRESHOLD_PAISE = 2000 * 100;

export function normalizeAllergen(raw: string): {
  canonical: string;
  known: boolean;
} {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const mapped = ALLERGEN_SYNONYMS[cleaned];
  if (mapped) {
    return { canonical: mapped, known: KNOWN_ALLERGENS.has(mapped) };
  }
  const underscored = cleaned.replace(/[\s-]+/g, "_");
  if (KNOWN_ALLERGENS.has(underscored)) {
    return { canonical: underscored, known: true };
  }
  const singular = cleaned.endsWith("s") ? cleaned.slice(0, -1) : cleaned;
  const mappedSingular = ALLERGEN_SYNONYMS[singular];
  if (mappedSingular) {
    return {
      canonical: mappedSingular,
      known: KNOWN_ALLERGENS.has(mappedSingular),
    };
  }
  return { canonical: cleaned, known: false };
}

export function normalizeAllergenList(list: string[]): {
  allergens: string[];
  warnings: string[];
} {
  const seen = new Set<string>();
  const warnings: string[] = [];
  for (const item of list) {
    if (!item || !item.trim()) continue;
    const { canonical, known } = normalizeAllergen(item);
    seen.add(canonical);
    if (!known) {
      warnings.push(
        `Allergen "${item}" is not in the standard vocabulary; matching by exact text.`
      );
    }
  }
  return { allergens: [...seen].sort(), warnings };
}

export function strictestDiet(...diets: Array<Diet | null | undefined>): Diet {
  let result: Diet = "nonveg";
  for (const d of diets) {
    if (d && DIET_STRICTNESS[d] > DIET_STRICTNESS[result]) {
      result = d;
    }
  }
  return result;
}

export interface EffectiveConstraints {
  diet: Diet;
  allergens: string[];
  budgetPaise: number;
  warnings: string[];
}

export function computeEffectiveConstraints(input: {
  profileDiet: Diet;
  profileAllergens: string[];
  profileBudgetPaise: number;
  cartDiet?: Diet | null;
  cartAllergens?: string[];
  cartBudgetPaise?: number | null;
  cartConstraintsValid?: boolean;
  requestDiet?: Diet | null;
  requestAllergens?: string[];
  requestBudgetPaise?: number | null;
}): EffectiveConstraints {
  const activeCartDiet = input.cartConstraintsValid ? input.cartDiet : null;
  const activeCartAllergens = input.cartConstraintsValid
    ? (input.cartAllergens ?? [])
    : [];
  const activeCartBudget = input.cartConstraintsValid
    ? input.cartBudgetPaise
    : null;

  const diet = strictestDiet(
    input.profileDiet,
    activeCartDiet,
    input.requestDiet
  );
  const { allergens, warnings } = normalizeAllergenList([
    ...input.profileAllergens,
    ...activeCartAllergens,
    ...(input.requestAllergens ?? []),
  ]);
  const budgetPaise =
    input.requestBudgetPaise ?? activeCartBudget ?? input.profileBudgetPaise;

  return { diet, allergens, budgetPaise, warnings };
}

export interface DishForCheck {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  allergens: string[] | null;
}

export type DishCheckResult =
  | { allowed: true }
  | {
      allowed: false;
      code: "ALLERGEN_CONFLICT" | "DIET_CONFLICT";
      reason: string;
    };

/**
 * Fail-closed check of a dish against effective diet and allergen constraints.
 */
export function checkDish(
  dish: DishForCheck,
  constraints: Pick<EffectiveConstraints, "diet" | "allergens">
): DishCheckResult {
  // 1. Allergen check (NULL allergens = unknown -> fail closed)
  if (dish.allergens == null) {
    if (constraints.allergens.length > 0) {
      return {
        allowed: false,
        code: "ALLERGEN_CONFLICT",
        reason: `${dish.name} has unknown allergen information and is blocked for your safety.`,
      };
    }
  } else if (constraints.allergens.length > 0) {
    const dishAllergens = new Set(
      dish.allergens.map((a) => normalizeAllergen(a).canonical)
    );
    const dishNameLower = dish.name.toLowerCase();
    for (const restricted of constraints.allergens) {
      const { canonical, known } = normalizeAllergen(restricted);
      if (dishAllergens.has(canonical)) {
        return {
          allowed: false,
          code: "ALLERGEN_CONFLICT",
          reason: `${dish.name} contains ${canonical}, which you avoid.`,
        };
      }
      if (!known && dishNameLower.includes(canonical)) {
        return {
          allowed: false,
          code: "ALLERGEN_CONFLICT",
          reason: `${dish.name} appears to contain ${canonical}, which you avoid.`,
        };
      }
    }
  }

  // 2. Diet check
  switch (constraints.diet) {
    case "jain":
      if (!dish.jainFriendly || dish.vegType !== "veg") {
        return {
          allowed: false,
          code: "DIET_CONFLICT",
          reason: `${dish.name} is not Jain-friendly.`,
        };
      }
      break;
    case "veg":
      if (dish.vegType !== "veg") {
        return {
          allowed: false,
          code: "DIET_CONFLICT",
          reason: `${dish.name} is ${dish.vegType} and conflicts with your vegetarian diet.`,
        };
      }
      break;
    case "eggetarian":
      if (dish.vegType !== "veg" && dish.vegType !== "egg") {
        return {
          allowed: false,
          code: "DIET_CONFLICT",
          reason: `${dish.name} is non-veg and conflicts with your eggetarian diet.`,
        };
      }
      break;
    case "nonveg":
      break;
  }

  return { allowed: true };
}

/**
 * Sanitise untrusted names coming from the dataset before returning via MCP/UI.
 * Strips control chars, zero-width chars, collapses whitespace, caps length at 80.
 */
export function sanitizeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/**
 * Deterministic hash binding a confirmation to exact cart items, restaurant, address, and constraints.
 */
export function computeCartHash(payload: {
  restaurantId: string | null;
  items: Array<{ dishId: string; quantity: number }>;
  diet: Diet;
  allergens: string[];
  budgetPaise: number;
  address: string;
}): string {
  const sortedItems = [...payload.items]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}`);
  const canonical = JSON.stringify({
    r: payload.restaurantId,
    i: sortedItems,
    d: payload.diet,
    a: [...payload.allergens].sort(),
    b: payload.budgetPaise,
    addr: payload.address.trim(),
  });
  return createHash("sha256").update(canonical).digest("hex");
}
