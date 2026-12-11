import { ImageResponse } from "next/og";
import { MARK_PATH, SITE_NAME, SITE_TAGLINE } from "@/lib/site";

export const alt = `${SITE_NAME}: ${SITE_TAGLINE}, with a source for every answer`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Link-preview card for WhatsApp, Slack, LinkedIn, X and search results. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px 96px",
          background:
            "radial-gradient(circle at 85% 10%, #e0e7ff 0%, #f5f5f4 55%)",
          color: "#1c1917",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "linear-gradient(135deg, #6366f1, #7c3aed)",
            }}
          >
            <svg width="64" height="64" viewBox="0 0 64 64">
              <path d={MARK_PATH} fill="#fff" />
              <circle cx="47" cy="17" r="3.2" fill="#fff" fillOpacity="0.85" />
            </svg>
          </div>
          <div style={{ fontSize: 56, fontWeight: 700 }}>{SITE_NAME}</div>
        </div>
        <div
          style={{
            marginTop: 48,
            fontSize: 72,
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: -2,
            maxWidth: 900,
          }}
        >
          {`${SITE_TAGLINE}.`}
        </div>
        <div
          style={{ marginTop: 24, fontSize: 34, color: "#57534e", maxWidth: 950 }}
        >
          {"Answers come only from your files, with the exact passage cited. If it isn't there, DocChat says so."}
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 48 }}>
          {["PDF", "Word", "Text & Markdown", "Cited sources"].map((t) => (
            <div
              key={t}
              style={{
                padding: "10px 22px",
                borderRadius: 999,
                background: "#eef2ff",
                color: "#4338ca",
                fontSize: 26,
                fontWeight: 600,
              }}
            >
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
