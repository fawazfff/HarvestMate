import { NextResponse } from "next/server";
import type { Address } from "viem";
import {
  assertElysium,
  CATALOGUE_SEED,
  CATALOGUE_SEED_BLOCK,
  client,
  enrichCatalogueCard,
  fetchMontraCatalogue,
  readCatalogueEntry,
  scanFactoryCreations,
  type CatalogueEntry
} from "@/lib/chain";
import { compareCatalogueEntries } from "@/lib/harvestmate.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CACHE_MS = 60_000;
let cache: { at: number; body: unknown } | null = null;
let inflight: Promise<unknown> | null = null;

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>) {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    results.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return results;
}

async function buildCatalogue() {
  const chainId = await assertElysium();
  const latest = await client.getBlockNumber();

  let entries: CatalogueEntry[] = [];
  let source = "montra-api";
  try {
    // Montra's public API lists every Composite; each claim mask is then
    // verified live on Elysium before anything is shown as reward-enabled.
    const cards = await fetchMontraCatalogue();
    entries = (await inBatches(cards, 15, enrichCatalogueCard)).filter(
      (entry): entry is CatalogueEntry => entry !== null
    );
    if (entries.length === 0) throw new Error("No catalogue entries could be verified");
  } catch (error) {
    console.error("Montra catalogue API unavailable, using factory seed", error);
    source = "factory-seed";
    let discovered: Address[] = [];
    if (latest > CATALOGUE_SEED_BLOCK) {
      discovered = await scanFactoryCreations(CATALOGUE_SEED_BLOCK + 1n, latest).catch(
        () => []
      );
    }
    const addresses = [
      ...new Map(
        [...CATALOGUE_SEED, ...discovered].map((a) => [a.toLowerCase(), a])
      ).values()
    ];
    entries = (await inBatches(addresses, 15, readCatalogueEntry)).filter(
      (entry): entry is CatalogueEntry => entry !== null
    );
  }
  entries.sort(compareCatalogueEntries);

  return {
    chainId,
    source,
    checkedAt: new Date().toISOString(),
    blockNumber: latest.toString(),
    total: entries.length,
    rewardEnabled: entries.filter((entry) => entry.rewardLegCount > 0).length,
    composites: entries,
    note:
      source === "montra-api"
        ? "Listed from Montra's public Composite API (the same API the Composites site runs on), with every claim mask verified live on Elysium. A Composite counts as reward-enabled only when its onchain mask marks at least one asset."
        : "Montra's catalogue API was unavailable, so this list is seeded from CompositeFactory creations and extended by scanning factory logs, with every entry read live from Elysium."
  };
}

export async function GET() {
  try {
    if (cache && Date.now() - cache.at < CACHE_MS) {
      return NextResponse.json(cache.body, {
        headers: { "Cache-Control": "public, max-age=30" }
      });
    }
    if (!inflight) {
      inflight = buildCatalogue().finally(() => {
        inflight = null;
      });
    }
    const body = await inflight;
    cache = { at: Date.now(), body };
    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, max-age=30" }
    });
  } catch (error) {
    console.error("HarvestMate catalogue error", error);
    if (cache) {
      return NextResponse.json(cache.body, {
        headers: { "Cache-Control": "public, max-age=30" }
      });
    }
    return NextResponse.json(
      { error: "Could not read the Composite catalogue from Elysium right now." },
      { status: 502 }
    );
  }
}
