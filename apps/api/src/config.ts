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
  // Images in documents (charts, scans, screenshots) are turned into text with the vision model.
  IMAGE_TEXT: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  OPENAI_VISION_MODEL: z.string().default("gpt-4.1-mini"),
  // Distinct images read per document; caps cost and processing time.
  MAX_IMAGES_PER_DOC: z.coerce.number().int().min(0).default(20),
  // Public URL of the web app: used in reset links and the Google redirect. Never taken from request headers.
  APP_URL: z.string().url().default("http://localhost:3000"),
  // Optional: password-reset email via Resend (https://resend.com). Without it, local runs log the link.
  RESEND_API_KEY: z.string().optional().default(""),
  MAIL_FROM: z.string().optional().default(""),
  // Optional: "Continue with Google". Both needed, or the button is hidden.
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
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
