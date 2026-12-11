import { ImageResponse } from "next/og";
import { MARK_PATH } from "@/lib/site";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iOS: the logo mark on a full-bleed gradient (iOS rounds the corners). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #6366f1, #7c3aed)",
        }}
      >
        <svg width="120" height="120" viewBox="0 0 64 64">
          <path d={MARK_PATH} fill="#fff" />
          <circle cx="47" cy="17" r="3.2" fill="#fff" fillOpacity="0.85" />
        </svg>
      </div>
    ),
    size,
  );
}
