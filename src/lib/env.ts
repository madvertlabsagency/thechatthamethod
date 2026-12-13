import "server-only";
import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const serverSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),

  AI_PROVIDER: z.enum(["anthropic", "none"]).default("none"),
  AI_PROVIDER_API_KEY: z.string().optional(),
  AI_CHAT_MODEL: z.string().default("claude-haiku-5-5"),
  AI_REASONING_MODEL: z.string().default("claude-opus-5-5"),
  AI_EXTRACTION_MODEL: z.string().default("claude-haiku-5-5"),

  AI_EMBEDDING_PROVIDER: z.enum(["openai", "voyage", "none"]).default("none"),
  AI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  AI_EMBEDDING_API_KEY: z.string().optional(),
  AI_EMBEDDING_BASE_URL: z.string().url().optional(),
  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().default(1024),

  VOICE_PROVIDER: z.enum(["browser", "none"]).default("browser"),
  VOICE_PROVIDER_API_KEY: z.string().optional(),
  AUTHORIZED_VOICE_ID: z.string().optional(),

  SHOPIFY_CLIENT_ID: z.string().optional(),
  SHOPIFY_CLIENT_SECRET: z.string().optional(),
  SHOPIFY_APP_URL: z.string().optional(),
  SHOPIFY_API_VERSION: z.string().optional(),

  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v26.0"),
  EMAIL_PROVIDER: z.enum(["klaviyo", "resend"]).default("klaviyo"),
  KLAVIYO_PRIVATE_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  CREDENTIAL_ENCRYPTION_KEY: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  MONTHLY_AI_BUDGET_USD: z.coerce.number().nonnegative().default(20),

  ENABLE_PUBLIC_SIGNUP: bool,
  ENABLE_VOICE: bool,
  ENABLE_SHOPIFY: bool,
  ENABLE_MENTOR_BRANDING: bool,
  ENABLE_AUTHORIZED_CUSTOM_VOICE: bool,
  ENABLE_PUBLIC_BILLING: bool,
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

/** Validated server environment. Throws a readable error listing missing/invalid variables. */
export function env(): ServerEnv {
  if (cached) return cached;
  // Accept Shopify's own names for the app credentials as aliases.
  const raw = { ...process.env };
  raw.SHOPIFY_CLIENT_ID ||= raw.SHOPIFY_API_KEY;
  raw.SHOPIFY_CLIENT_SECRET ||= raw.SHOPIFY_API_SECRET;
  const parsed = serverSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}\nSee .env.example.`);
  }
  const e = parsed.data;
  // Optional features stay disabled until correctly configured.
  if (e.AI_PROVIDER !== "none" && !e.AI_PROVIDER_API_KEY) e.AI_PROVIDER = "none";
  if (e.AI_EMBEDDING_PROVIDER !== "none" && !e.AI_EMBEDDING_API_KEY) e.AI_EMBEDDING_PROVIDER = "none";
  if (e.ENABLE_SHOPIFY && !(e.SHOPIFY_CLIENT_ID && e.SHOPIFY_CLIENT_SECRET)) e.ENABLE_SHOPIFY = false;
  if (e.ENABLE_AUTHORIZED_CUSTOM_VOICE && !(e.VOICE_PROVIDER_API_KEY && e.AUTHORIZED_VOICE_ID)) e.ENABLE_AUTHORIZED_CUSTOM_VOICE = false;
  e.ENABLE_PUBLIC_BILLING = false; // billing is not activated in this phase, by design
  cached = e;
  return e;
}

export function aiConfigured() {
  return env().AI_PROVIDER !== "none";
}
export function embeddingsConfigured() {
  return env().AI_EMBEDDING_PROVIDER !== "none";
}
