import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  APP_BASE_URL: z.string().optional(),
  MOCK_MODE: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const message = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join(", ");
  throw new Error(`Invalid environment variables: ${message}`);
}

const data = parsed.data;

export const env = {
  DATABASE_URL: data.DATABASE_URL,
  databaseUrl: data.DATABASE_URL,
  googleMapsApiKey: data.GOOGLE_MAPS_API_KEY,
  appBaseUrl: data.APP_BASE_URL ?? "http://localhost:3000",
  mockMode: data.MOCK_MODE === "true" || data.MOCK_MODE === "1",
};
