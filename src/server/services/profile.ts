import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { profiles, type Diet } from "@/server/db/schema";
import { AppError } from "@/server/lib/errors";
import { paiseToRupees, rupeesToPaise } from "@/server/lib/money";
import { CITY_CENTERS, VALID_CITIES, matchCity } from "@/server/services/geo";
import { normalizeAllergenList } from "@/server/services/guardrails";

export interface ProfileDTO {
  userId: string;
  name: string | null;
  diet: Diet;
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number; // rupees
  updatedAt: string;
}

export async function getProfileRow(userId: string) {
  const [row] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  if (!row) {
    throw new AppError("NOT_FOUND", "Profile not found.");
  }
  return row;
}

export async function getProfile(userId: string): Promise<ProfileDTO> {
  const row = await getProfileRow(userId);
  return {
    userId: row.userId,
    name: row.name,
    diet: row.diet,
    allergens: row.allergens,
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    budget: paiseToRupees(row.defaultBudgetPaise),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateProfile(
  userId: string,
  patch: {
    name?: string | null;
    diet?: Diet;
    allergens?: string[];
    city?: string;
    address?: string;
    lat?: number;
    lng?: number;
    budget?: number;
  }
): Promise<ProfileDTO> {
  const existing = await getProfileRow(userId);

  let city = existing.city;
  let lat = patch.lat ?? existing.lat;
  let lng = patch.lng ?? existing.lng;
  if (patch.city !== undefined) {
    const matched = matchCity(patch.city);
    if (!matched) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Unknown city. Valid cities: ${VALID_CITIES.join(", ")}.`,
        { validCities: VALID_CITIES }
      );
    }
    city = matched;
    if (patch.lat === undefined && patch.lng === undefined) {
      const center = CITY_CENTERS[matched];
      lat = center.lat;
      lng = center.lng;
    }
  }

  const allergens =
    patch.allergens !== undefined
      ? normalizeAllergenList(patch.allergens).allergens
      : existing.allergens;

  const [updated] = await db
    .update(profiles)
    .set({
      name: patch.name !== undefined ? (patch.name?.trim() || null) : existing.name,
      diet: patch.diet ?? existing.diet,
      allergens,
      city,
      address: patch.address !== undefined ? patch.address.trim() : existing.address,
      lat,
      lng,
      defaultBudgetPaise:
        patch.budget !== undefined
          ? rupeesToPaise(patch.budget)
          : existing.defaultBudgetPaise,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId))
    .returning();

  if (!updated) {
    throw new AppError("NOT_FOUND", "Profile not found.");
  }

  return {
    userId: updated.userId,
    name: updated.name,
    diet: updated.diet,
    allergens: updated.allergens,
    city: updated.city,
    address: updated.address,
    lat: updated.lat,
    lng: updated.lng,
    budget: paiseToRupees(updated.defaultBudgetPaise),
    updatedAt: updated.updatedAt.toISOString(),
  };
}
