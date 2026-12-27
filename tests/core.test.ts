import { describe, expect, it } from "vitest";
import { etaMinutes, haversineKm, matchCity, travelMinutes } from "@/server/services/geo";
import {
  checkDish,
  computeCartHash,
  computeEffectiveConstraints,
  normalizeAllergen,
  sanitizeName,
  strictestDiet,
} from "@/server/services/guardrails";
import { isWithinOpenHours, parseOpenHours } from "@/server/lib/time";
import { isCancellable, statusAt } from "@/server/services/simulator";
import { isExplicitYes, shouldExposePlaceOrder } from "@/server/agent/gate";

describe("Geo & ETA", () => {
  it("returns 0 km for identical points", () => {
    const p = { lat: 12.9716, lng: 77.5946 };
    expect(haversineKm(p, p)).toBe(0);
    expect(travelMinutes(p, p)).toBe(0);
    expect(etaMinutes(15, p, p)).toBe(15);
  });

  it("computes realistic travel minutes for Bengaluru pair", () => {
    const a = { lat: 12.968, lng: 77.5871 };
    const b = { lat: 13.04221, lng: 77.61355 };
    const km = haversineKm(a, b);
    expect(km).toBeGreaterThan(8);
    expect(km).toBeLessThan(10);
    expect(travelMinutes(a, b)).toBe(Math.ceil((km / 20) * 60));
  });

  it("matches cities case-insensitively and rejects unknown", () => {
    expect(matchCity("bengaluru")).toBe("Bengaluru");
    expect(matchCity("Mumbai")).toBe("Mumbai");
    expect(matchCity("bangalore")).toBe("Bengaluru");
    expect(matchCity("Atlantis")).toBeNull();
  });
});

describe("Guardrails", () => {
  it("normalizes allergen synonyms", () => {
    expect(normalizeAllergen("groundnuts").canonical).toBe("peanut");
    expect(normalizeAllergen("Milk").canonical).toBe("dairy");
    expect(normalizeAllergen("wheat").canonical).toBe("gluten");
    expect(normalizeAllergen("cashew").canonical).toBe("tree_nut");
    expect(normalizeAllergen("prawns").canonical).toBe("shellfish");
  });

  it("blocks dishes with profile or request allergens", () => {
    const res = checkDish(
      {
        id: "D1",
        name: "Peanut Chutney Dosa",
        vegType: "veg",
        jainFriendly: true,
        allergens: ["peanut"],
      },
      { diet: "veg", allergens: ["peanut"] }
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) expect(res.code).toBe("ALLERGEN_CONFLICT");
  });

  it("fails closed when dish allergens are NULL and user has allergies", () => {
    const res = checkDish(
      {
        id: "D2",
        name: "Mystery Dish",
        vegType: "veg",
        jainFriendly: true,
        allergens: null,
      },
      { diet: "veg", allergens: ["soy"] }
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) expect(res.code).toBe("ALLERGEN_CONFLICT");
  });

  it("enforces jain > veg > eggetarian > nonveg", () => {
    expect(strictestDiet("veg", "nonveg")).toBe("veg");
    expect(strictestDiet("jain", "veg")).toBe("jain");
    expect(strictestDiet("nonveg", "eggetarian")).toBe("eggetarian");

    const effective = computeEffectiveConstraints({
      profileDiet: "veg",
      profileAllergens: ["peanut"],
      profileBudgetPaise: 50000,
      requestDiet: "nonveg",
      requestAllergens: ["dairy"],
    });
    expect(effective.diet).toBe("veg");
    expect(effective.allergens).toEqual(["dairy", "peanut"]);
  });

  it("blocks non-jain veg dish for jain user", () => {
    const res = checkDish(
      {
        id: "D3",
        name: "Onion Dosa",
        vegType: "veg",
        jainFriendly: false,
        allergens: [],
      },
      { diet: "jain", allergens: [] }
    );
    expect(res.allowed).toBe(false);
    if (!res.allowed) expect(res.code).toBe("DIET_CONFLICT");
  });

  it("sanitizes untrusted names", () => {
    const dirty = "Dosa\u200B\n\t  Special\u0007   " + "x".repeat(120);
    const clean = sanitizeName(dirty);
    expect(clean.length).toBeLessThanOrEqual(80);
    expect(clean).not.toContain("\u200B");
    expect(clean).not.toContain("\n");
  });

  it("invalidates cart hash when constraints change", () => {
    const base = {
      restaurantId: "R001",
      items: [{ dishId: "D0001", quantity: 1 }],
      diet: "nonveg" as const,
      allergens: [],
      budgetPaise: 50000,
      address: "City centre, Bengaluru",
    };
    const h1 = computeCartHash(base);
    const h2 = computeCartHash({ ...base, diet: "veg" });
    expect(h1).not.toBe(h2);
  });
});

describe("Opening Hours (IST)", () => {
  it("handles same-day hours 10:00-23:00", () => {
    const { openMinute, closeMinute } = parseOpenHours("10:00-23:00");
    expect(isWithinOpenHours(openMinute, closeMinute, 10 * 60)).toBe(true);
    expect(isWithinOpenHours(openMinute, closeMinute, 9 * 60 + 59)).toBe(false);
    expect(isWithinOpenHours(openMinute, closeMinute, 23 * 60)).toBe(false);
  });

  it("handles overnight hours 18:00-02:00", () => {
    const { openMinute, closeMinute } = parseOpenHours("18:00-02:00");
    expect(isWithinOpenHours(openMinute, closeMinute, 22 * 60)).toBe(true);
    expect(isWithinOpenHours(openMinute, closeMinute, 1 * 60)).toBe(true);
    expect(isWithinOpenHours(openMinute, closeMinute, 3 * 60)).toBe(false);
    expect(isWithinOpenHours(openMinute, closeMinute, 12 * 60)).toBe(false);
  });
});

describe("Order Simulator", () => {
  it("progresses through all 5 stages and respects cancel cutoff", () => {
    const placed = new Date("2026-01-01T10:00:00Z");
    expect(statusAt(placed, null, new Date("2026-01-01T10:00:10Z"), 1)).toBe("PLACED");
    expect(statusAt(placed, null, new Date("2026-01-01T10:00:45Z"), 1)).toBe("ACCEPTED");
    expect(statusAt(placed, null, new Date("2026-01-01T10:02:00Z"), 1)).toBe("PREPARING");
    expect(statusAt(placed, null, new Date("2026-01-01T10:06:00Z"), 1)).toBe("OUT_FOR_DELIVERY");
    expect(statusAt(placed, null, new Date("2026-01-01T10:15:00Z"), 1)).toBe("DELIVERED");
    expect(isCancellable("PLACED")).toBe(true);
    expect(isCancellable("ACCEPTED")).toBe(true);
    expect(isCancellable("PREPARING")).toBe(false);
    expect(statusAt(placed, new Date("2026-01-01T10:00:20Z"), new Date("2026-01-01T10:15:00Z"), 1)).toBe("CANCELLED");
  });
});

describe("Genie Yes-Gate", () => {
  it("accepts only explicit yes phrases", () => {
    expect(isExplicitYes("yes")).toBe(true);
    expect(isExplicitYes("  Haan kar do! ")).toBe(true);
    expect(isExplicitYes("yes but make it two")).toBe(false);
    expect(isExplicitYes("maybe")).toBe(false);
  });

  it("exposes place_order only when previous turn had a confirmation_id", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const parts = [
      {
        toolName: "preview_order",
        result: { structuredContent: { confirmation_id: id } },
      },
    ];
    expect(
      shouldExposePlaceOrder({
        latestUserMessage: "yes",
        previousAssistantParts: parts,
      })
    ).toEqual({ expose: true, confirmationId: id });
    expect(
      shouldExposePlaceOrder({
        latestUserMessage: "yes but add coke",
        previousAssistantParts: parts,
      })
    ).toEqual({ expose: false, confirmationId: null });
    expect(
      shouldExposePlaceOrder({
        latestUserMessage: "yes",
        previousAssistantParts: [],
      })
    ).toEqual({ expose: false, confirmationId: null });
  });

  it("uses the LAST preview_order or place_order confirmation_id in the previous turn", () => {
    const first = "11111111-1111-4111-8111-111111111111";
    const second = "22222222-2222-4222-8222-222222222222";
    const parts = [
      {
        toolName: "preview_order",
        result: { structuredContent: { confirmation_id: first } },
      },
      {
        toolName: "place_order",
        result: {
          content: [{ type: "text", text: `HIGH_VALUE_CONFIRMATION_REQUIRED confirmation_id=${second}` }],
          isError: true,
        },
      },
    ];
    expect(
      shouldExposePlaceOrder({
        latestUserMessage: "yes",
        previousAssistantParts: parts,
      })
    ).toEqual({ expose: true, confirmationId: second });

    // If the LAST call was a successful place_order (no confirmation_id), do not reuse the earlier preview_order id
    const afterPlaced = [
      {
        toolName: "preview_order",
        result: { structuredContent: { confirmation_id: first } },
      },
      {
        toolName: "place_order",
        result: { structuredContent: { order_id: "33333333-3333-4333-8333-333333333333", status: "PLACED" } },
      },
    ];
    expect(
      shouldExposePlaceOrder({
        latestUserMessage: "yes",
        previousAssistantParts: afterPlaced,
      })
    ).toEqual({ expose: false, confirmationId: null });
  });
});
