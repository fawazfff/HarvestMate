import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HarvestMate | Composite Reward Inspector",
  description: "Inspect Montra Composites, understand reward-enabled assets, and run read-only harvest preflight checks on Elysium.",
  applicationName: "HarvestMate",
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: "HarvestMate",
    description: "A clearer way to inspect and preflight rewards inside Montra Composites.",
    type: "website"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f1e6"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}