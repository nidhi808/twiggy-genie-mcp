import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters"),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional().default(""),
  LLM_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),
  APP_URL: z.string().optional().default("http://localhost:3000"),
  SIM_SPEED: z.coerce.number().positive().optional().default(1),
  FORCE_NOW: z.string().optional().default(""),
  NODE_ENV: z.string().optional().default("development"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export function resetEnvCache(): void {
  cached = null;
}
