import { NextResponse } from "next/server";
import { createRateLimiter } from "@/lib/harvestmate.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_MS = 300_000;
let cache: { at: number; body: unknown } | null = null;
const allow = createRateLimiter({ limit: 60, windowMs: 60_000 });

type MontraAsset = {
  address: string;
  symbol: string;
  name: string | null;
  imageUrl: string | null;
  rewardAsset: string | null;
};

export async function GET(request: Request) {
  const key = request.headers.get("x-forwarded-for") || "local";
  if (!allow(key)) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return NextResponse.json(cache.body);
  }
  try {
    const response = await fetch("https://api.montramarkets.xyz/api/composites/assets", {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) throw new Error("Montra assets API returned " + response.status);
    const json = (await response.json()) as { assets?: MontraAsset[] };
    const assets = (json.assets || []).map((a) => ({
      address: a.address,
      symbol: a.symbol,
      name: a.name,
      imageUrl: a.imageUrl,
      rewardAsset: a.rewardAsset
    }));
    const byAddress = new Map(assets.map((a) => [a.address.toLowerCase(), a.symbol]));
    const body = {
      checkedAt: new Date().toISOString(),
      assets: assets.map((a) => ({
        ...a,
        paysRewards: Boolean(a.rewardAsset),
        rewardSymbol: a.rewardAsset
          ? byAddress.get(a.rewardAsset.toLowerCase()) || null
          : null
      }))
    };
    cache = { at: Date.now(), body };
    return NextResponse.json(body);
  } catch {
    return NextResponse.json(
      { error: "Could not load Montra's asset list right now. Try again in a moment." },
      { status: 502 }
    );
  }
}
