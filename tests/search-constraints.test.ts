import { beforeEach, describe, expect, it, vi } from "vitest";

const mockState = {
  profile: {
    userId: "user-1",
    name: "Test User",
    diet: "veg" as "veg" | "jain" | "eggetarian" | "nonveg",
    allergens: ["dairy"],
    city: "Mumbai",
    address: "City centre, Mumbai",
    lat: 19.059,
    lng: 72.8782,
    defaultBudgetPaise: 50000,
    updatedAt: new Date(),
  },
  cart: null as null | {
    extraDiet: "veg" | "jain" | "eggetarian" | "nonveg" | null;
    extraAllergens: string[];
    budgetPaise: number | null;
    constraintsExpiresAt: Date | null;
  },
  restaurants: [
    {
      id: "R002",
      name: "Dosa Express 2",
      city: "Mumbai",
      cuisine: "South Indian",
      lat: 19.06,
      lng: 72.88,
      rating: "4.5",
      openMinute: 0,
      closeMinute: 1439,
      isOpen: true,
    },
  ],
  dishes: [
    {
      id: "D001",
      restaurantId: "R002",
      name: "Masala Dosa",
      pricePaise: 15000,
      vegType: "veg" as const,
      jainFriendly: false,
      spiceLevel: 2,
      allergens: [] as string[],
      prepMinutes: 15,
      rating: "4.4",
    },
    {
      id: "D002",
      restaurantId: "R002",
      name: "Jain Idli",
      pricePaise: 12000,
      vegType: "veg" as const,
      jainFriendly: true,
      spiceLevel: 1,
      allergens: [] as string[],
      prepMinutes: 10,
      rating: "4.6",
    },
  ],
};

vi.mock("@/server/services/profile", () => ({
  getProfileRow: vi.fn(async () => mockState.profile),
}));

vi.mock("@/server/db/client", () => {
  const makeQuery = (table: unknown) => {
    const tableName =
      table && typeof table === "object"
        ? String(
            (table as Record<symbol, string>)[Symbol.for("drizzle:Name")] ?? ""
          )
        : "";

    const getRows = () => {
      if (tableName === "carts") return mockState.cart ? [mockState.cart] : [];
      if (tableName === "restaurants") return mockState.restaurants;
      if (tableName === "dishes") return mockState.dishes;
      return [];
    };

    const builder = {
      where: () => builder,
      limit: async () => getRows().slice(0, 1),
      then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
        Promise.resolve(getRows()).then(resolve, reject),
    };
    return builder;
  };

  return {
    db: {
      select: () => ({
        from: (table: unknown) => makeQuery(table),
      }),
    },
  };
});

import { searchRestaurants } from "@/server/services/search";

describe("searchRestaurants bug fixes", () => {
  beforeEach(() => {
    mockState.cart = null;
    mockState.profile.diet = "veg";
    mockState.profile.allergens = ["dairy"];
    mockState.profile.city = "Mumbai";
  });

  it("reports item unavailable when query does not exist in city (does not blame dairy/diet)", async () => {
    const res = await searchRestaurants({
      userId: "user-1",
      query: "modak",
    });

    expect(res.restaurants).toEqual([]);
    expect(res.note).toBe(
      "No dish or restaurant named 'modak' is available in Mumbai."
    );
    expect(res.note).not.toMatch(/dairy|allergen|diet/i);
  });

  it("keeps jain constraint saved on cart even when search passes vegOnly=true", async () => {
    mockState.cart = {
      extraDiet: "jain",
      extraAllergens: [],
      budgetPaise: 50000,
      constraintsExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
    };

    const res = await searchRestaurants({
      userId: "user-1",
      vegOnly: true,
    });

    expect(res.applied_constraints.diet).toBe("jain");
    const returnedDishes = res.restaurants.flatMap((r) => r.matching_dishes);
    expect(returnedDishes.length).toBe(1);
    expect(returnedDishes[0]?.name).toBe("Jain Idli");
    expect(returnedDishes.every((d) => d.is_jain)).toBe(true);
  });

  it("returns closest safe option when maxPrice misses without relaxing diet", async () => {
    mockState.profile.diet = "jain";
    const res = await searchRestaurants({
      userId: "user-1",
      maxPrice: 100,
    });

    expect(res.restaurants).toEqual([]);
    expect(res.closest_safe_option).toBeDefined();
    expect(res.closest_safe_option?.dish_name).toBe("Jain Idli");
    expect(res.closest_safe_option?.miss_by_price).toBe(20);
    expect(res.note).toMatch(/₹20 over your price limit/);
    expect(res.note).toMatch(/not relaxed/i);
  });
});
