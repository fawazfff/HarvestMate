import { ImageResponse } from "next/og";

export const alt = "HarvestMate — see what your Montra Composite can earn";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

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
          padding: "72px",
          background: "linear-gradient(135deg, #f8faff 0%, #e3edff 100%)",
          color: "#101b35",
          fontFamily: "sans-serif"
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "30px",
            fontWeight: 800
          }}
        >
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              background: "#2868e8",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontSize: "30px"
            }}
          >
            H
          </div>
          harvestmate
        </div>
        <div
          style={{
            marginTop: "44px",
            fontSize: "84px",
            fontWeight: 800,
            lineHeight: 1.02,
            letterSpacing: "-2px"
          }}
        >
          See what your Composite can earn.
        </div>
        <div style={{ marginTop: "28px", fontSize: "32px", color: "#536582" }}>
          Live reward catalogue, factory-verified inspection and harvest preflight
          for Montra Composites on Elysium.
        </div>
      </div>
    ),
    size
  );
}
