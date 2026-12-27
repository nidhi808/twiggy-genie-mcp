import { z } from "zod";
import { requireSession } from "@/server/services/auth";
import { getProfile, updateProfile } from "@/server/services/profile";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().max(80).nullable().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(3).max(200).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  budget: z.number().positive().optional(),
});

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const profile = await getProfile(userId);
    return Response.json({ profile });
  } catch (err) {
    return toHttpResponse(err);
  }
}

export async function PUT(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const body = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid profile update.", {
        issues: parsed.error.issues,
      });
    }
    const profile = await updateProfile(userId, parsed.data);
    return Response.json({ profile });
  } catch (err) {
    return toHttpResponse(err);
  }
}
