import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HarvestMate | Composite Rewards Watchlist",
  description: "Discover reward-enabled Montra Composites, inspect their assets, and run read-only harvest preflight checks on Elysium.",
  applicationName: "HarvestMate",
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: "HarvestMate",
    description: "Find reward-enabled Composites and inspect their harvest paths on Elysium.",
    type: "website"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f7fb"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}