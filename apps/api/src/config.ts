import { z } from "zod";

const Env = z.object({
  // Not PORT: on single-service hosts PORT belongs to the Next.js server in front of us.
  API_PORT: z.coerce.number().default(4000),
  NODE_ENV: z.string().default("development"),
  // Empty => embedded PGlite (file-backed) for zero-setup local runs.
  DATABASE_URL: z.string().optional().default(""),
  PGLITE_DIR: z.string().default("./data/pglite"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 chars"),
  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required"),
  OPENAI_CHAT_MODEL: z.string().default("gpt-4.1-mini"),
  OPENAI_EMBED_MODEL: z.string().default("text-embedding-3-small"),
  MAX_UPLOAD_MB: z.coerce.number().default(20),
  // Minimum cosine similarity for the best chunk before we even ask the LLM.
  MIN_SIMILARITY: z.coerce.number().default(0.25),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment:\n" + parsed.error.issues.map((i) => ` - ${i.path.join(".")}: ${i.message}`).join("\n"));
  console.error("Copy apps/api/.env.example to apps/api/.env and fill it in.");
  process.exit(1);
}

export const config = parsed.data;
export const EMBED_DIM = 1536;
