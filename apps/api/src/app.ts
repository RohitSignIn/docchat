import express, { type NextFunction, type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import helmetImport from "helmet";
import { config } from "./config.js";
import { db, migrate } from "./db.js";
import { authRouter } from "./auth.js";
import { documentsRouter } from "./routes/documents.js";
import { chatRouter } from "./routes/chat.js";
import { HttpError } from "./ingest/pipeline.js";
import { providerErrorMessage } from "./llm.js";

await migrate();

// helmet is a dual CJS/ESM package; Vercel's compiler resolves its CJS typings, so unwrap either shape.
const helmet = ((helmetImport as any).default ?? helmetImport) as () => express.RequestHandler;

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({ ok: true, db: db.kind }));
app.use("/api/auth", authRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/chat", chatRouter);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  const provider = providerErrorMessage(err);
  if (provider) {
    console.error("[llm]", (err as Error).message);
    return res.status(503).json({ error: provider });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

// Vercel runs this module as a serverless function (default export); locally src/local.ts listens.
export default app;
