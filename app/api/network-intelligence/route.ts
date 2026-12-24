import { NextResponse } from "next/server";
import { createPublicClient, http, toFunctionSelector } from "viem";
import { ARB_GAS_INFO, ARB_SYS, assertElysiumChainId, decodeUint256Words, formatWei } from "@/lib/elysium-precompiles.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RPC_URL = "https://rpc.elysium.kinetiq.xyz";
const client = createPublicClient({ transport: http(RPC_URL, { timeout: 8_000, retryCount: 0 }) });
const GAS_SELECTOR = toFunctionSelector("getPricesInWei()");
const BLOCK_SELECTOR = toFunctionSelector("arbBlockNumber()");

export async function GET() {
  const checkedAt = new Date().toISOString();
  try {
    const chainId = await client.getChainId();
    assertElysiumChainId(chainId);

    const [gasCall, blockCall] = await Promise.all([
      client.call({ to: ARB_GAS_INFO, data: GAS_SELECTOR }),
      client.call({ to: ARB_SYS, data: BLOCK_SELECTOR })
    ]);
    if (!gasCall.data || !blockCall.data) {
      throw new Error("An Elysium precompile returned empty data.");
    }

    const [perL2TxWei, l1CalldataWeiPerByte, storageAllocationWei, baseGasWei, congestionWei, totalGasWei] =
      decodeUint256Words(gasCall.data, 6);
    const [arbBlockNumber] = decodeUint256Words(blockCall.data, 1);

    return NextResponse.json({
      status: "verified",
      network: "Elysium",
      chainId,
      source: "ArbGasInfo + ArbSys precompiles",
      arbBlockNumber: arbBlockNumber.toString(),
      gas: {
        perL2TxWei: perL2TxWei.toString(),
        l1CalldataWeiPerByte: l1CalldataWeiPerByte.toString(),
        storageAllocationWei: storageAllocationWei.toString(),
        baseGasWei: baseGasWei.toString(),
        congestionWei: congestionWei.toString(),
        totalGasWei: totalGasWei.toString(),
        l1CalldataHypePerByte: formatWei(l1CalldataWeiPerByte, 9),
        baseGasHype: formatWei(baseGasWei, 9),
        congestionHype: formatWei(congestionWei, 9),
        totalGasHype: formatWei(totalGasWei, 9),
        congestionActive: congestionWei > 0n
      },
      checkedAt
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Elysium precompile check failed.";
    console.error("HarvestMate network intelligence error", message);
    return NextResponse.json({
      status: "unavailable",
      network: "Elysium",
      checkedAt,
      error: message
    }, { status: 502, headers: { "Cache-Control": "no-store, max-age=0" } });
  }
}
