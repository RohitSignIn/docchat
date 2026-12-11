/** Public site facts used by metadata, robots, sitemap and share images. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://docchat.bhagwansingh.dev"
).replace(/\/$/, "");

export const SITE_NAME = "DocChat";
export const SITE_TAGLINE = "Chat with your documents";
export const SITE_DESCRIPTION =
  "Upload PDFs, Word files and notes, then ask questions in plain language. Every answer comes only from your documents and cites the exact passage, and if the answer isn't there, DocChat says so.";

/** The sparkle mark from the logo, on a 64×64 grid. */
export const MARK_PATH =
  "M32 13l4.6 13.4L50 31l-13.4 4.6L32 49l-4.6-13.4L14 31l13.4-4.6L32 13Z";
