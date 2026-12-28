import { NextRequest, NextResponse } from "next/server";
import type { Address } from "viem";
import {
  assertElysium,
  client,
  compositeAbi,
  fetchHarvestActivity,
  fetchMarketInfo,
  inspectComposite,
  recentHarvests
} from "@/lib/chain";
import { createRateLimiter, extractCompositeAddress } from "@/lib/harvestmate.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ZERO_SIMULATOR = "0x0000000000000000000000000000000000000001" as Address;
const allowRequest = createRateLimiter({ limit: 90, windowMs: 60_000 });

type CacheEntry = { at: number; body: unknown };
const inspectCache = new Map<string, CacheEntry>();
const historyCache = new Map<string, CacheEntry>();
const INSPECT_CACHE_MS = 20_000;
const HISTORY_CACHE_MS = 5 * 60_000;

function clientKey(request: NextRequest) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function explainError(error: unknown) {
  if (error && typeof error === "object") {
    const object = error as { shortMessage?: string; details?: string };
    const message = object.shortMessage || object.details;
    if (message) return message.split("\n")[0].slice(0, 220);
  }
  return "The RPC call reverted or could not complete.";
}

async function handle(value: unknown, action: string) {
  const address = extractCompositeAddress(value) as Address | null;
  if (!address) {
    return NextResponse.json(
      { error: "Paste a valid Montra Composite page link or a single 0x contract address." },
      { status: 400 }
    );
  }

  const chainId = await assertElysium();

  if (action === "history") {
    const cached = historyCache.get(address.toLowerCase());
    if (cached && Date.now() - cached.at < HISTORY_CACHE_MS) {
      return NextResponse.json(cached.body, {
        headers: { "Cache-Control": "public, max-age=60" }
      });
    }
    const activity = await fetchHarvestActivity(address);
    const history = activity
      ? { records: activity, source: "montra-activity", fromBlock: null, toBlock: null }
      : { ...(await recentHarvests(address)), source: "event-logs" };
    const body = { address, chainId, ...history, checkedAt: new Date().toISOString() };
    historyCache.set(address.toLowerCase(), { at: Date.now(), body });
    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, max-age=60" }
    });
  }

  if (action === "inspect") {
    const cached = inspectCache.get(address.toLowerCase());
    if (cached && Date.now() - cached.at < INSPECT_CACHE_MS) {
      return NextResponse.json(cached.body, {
        headers: { "Cache-Control": "public, max-age=15" }
      });
    }
  }

  const inspection = await inspectComposite(address);
  if (!inspection) {
    return NextResponse.json(
      {
        error:
          "There is no contract code at this address on Elysium. Check that you pasted the Composite address, not a wallet address."
      },
      { status: 404 }
    );
  }

  let simulation:
    | {
        aggregate: { status: "passed" | "failed" | "skipped"; reason?: string };
        legs: Array<{
          index: number;
          assetAddress: string;
          status: "passed" | "failed";
          reason?: string;
        }>;
        gasUnits: string | null;
        simulatedAt: string;
        note: string;
      }
    | undefined;

  if (action === "simulate") {
    const claimMask = BigInt(inspection.claimMask);
    const rewardLegs = inspection.assets.filter((asset) => asset.rewardEnabled);
    if (rewardLegs.length === 0) {
      simulation = {
        aggregate: { status: "skipped" },
        legs: [],
        gasUnits: null,
        simulatedAt: new Date().toISOString(),
        note: "No reward-enabled legs are marked in this Composite."
      };
    } else {
      const legs = await Promise.all(
        rewardLegs.map(async (asset) => {
          try {
            await client.simulateContract({
              account: ZERO_SIMULATOR,
              address,
              abi: compositeAbi,
              functionName: "harvest",
              args: [1n << BigInt(asset.index)]
            });
            return {
              index: asset.index,
              assetAddress: asset.address,
              status: "passed" as const
            };
          } catch (error) {
            return {
              index: asset.index,
              assetAddress: asset.address,
              status: "failed" as const,
              reason: explainError(error)
            };
          }
        })
      );

      let aggregate: { status: "passed" | "failed"; reason?: string };
      let gasUnits: string | null = null;
      try {
        await client.simulateContract({
          account: ZERO_SIMULATOR,
          address,
          abi: compositeAbi,
          functionName: "harvest",
          args: [claimMask]
        });
        aggregate = { status: "passed" };
        gasUnits = await client
          .estimateContractGas({
            account: ZERO_SIMULATOR,
            address,
            abi: compositeAbi,
            functionName: "harvest",
            args: [claimMask]
          })
          .then((gas) => gas.toString())
          .catch(() => null);
      } catch (error) {
        aggregate = { status: "failed", reason: explainError(error) };
      }

      simulation = {
        aggregate,
        legs,
        gasUnits,
        simulatedAt: new Date().toISOString(),
        note: "Read-only eth_call simulation. A pass means the call did not revert at simulation time; it does not prove rewards are owed or guarantee a later transaction."
      };
    }
  }

  const market = await fetchMarketInfo(address);
  const body = {
    ...inspection,
    market,
    network: "Elysium",
    chainId,
    inspectedAt: new Date().toISOString(),
    simulation,
    verification:
      inspection.factoryVerified === true
        ? "Verified: Montra's CompositeFactory confirms this address is one of its Composites."
        : inspection.factoryVerified === false
          ? "Warning: Montra's CompositeFactory does not recognise this address. It exposes a Composite-like interface, but names prove nothing, so check the address before trusting it."
          : "Composite-compatible contract interface read on Elysium. Factory provenance could not be checked this time."
  };

  if (action === "inspect") {
    inspectCache.set(address.toLowerCase(), { at: Date.now(), body });
  }
  return NextResponse.json(body, {
    headers: { "Cache-Control": action === "inspect" ? "public, max-age=15" : "no-store" }
  });
}

function parseAction(raw: unknown) {
  return raw === "simulate" || raw === "history" ? raw : "inspect";
}

export async function POST(request: NextRequest) {
  if (!allowRequest(clientKey(request))) {
    return NextResponse.json(
      { error: "Too many requests. Wait a minute and try again." },
      { status: 429 }
    );
  }
  try {
    const body = await request.json().catch(() => ({}));
    return await handle(body?.address || body?.value, parseAction(body?.action));
  } catch (error) {
    console.error("HarvestMate inspection error", error);
    return NextResponse.json(
      { error: explainError(error) + " Confirm the link is a Montra Composite and try again." },
      { status: 502 }
    );
  }
}

export async function GET(request: NextRequest) {
  if (!allowRequest(clientKey(request))) {
    return NextResponse.json(
      { error: "Too many requests. Wait a minute and try again." },
      { status: 429 }
    );
  }
  try {
    const value =
      request.nextUrl.searchParams.get("value") ||
      request.nextUrl.searchParams.get("address") ||
      "";
    return await handle(value, parseAction(request.nextUrl.searchParams.get("action")));
  } catch (error) {
    console.error("HarvestMate inspection error", error);
    return NextResponse.json(
      { error: explainError(error) + " Confirm the link is a Montra Composite and try again." },
      { status: 502 }
    );
  }
}
