// Pure helpers shared by the API routes and unit tests.

const ADDRESS_RE = /0x[a-fA-F0-9]{40}/g;

/**
 * Extract exactly one Composite address from a Montra Composite URL or a
 * raw address. Returns null for malformed input or input containing more
 * than one distinct address (which would be ambiguous).
 */
export function extractCompositeAddress(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Prefer the address in a /c/<address> Composite page path.
  const pageMatch = trimmed.match(/\/c\/(0x[a-fA-F0-9]{40})(?:[/?#]|$)/);
  if (pageMatch) return pageMatch[1];
  const matches = trimmed.match(ADDRESS_RE) || [];
  const unique = [...new Set(matches.map((m) => m.toLowerCase()))];
  if (unique.length !== 1) return null;
  // A bare address must be the whole input; a URL must contain it as a path
  // segment. Anything else (e.g. an address buried in prose) is rejected.
  const only = matches[0];
  if (trimmed !== only && !trimmed.includes("/" + only)) return null;
  return only;
}

/** Indexes of assets whose reward-collection bit is set in claimMask. */
export function rewardLegIndexes(claimMask, assetCount) {
  const indexes = [];
  for (let i = 0; i < assetCount; i += 1) {
    if ((claimMask & (1n << BigInt(i))) !== 0n) indexes.push(i);
  }
  return indexes;
}

/** True when claimMask sets bits beyond the asset list (invalid config). */
export function maskHasExtraBits(claimMask, assetCount) {
  if (assetCount >= 256) return false;
  return claimMask >> BigInt(assetCount) !== 0n;
}

/** Estimated harvest fee in wei: gas units times total gas price. */
export function estimateHarvestCostWei(gasUnits, totalGasPriceWei) {
  if (gasUnits == null || totalGasPriceWei == null) return null;
  return BigInt(gasUnits) * BigInt(totalGasPriceWei);
}

/**
 * Catalogue ordering: reward-enabled Composites first (most legs first),
 * then by total supply descending, then name. Supply is a bigint string.
 */
export function compareCatalogueEntries(a, b) {
  if (b.rewardLegCount !== a.rewardLegCount) return b.rewardLegCount - a.rewardLegCount;
  const supplyA = BigInt(a.totalSupply || "0");
  const supplyB = BigInt(b.totalSupply || "0");
  if (supplyB !== supplyA) return supplyB > supplyA ? 1 : -1;
  return String(a.name || "").localeCompare(String(b.name || ""));
}

/** Simple fixed-window rate limiter keyed by client identifier. */
export function createRateLimiter({ limit, windowMs }) {
  const hits = new Map();
  return function allow(key, now = Date.now()) {
    const entry = hits.get(key);
    if (!entry || now - entry.start >= windowMs) {
      hits.set(key, { start: now, count: 1 });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
  };
}

/** Pool drift label from premium in basis points (pool vs share value). */
export function driftLabel(premiumBps) {
  if (premiumBps == null || !Number.isFinite(premiumBps)) return null;
  const pct = (premiumBps / 100).toFixed(2);
  if (Math.abs(premiumBps) < 50) return { level: "tight", text: `Pool tracks share value (${pct}%)` };
  if (premiumBps > 0)
    return { level: "premium", text: `Pool trades ${pct}% above share value` };
  return { level: "discount", text: `Pool trades ${Math.abs(Number(pct)).toFixed(2)}% below share value` };
}

/** Sort catalogue entries by reward legs, held USD, or holders. */
export function sortCatalogueEntries(entries, mode) {
  const list = [...entries];
  if (mode === "held") {
    list.sort((a, b) => (b.heldUsd ?? -1) - (a.heldUsd ?? -1));
  } else if (mode === "holders") {
    list.sort((a, b) => (b.holders ?? -1) - (a.holders ?? -1));
  } else {
    list.sort(compareCatalogueEntries);
  }
  return list;
}

/** Rank Composites by stranded reward legs, then rewards waiting inside. */
export function strandedRanking(entries) {
  return [...entries]
    .filter((e) => (e.strandedCount || 0) > 0 || (e.rewardsInsideUsd || 0) > 0.0001)
    .sort((a, b) =>
      (b.strandedCount || 0) - (a.strandedCount || 0) ||
      (b.rewardsInsideUsd || 0) - (a.rewardsInsideUsd || 0) ||
      String(a.name || "").localeCompare(String(b.name || "")));
}

/**
 * Creator preflight verdict. picks: [{symbol, paysRewards, rewardSymbol, on}]
 * A reward-paying token with its switch off strands rewards forever, and the
 * switch is locked at creation. Returns warnings, recommended mask bits.
 */
export function preflightVerdict(picks) {
  const warnings = [];
  const unknown = [];
  let recommendedMask = 0n;
  picks.forEach((pick, i) => {
    if (pick.unknown) unknown.push(pick);
    // Unknown tokens default to switch-on in the recommendation: leaving a
    // reward switch on is harmless, leaving it off can strand rewards.
    if (pick.paysRewards || pick.unknown) {
      recommendedMask |= 1n << BigInt(i);
      if (!pick.on) warnings.push(pick);
    }
  });
  return {
    // Never call a basket safe while any token's reward behaviour is unknown.
    safe: picks.length > 0 && warnings.length === 0 && unknown.length === 0,
    warnings,
    unknown,
    recommendedMask: recommendedMask.toString(),
    recommendedHex: "0x" + recommendedMask.toString(16)
  };
}

/** Gas price in gwei from wei, never truncating small prices to 0 HYPE. */
export function formatGasPriceWei(wei) {
  if (wei == null) return null;
  const value = BigInt(wei);
  if (value === 0n) return "0 gwei";
  const gwei = Number(value) / 1e9;
  const text = gwei >= 100 ? gwei.toFixed(1) : gwei >= 1 ? gwei.toFixed(3) : gwei.toFixed(12);
  return text.replace(/\.?0+$/, "") + " gwei";
}
