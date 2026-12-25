export declare function extractCompositeAddress(value: unknown): string | null;
export declare function rewardLegIndexes(claimMask: bigint, assetCount: number): number[];
export declare function maskHasExtraBits(claimMask: bigint, assetCount: number): boolean;
export declare function estimateHarvestCostWei(
  gasUnits: bigint | number | string | null | undefined,
  totalGasPriceWei: bigint | number | string | null | undefined
): bigint | null;
export declare function compareCatalogueEntries(
  a: { rewardLegCount: number; totalSupply?: string; name?: string },
  b: { rewardLegCount: number; totalSupply?: string; name?: string }
): number;
export declare function createRateLimiter(options: {
  limit: number;
  windowMs: number;
}): (key: string, now?: number) => boolean;
export declare function driftLabel(
  premiumBps: number | null | undefined
): { level: "tight" | "premium" | "discount"; text: string } | null;
export declare function sortCatalogueEntries<T>(
  entries: T[],
  mode: "reward" | "held" | "holders"
): T[];
export declare function strandedRanking<T extends { strandedCount?: number; rewardsInsideUsd?: number; name?: string }>(entries: T[]): T[];
export type PreflightPick = { symbol: string; paysRewards: boolean; rewardSymbol?: string | null; on: boolean; unknown?: boolean };
export declare function preflightVerdict(picks: PreflightPick[]): {
  safe: boolean;
  warnings: PreflightPick[];
  unknown: PreflightPick[];
  recommendedMask: string;
  recommendedHex: string;
};
export declare function formatGasPriceWei(wei: bigint | number | string | null | undefined): string | null;
