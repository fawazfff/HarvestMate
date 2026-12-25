import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://harvestmate.vercel.app"),
  title: "HarvestMate | Montra Composite Rewards Catalogue",
  description:
    "Browse every Montra Composite on Elysium, see which tokens have reward collection enabled, inspect what one share holds, simulate the harvest, and submit it with explicit wallet approval.",
  applicationName: "HarvestMate",
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: "HarvestMate",
    description:
      "See what your Composite can earn: live reward catalogue, factory-verified inspection, harvest preflight and wallet-approved harvests on Elysium.",
    type: "website",
    url: "https://harvestmate.vercel.app"
  },
  twitter: {
    card: "summary_large_image",
    title: "HarvestMate",
    description:
      "See what your Montra Composite can earn. Live reward catalogue and harvest preflight on Elysium."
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
