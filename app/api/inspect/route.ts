import { NextRequest, NextResponse } from "next/server";
import {
  createPublicClient,
  formatUnits,
  fallback,
  http,
  isAddress,
  parseAbi,
  type Address
} from "viem";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIMARY_RPC_URL = "https://rpc.elysium.kinetiq.xyz";
const FALLBACK_RPC_URL = "https://montralaunch.com/api/rpc";
const ZERO_SIMULATOR = "0x0000000000000000000000000000000000000001" as Address;

const elysium = {
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [PRIMARY_RPC_URL, FALLBACK_RPC_URL] } }
} as const;

const client = createPublicClient({
  chain: elysium,
  transport: fallback([
    http(PRIMARY_RPC_URL, { timeout: 12_000, retryCount: 0 }),
    http(FALLBACK_RPC_URL, { timeout: 12_000, retryCount: 0 })
  ], { rank: false })
});

const compositeAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function assets() view returns (address[])",
  "function claimMask() view returns (uint256)",
  "function harvest(uint256 mask)"
]);

const erc20Abi = parseAbi([
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address account) view returns (uint256)"
]);

function extractAddress(value: unknown): Address | null {
  if (typeof value !== "string") return null;
  const match = value.match(/0x[a-fA-F0-9]{40}/);
  if (!match || !isAddress(match[0], { strict: false })) return null;
  return match[0] as Address;
}

function explainError(error: unknown) {
  if (error && typeof error === "object") {
    const object = error as {
      name?: string;
      shortMessage?: string;
      details?: string;
      message?: string;
      url?: string;
      status?: number;
      cause?: unknown;
    };
    const cause = object.cause && typeof object.cause === "object"
      ? String((object.cause as { message?: string; name?: string }).message || (object.cause as { name?: string }).name || "")
      : String(object.cause || "");
    const parts = [
      object.shortMessage,
      object.details,
      object.status ? `HTTP ${object.status}` : "",
      object.url,
      cause,
      object.message
    ].filter(Boolean);
    if (parts.length) return parts.join(" | ").split("\n")[0].slice(0, 260);
  }
  return "The RPC simulation reverted or could not complete.";
}

async function readAsset(address: Address, composite: Address, index: number, rewardEnabled: boolean) {
  const [symbolResult, decimalsResult, balanceResult] = await Promise.allSettled([
    client.readContract({ address, abi: erc20Abi, functionName: "symbol" }),
    client.readContract({ address, abi: erc20Abi, functionName: "decimals" }),
    client.readContract({ address, abi: erc20Abi, functionName: "balanceOf", args: [composite] })
  ]);

  const symbol = symbolResult.status === "fulfilled" ? symbolResult.value : null;
  const decimals = decimalsResult.status === "fulfilled" ? Number(decimalsResult.value) : null;
  const balanceRaw = balanceResult.status === "fulfilled" ? balanceResult.value.toString() : null;
  const balanceFormatted = balanceResult.status === "fulfilled" && decimals !== null
    ? formatUnits(balanceResult.value, decimals)
    : null;

  return { address, symbol, decimals, balanceRaw, balanceFormatted, rewardEnabled, index };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = body?.action === "simulate" ? "simulate" : "inspect";
    const address = extractAddress(body?.address || body?.value);

    if (!address) {
      return NextResponse.json({ error: "Paste a valid Composite page link or 0x contract address." }, { status: 400 });
    }

    const chainId = await client.getChainId();
    if (chainId !== 99901) {
      return NextResponse.json({ error: "The configured RPC did not report Elysium chain ID 99901. No inspection was performed." }, { status: 502 });
    }

    const bytecode = await client.getCode({ address });
    if (!bytecode || bytecode === "0x") {
      return NextResponse.json({ error: "There is no contract code at this address on Elysium. Check that you pasted the Composite address, not a wallet address." }, { status: 404 });
    }

    const [name, symbol, decimals, totalSupply, assets, claimMask] = await Promise.all([
      client.readContract({ address, abi: compositeAbi, functionName: "name" }),
      client.readContract({ address, abi: compositeAbi, functionName: "symbol" }),
      client.readContract({ address, abi: compositeAbi, functionName: "decimals" }),
      client.readContract({ address, abi: compositeAbi, functionName: "totalSupply" }),
      client.readContract({ address, abi: compositeAbi, functionName: "assets" }),
      client.readContract({ address, abi: compositeAbi, functionName: "claimMask" })
    ]);

    if (assets.length === 0 || assets.length > 16) {
      return NextResponse.json({ error: "The contract returned an invalid Composite asset list." }, { status: 422 });
    }

    const assetRows = await Promise.all(assets.map(async (asset, index) => {
      const rewardEnabled = (claimMask & (1n << BigInt(index))) !== 0n;
      return readAsset(asset, address, index, rewardEnabled);
    }));

    const rewardLegs = assetRows.filter((asset) => asset.rewardEnabled);
    let simulation: {
      aggregate: { status: "passed" | "failed" | "skipped"; reason?: string };
      legs: Array<{ index: number; assetAddress: string; status: "passed" | "failed"; reason?: string }>;
      simulatedAt: string;
      note: string;
    } | undefined;

    if (action === "simulate") {
      if (rewardLegs.length === 0) {
        simulation = {
          aggregate: { status: "skipped" },
          legs: [],
          simulatedAt: new Date().toISOString(),
          note: "No reward-enabled legs are marked in this Composite."
        };
      } else {
        const legs = await Promise.all(rewardLegs.map(async (asset) => {
          const bit = 1n << BigInt(asset.index);
          try {
            await client.simulateContract({
              account: ZERO_SIMULATOR,
              address,
              abi: compositeAbi,
              functionName: "harvest",
              args: [bit]
            });
            return { index: asset.index, assetAddress: asset.address, status: "passed" as const };
          } catch (error) {
            return { index: asset.index, assetAddress: asset.address, status: "failed" as const, reason: explainError(error) };
          }
        }));

        let aggregate: { status: "passed" | "failed"; reason?: string };
        try {
          await client.simulateContract({
            account: ZERO_SIMULATOR,
            address,
            abi: compositeAbi,
            functionName: "harvest",
            args: [claimMask]
          });
          aggregate = { status: "passed" };
        } catch (error) {
          aggregate = { status: "failed", reason: explainError(error) };
        }

        simulation = {
          aggregate,
          legs,
          simulatedAt: new Date().toISOString(),
          note: "Read-only eth_call simulation. A pass means the call did not revert at simulation time; it does not prove rewards are owed or guarantee a later transaction."
        };
      }
    }

    return NextResponse.json({
      address,
      network: "Elysium",
      chainId,
      name,
      symbol,
      decimals: Number(decimals),
      totalSupply: totalSupply.toString(),
      totalSupplyFormatted: formatUnits(totalSupply, Number(decimals)),
      claimMask: claimMask.toString(),
      rewardLegCount: rewardLegs.length,
      assets: assetRows,
      inspectedAt: new Date().toISOString(),
      simulation,
      verification: "Composite-compatible contract interface read on Elysium. This version does not attest factory provenance."
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("HarvestMate inspection error", error);
    return NextResponse.json({
      error: explainError(error) + " Confirm the link is a Montra Composite and try again."
    }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  const value = request.nextUrl.searchParams.get("value") || request.nextUrl.searchParams.get("address") || "";
  const action = request.nextUrl.searchParams.get("action") === "simulate" ? "simulate" : "inspect";
  const body = new NextRequest(request.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value, action })
  });
  return POST(body);
}
