import {
  createPublicClient,
  fallback,
  formatUnits,
  http,
  parseAbi,
  parseAbiItem,
  type Address
} from "viem";
import { maskHasExtraBits, rewardLegIndexes } from "./harvestmate.mjs";

export const ELYSIUM_CHAIN_ID = 99901;

// Montra publishes its contract addresses at
// https://api.montramarkets.xyz/api/config (contracts.compositeFactory).
export const COMPOSITE_FACTORY = "0x8263e6da770ee872c48a57e934fc633f519205ab" as Address;
// Topic of the factory's CompositeCreated event, verified onchain:
// topics[1] is the Composite, topics[2] is its creator, and the first data
// word is the Composite's sequential id.
export const COMPOSITE_CREATED_TOPIC =
  "0xae755be133214e2adc54d9af78f6e3f28cad8c2a637a2008681016930cb887ea";
// Block the catalogue seed below was captured at. The catalogue route scans
// factory logs from here forward, so new Composites appear automatically.
export const CATALOGUE_SEED_BLOCK = 30893307n;

// Composites created by earlier factory versions plus the current factory's
// creations up to CATALOGUE_SEED_BLOCK, each verified with isComposite.
export const CATALOGUE_SEED: Address[] = [
  "0x78688be7f30a2c57614ea3ac62ad48bcc8c69806", // Bedrock
  "0x5a4e29bffc1475b61cde0034181edbfde1983ddd", // Meme Mania
  "0x6b248cc3b33f9ca98bfe64fa2f46e18379c0caa4", // Elon
  "0x78dcc3cd151357faf207bdc126bef46ef5d01df1", // Compute
  "0xc76051ec06d24f434d8cca2929c90af32fee3a66", // Megacap
  "0xa049b795a19bb28c856e8028711126f194501130",
  "0x20c675523a7b4df966af0d34808b0878bbbf0752",
  "0x5a0c6bdeaed0b67082ebc2f23ea7592c5df7a2ab",
  "0x5049c1e596bb630662ce3934ef6482caba7dfee9",
  "0x2382366419441f98ca82454aaf517c80586550ec",
  "0xf1c4a3c314e752dfb5873766c25a04071a5ccd2f",
  "0xd68a21dcba441627c317587321e9b5cbc760d373",
  "0xc982b03dcd8998c360ba469e76469efe36d8060b",
  "0xad59e8479be67f13a478e91a819aab95405e8236",
  "0x393880344f20cac1a6a90b9c2504e52fef45354a",
  "0x9671f16fdd4032480d3a5aeb3669aa9fa34707ee",
  "0x8488ebe10ab5f943064b03f1daa7ec9340f004cd",
  "0xec206b70f5fb33b74d2565ad1433cf94d6fb2de2",
  "0x5aa39d848e92c631aa00ee681abc7834136491ca",
  "0xdfbb9b6bf53803789697edbad129690d0a9fcf5b",
  "0xcf95ac56a43f225320991d9318f30c5248f4b2b5",
  "0x5ab022d3bdd2b6a3f289fd7cb08c272c66b8b85a",
  "0x178a167a272bec85e976f7e05707d7e7762b7f5a",
  "0x160505edfe52ca956190ab853b85a1bb8f96dda3",
  "0x512323f073e68f27888d1edb05337be8a63b2e07",
  "0x6eecb982fddbe425e1df04f716e2217366121a91",
  "0x845668cd65502f0fc4d64a076f6f62d731e060d9"
];

const RPC_URLS = [
  "https://rpc.elysium.kinetiq.xyz",
  "https://rpc.montramarkets.xyz",
  "https://montralaunch.com/api/rpc"
];

export const elysium = {
  id: ELYSIUM_CHAIN_ID,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: RPC_URLS } }
} as const;

export const client = createPublicClient({
  chain: elysium,
  transport: fallback(
    RPC_URLS.map((url) => http(url, { timeout: 8_000, retryCount: 0 })),
    { rank: false }
  )
});

export const compositeAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function assets() view returns (address[])",
  "function claimMask() view returns (uint256)",
  "function previewMint(uint256 shares) view returns (uint256[])",
  "function previewRedeem(uint256 shares) view returns (uint256[])",
  "function harvest(uint256 mask)"
]);

export const erc20Abi = parseAbi([
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address account) view returns (uint256)"
]);

export const factoryAbi = parseAbi([
  "function isComposite(address account) view returns (bool)"
]);

export const harvestedEvent = parseAbiItem("event Harvested(uint256 mask)");

export async function assertElysium() {
  const chainId = await client.getChainId();
  if (chainId !== ELYSIUM_CHAIN_ID) {
    throw new Error(
      "The configured RPC did not report Elysium chain ID 99901. No read was performed."
    );
  }
  return chainId;
}

export type AssetRow = {
  address: string;
  symbol: string | null;
  decimals: number | null;
  balanceRaw: string | null;
  balanceFormatted: string | null;
  rewardEnabled: boolean;
  index: number;
  perShareRaw: string | null;
  perShareFormatted: string | null;
};

async function readAsset(
  address: Address,
  composite: Address,
  index: number,
  rewardEnabled: boolean,
  perShare: bigint | undefined
): Promise<AssetRow> {
  const [symbolResult, decimalsResult, balanceResult] = await Promise.allSettled([
    client.readContract({ address, abi: erc20Abi, functionName: "symbol" }),
    client.readContract({ address, abi: erc20Abi, functionName: "decimals" }),
    client.readContract({
      address,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [composite]
    })
  ]);
  const symbol = symbolResult.status === "fulfilled" ? symbolResult.value : null;
  const decimals =
    decimalsResult.status === "fulfilled" ? Number(decimalsResult.value) : null;
  const balanceRaw =
    balanceResult.status === "fulfilled" ? balanceResult.value.toString() : null;
  const balanceFormatted =
    balanceResult.status === "fulfilled" && decimals !== null
      ? formatUnits(balanceResult.value, decimals)
      : null;
  return {
    address,
    symbol,
    decimals,
    balanceRaw,
    balanceFormatted,
    rewardEnabled,
    index,
    perShareRaw: perShare !== undefined ? perShare.toString() : null,
    perShareFormatted:
      perShare !== undefined && decimals !== null
        ? formatUnits(perShare, decimals)
        : null
  };
}

export async function inspectComposite(address: Address) {
  const bytecode = await client.getCode({ address });
  if (!bytecode || bytecode === "0x") return null;

  const [name, symbol, decimals, totalSupply, assets, claimMask, isComposite] =
    await Promise.all([
      client.readContract({ address, abi: compositeAbi, functionName: "name" }),
      client.readContract({ address, abi: compositeAbi, functionName: "symbol" }),
      client.readContract({ address, abi: compositeAbi, functionName: "decimals" }),
      client.readContract({ address, abi: compositeAbi, functionName: "totalSupply" }),
      client.readContract({ address, abi: compositeAbi, functionName: "assets" }),
      client.readContract({ address, abi: compositeAbi, functionName: "claimMask" }),
      client
        .readContract({
          address: COMPOSITE_FACTORY,
          abi: factoryAbi,
          functionName: "isComposite",
          args: [address]
        })
        .catch(() => null)
    ]);

  if (assets.length === 0 || assets.length > 16) {
    throw new Error("The contract returned an invalid Composite asset list.");
  }

  const oneShare = 10n ** BigInt(Number(decimals));
  const [redeemPreview, mintPreview] = await Promise.all([
    client
      .readContract({
        address,
        abi: compositeAbi,
        functionName: "previewRedeem",
        args: [oneShare]
      })
      .catch(() => undefined),
    client
      .readContract({
        address,
        abi: compositeAbi,
        functionName: "previewMint",
        args: [oneShare]
      })
      .catch(() => undefined)
  ]);

  const legIndexes = rewardLegIndexes(claimMask, assets.length);
  const assetRows = await Promise.all(
    assets.map((asset, index) =>
      readAsset(asset, address, index, legIndexes.includes(index), redeemPreview?.[index])
    )
  );

  return {
    address,
    name,
    symbol,
    decimals: Number(decimals),
    totalSupply: totalSupply.toString(),
    totalSupplyFormatted: formatUnits(totalSupply, Number(decimals)),
    claimMask: claimMask.toString(),
    claimMaskHex: "0x" + claimMask.toString(16),
    rewardLegCount: legIndexes.length,
    maskHasExtraBits: maskHasExtraBits(claimMask, assets.length),
    factoryVerified: isComposite,
    assets: assetRows,
    mintPreviewPerShare:
      mintPreview?.map((amount, index) => ({
        index,
        amountRaw: amount.toString(),
        amountFormatted:
          assetRows[index]?.decimals !== null && assetRows[index]?.decimals !== undefined
            ? formatUnits(amount, assetRows[index].decimals as number)
            : null
      })) ?? null
  };
}

export type CatalogueEntry = {
  address: string;
  name: string;
  symbol: string;
  assetCount: number;
  claimMask: string;
  rewardLegCount: number;
  rewardSymbols: string[];
  imageUrl: string | null;
  rewardTokens: Array<{ symbol: string; imageUrl: string | null }>;
  totalSupply: string;
  totalSupplyFormatted: string;
  holders: number | null;
  heldUsd: number | null;
  valuePerShareUsd: number | null;
  strandedCount: number;
  strandedSymbols: string[];
  rewardsInsideUsd: number;
  nameShared: boolean;
};

export async function readCatalogueEntry(address: Address): Promise<CatalogueEntry | null> {
  try {
    const [name, symbol, decimals, totalSupply, assets, claimMask] = await Promise.all([
      client.readContract({ address, abi: compositeAbi, functionName: "name" }),
      client.readContract({ address, abi: compositeAbi, functionName: "symbol" }),
      client.readContract({ address, abi: compositeAbi, functionName: "decimals" }),
      client.readContract({ address, abi: compositeAbi, functionName: "totalSupply" }),
      client.readContract({ address, abi: compositeAbi, functionName: "assets" }),
      client.readContract({ address, abi: compositeAbi, functionName: "claimMask" })
    ]);
    const legIndexes = rewardLegIndexes(claimMask, assets.length);
    const rewardSymbols = await Promise.all(
      legIndexes.map(async (index) => {
        try {
          return await client.readContract({
            address: assets[index],
            abi: erc20Abi,
            functionName: "symbol"
          });
        } catch {
          return assets[index].slice(0, 6) + "…" + assets[index].slice(-4);
        }
      })
    );
    return {
      address,
      name,
      symbol,
      assetCount: assets.length,
      claimMask: claimMask.toString(),
      rewardLegCount: legIndexes.length,
      rewardSymbols,
      imageUrl: null,
      rewardTokens: rewardSymbols.map((symbol) => ({ symbol, imageUrl: null })),
      totalSupply: totalSupply.toString(),
      totalSupplyFormatted: formatUnits(totalSupply, Number(decimals)),
      holders: null,
      heldUsd: null,
      valuePerShareUsd: null,
      strandedCount: 0,
      strandedSymbols: [],
      rewardsInsideUsd: 0,
      nameShared: false
    };
  } catch {
    return null;
  }
}

/**
 * Scan factory logs in <=10k-block chunks (the RPC's range limit) and return
 * Composite addresses created in [fromBlock, toBlock].
 */
export async function scanFactoryCreations(
  fromBlock: bigint,
  toBlock: bigint
): Promise<Address[]> {
  const found: Address[] = [];
  const ends: bigint[] = [];
  for (let end = toBlock; end >= fromBlock; end -= 9999n) ends.push(end);
  for (let i = 0; i < ends.length; i += 25) {
    const batch = ends.slice(i, i + 25);
    const results = await Promise.all(
      batch.map((end) =>
        client
          .getLogs({
            address: COMPOSITE_FACTORY,
            fromBlock: end - 9998n > fromBlock ? end - 9998n : fromBlock,
            toBlock: end
          })
          .catch(() => [])
      )
    );
    for (const logs of results) {
      for (const log of logs) {
        if (log.topics[0] === COMPOSITE_CREATED_TOPIC && log.topics[1]) {
          found.push(("0x" + log.topics[1].slice(26)) as Address);
        }
      }
    }
  }
  return found;
}

export type HarvestRecord = {
  blockNumber: string;
  mask: string;
  transactionHash: string;
};

/**
 * Recent Harvested events for a Composite, scanning the last `spanBlocks`
 * in <=10k-block chunks. Elysium produces roughly 600k blocks a day, so the
 * default span covers about the last day and a half.
 */
export async function recentHarvests(
  address: Address,
  spanBlocks = 1_000_000n
): Promise<{ records: HarvestRecord[]; fromBlock: string; toBlock: string }> {
  const latest = await client.getBlockNumber();
  const fromBlock = latest > spanBlocks ? latest - spanBlocks : 0n;
  const ends: bigint[] = [];
  for (let end = latest; end >= fromBlock; end -= 9999n) ends.push(end);
  const records: HarvestRecord[] = [];
  for (let i = 0; i < ends.length; i += 25) {
    const batch = ends.slice(i, i + 25);
    const results = await Promise.all(
      batch.map((end) =>
        client
          .getLogs({
            address,
            event: harvestedEvent,
            fromBlock: end - 9998n > fromBlock ? end - 9998n : fromBlock,
            toBlock: end
          })
          .catch(() => [])
      )
    );
    for (const logs of results) {
      for (const log of logs) {
        records.push({
          blockNumber: log.blockNumber.toString(),
          mask: (log.args.mask ?? 0n).toString(),
          transactionHash: log.transactionHash
        });
      }
    }
  }
  records.sort((a, b) => Number(BigInt(b.blockNumber) - BigInt(a.blockNumber)));
  return { records, fromBlock: fromBlock.toString(), toBlock: latest.toString() };
}

export type MontraCatalogueCard = {
  address: string;
  name: string;
  symbol: string;
  legs: Array<{ address: string; symbol: string; imageUrl?: string | null }>;
  imageUrl?: string | null;
  nameShared?: boolean;
  supply: string;
  holders: number | null;
  heldUsd: number | null;
  value: { usd: number | null } | null;
  stranded: string[];
  rewardsInside?: Array<{ usd?: number | null }>;
};

/**
 * Montra's public API is the same API the Composites site runs on
 * (https://composites.montramarkets.xyz/docs/api). It lists every
 * Composite; HarvestMate still verifies each claim mask onchain.
 */
export async function fetchMontraCatalogue(): Promise<MontraCatalogueCard[]> {
  const response = await fetch(
    "https://api.montramarkets.xyz/api/composites?show=all&sort=held&limit=100",
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10_000) }
  );
  if (!response.ok) throw new Error("Montra catalogue API returned " + response.status);
  const json = (await response.json()) as { composites?: MontraCatalogueCard[] };
  if (!Array.isArray(json.composites) || json.composites.length === 0) {
    throw new Error("Montra catalogue API returned no Composites");
  }
  return json.composites;
}

/** Enrich a Montra catalogue card with its live onchain claim mask. */
export async function enrichCatalogueCard(
  card: MontraCatalogueCard
): Promise<CatalogueEntry | null> {
  const address = card.address as Address;
  try {
    const [assets, claimMask] = await Promise.all([
      client.readContract({ address, abi: compositeAbi, functionName: "assets" }),
      client.readContract({ address, abi: compositeAbi, functionName: "claimMask" })
    ]);
    const legIndexes = rewardLegIndexes(claimMask, assets.length);
    const symbolByAddress = new Map(
      (card.legs || []).map((leg) => [leg.address.toLowerCase(), leg.symbol])
    );
    const imageByAddress = new Map(
      (card.legs || []).map((leg) => [leg.address.toLowerCase(), leg.imageUrl ?? null])
    );
    const rewardSymbols = await Promise.all(
      legIndexes.map(async (index) => {
        const known = symbolByAddress.get(assets[index].toLowerCase());
        if (known) return known;
        try {
          return await client.readContract({
            address: assets[index],
            abi: erc20Abi,
            functionName: "symbol"
          });
        } catch {
          return assets[index].slice(0, 6) + "…" + assets[index].slice(-4);
        }
      })
    );
    return {
      address,
      name: card.name,
      symbol: card.symbol,
      assetCount: assets.length,
      claimMask: claimMask.toString(),
      rewardLegCount: legIndexes.length,
      rewardSymbols,
      imageUrl: card.imageUrl ?? null,
      rewardTokens: legIndexes.map((index, i) => ({
        symbol: rewardSymbols[i],
        imageUrl: imageByAddress.get(assets[index].toLowerCase()) ?? null
      })),
      totalSupply: card.supply || "0",
      totalSupplyFormatted: formatUnits(BigInt(card.supply || "0"), 18),
      holders: card.holders ?? null,
      heldUsd: card.heldUsd ?? null,
      valuePerShareUsd: card.value?.usd ?? null,
      strandedCount: Array.isArray(card.stranded) ? card.stranded.length : 0,
      strandedSymbols: (card.stranded || []).map(
        (a) => symbolByAddress.get(a.toLowerCase()) || a.slice(0, 6) + "…" + a.slice(-4)
      ),
      rewardsInsideUsd: (card.rewardsInside || []).reduce(
        (sum, r) => sum + (r.usd || 0),
        0
      ),
      nameShared: Boolean(card.nameShared)
    };
  } catch {
    return null;
  }
}

export type MarketInfo = {
  holders: number | null;
  heldUsd: number | null;
  valuePerShareUsd: number | null;
  change24hPct: number | null;
  poolPremiumBps: number | null;
  poolDepthHype: string | null;
  strandedSymbols: string[];
  rewardsInside: Array<{ symbol: string; perShareFormatted: string; usd: number | null }>;
  byMontra: boolean;
  imageUrl: string | null;
  tokenImages: Record<string, string>;
};

/** Best-effort market enrichment from Montra's public API; null if unavailable. */
export async function fetchMarketInfo(address: Address): Promise<MarketInfo | null> {
  try {
    const response = await fetch(
      "https://api.montramarkets.xyz/api/composites/" + address.toLowerCase(),
      { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) }
    );
    if (!response.ok) return null;
    const card = (await response.json()) as {
      holders?: number;
      heldUsd?: number;
      byMontra?: boolean;
      value?: { usd?: number; change24hPct?: number } | null;
      pool?: { premiumBps?: number; depthHype?: string } | null;
      stranded?: string[];
      imageUrl?: string | null;
      recipe?: Array<{ address: string; symbol: string; imageUrl?: string | null }>;
      legs?: Array<{ address: string; symbol: string; imageUrl?: string | null }>;
      rewardsInside?: Array<{
        symbol: string;
        decimals?: number;
        perShare?: string;
        usd?: number;
      }>;
    };
    const symbolByAddress = new Map(
      [...(card.recipe || []), ...(card.legs || [])].map((leg) => [
        leg.address.toLowerCase(),
        leg.symbol
      ])
    );
    return {
      holders: card.holders ?? null,
      heldUsd: card.heldUsd ?? null,
      valuePerShareUsd: card.value?.usd ?? null,
      change24hPct: card.value?.change24hPct ?? null,
      poolPremiumBps: card.pool?.premiumBps ?? null,
      poolDepthHype: card.pool?.depthHype ?? null,
      strandedSymbols: (card.stranded || []).map(
        (a) => symbolByAddress.get(a.toLowerCase()) || a.slice(0, 6) + "…"
      ),
      rewardsInside: (card.rewardsInside || []).map((r) => ({
        symbol: r.symbol,
        perShareFormatted: formatUnits(BigInt(r.perShare || "0"), r.decimals ?? 18),
        usd: r.usd ?? null
      })),
      byMontra: Boolean(card.byMontra),
      imageUrl: card.imageUrl ?? null,
      tokenImages: Object.fromEntries(
        [...(card.recipe || []), ...(card.legs || [])]
          .filter((leg) => leg.imageUrl)
          .map((leg) => [leg.address.toLowerCase(), leg.imageUrl as string])
      )
    };
  } catch {
    return null;
  }
}

export type HarvestAmount = { symbol: string; amountFormatted: string };
export type HarvestActivityRecord = {
  blockNumber: string;
  mask: string | null;
  transactionHash: string;
  time: string | null;
  amounts: HarvestAmount[];
};

/**
 * Harvest history with collected amounts from Montra's activity API.
 * Returns null when the API is unavailable so callers can fall back to
 * scanning Harvested event logs onchain.
 */
export async function fetchHarvestActivity(
  address: Address
): Promise<HarvestActivityRecord[] | null> {
  try {
    const response = await fetch(
      "https://api.montramarkets.xyz/api/composites/" +
        address.toLowerCase() +
        "/activity?limit=50",
      { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) }
    );
    if (!response.ok) return null;
    const json = (await response.json()) as {
      activity?: Array<{
        kind: string;
        block: number;
        t?: number;
        txHash: string;
        amounts?: Array<{ symbol: string; decimals?: number; amount: string }>;
      }>;
    };
    if (!Array.isArray(json.activity)) return null;
    return json.activity
      .filter((entry) => entry.kind === "harvest")
      .map((entry) => ({
        blockNumber: String(entry.block),
        mask: null,
        transactionHash: entry.txHash,
        time: entry.t ? new Date(entry.t).toISOString() : null,
        amounts: (entry.amounts || [])
          .filter((a) => BigInt(a.amount || "0") > 0n)
          .map((a) => ({
            symbol: a.symbol,
            amountFormatted: formatUnits(BigInt(a.amount), a.decimals ?? 18)
          }))
      }));
  } catch {
    return null;
  }
}
