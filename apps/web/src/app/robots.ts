import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Public pages may be indexed; the API and one-time reset links may not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/signup"],
      disallow: ["/api/", "/reset-password"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
