import test from "node:test";
import assert from "node:assert/strict";
import {
  compareCatalogueEntries,
  createRateLimiter,
  estimateHarvestCostWei,
  extractCompositeAddress,
  maskHasExtraBits,
  rewardLegIndexes
} from "../lib/harvestmate.mjs";

const BEDROCK = "0x78688be7f30a2c57614ea3ac62ad48bcc8c69806";
const MEME = "0x5a4e29bffc1475b61cde0034181edbfde1983ddd";

test("extracts an address from a Montra Composite page URL", () => {
  assert.equal(
    extractCompositeAddress("https://composites.montramarkets.xyz/c/" + BEDROCK),
    BEDROCK
  );
  assert.equal(
    extractCompositeAddress("https://composites.montramarkets.xyz/c/" + BEDROCK + "?x=1"),
    BEDROCK
  );
});

test("accepts a bare address and rejects malformed input", () => {
  assert.equal(extractCompositeAddress(BEDROCK), BEDROCK);
  assert.equal(extractCompositeAddress("  " + BEDROCK + "  "), BEDROCK);
  assert.equal(extractCompositeAddress("not an address"), null);
  assert.equal(extractCompositeAddress("0x1234"), null);
  assert.equal(extractCompositeAddress(""), null);
  assert.equal(extractCompositeAddress(null), null);
  assert.equal(extractCompositeAddress(undefined), null);
});

test("rejects ambiguous input with two different addresses", () => {
  assert.equal(extractCompositeAddress(BEDROCK + " " + MEME), null);
  assert.equal(extractCompositeAddress("send to " + BEDROCK + " please"), null);
});

test("maps claim mask bits to reward leg indexes", () => {
  assert.deepEqual(rewardLegIndexes(1n, 3), [0]);
  assert.deepEqual(rewardLegIndexes(3n, 4), [0, 1]);
  assert.deepEqual(rewardLegIndexes(0n, 4), []);
  assert.deepEqual(rewardLegIndexes(0b1010n, 4), [1, 3]);
  assert.deepEqual(rewardLegIndexes(1n << 15n, 16), [15]);
});

test("detects mask bits beyond the asset list", () => {
  assert.equal(maskHasExtraBits(1n, 3), false);
  assert.equal(maskHasExtraBits(0b1000n, 3), true);
  assert.equal(maskHasExtraBits(0n, 1), false);
});

test("estimates harvest cost from gas units and precompile price", () => {
  assert.equal(estimateHarvestCostWei(100000n, 2000000000n), 200000000000000n);
  assert.equal(estimateHarvestCostWei("100000", "2000000000"), 200000000000000n);
  assert.equal(estimateHarvestCostWei(null, 1n), null);
  assert.equal(estimateHarvestCostWei(1n, undefined), null);
});

test("orders catalogue by reward legs, then supply, then name", () => {
  const entries = [
    { name: "NoRewards", rewardLegCount: 0, totalSupply: "999" },
    { name: "OneLegSmall", rewardLegCount: 1, totalSupply: "10" },
    { name: "TwoLegs", rewardLegCount: 2, totalSupply: "1" },
    { name: "OneLegBig", rewardLegCount: 1, totalSupply: "50" }
  ];
  entries.sort(compareCatalogueEntries);
  assert.deepEqual(
    entries.map((entry) => entry.name),
    ["TwoLegs", "OneLegBig", "OneLegSmall", "NoRewards"]
  );
});

test("rate limiter allows up to the limit per window per key", () => {
  const allow = createRateLimiter({ limit: 3, windowMs: 1000 });
  assert.equal(allow("a", 0), true);
  assert.equal(allow("a", 100), true);
  assert.equal(allow("a", 200), true);
  assert.equal(allow("a", 300), false);
  assert.equal(allow("b", 300), true);
  assert.equal(allow("a", 1100), true);
});

import { driftLabel, sortCatalogueEntries } from "../lib/harvestmate.mjs";

test("labels pool drift by premium", () => {
  assert.equal(driftLabel(null), null);
  assert.equal(driftLabel(38).level, "tight");
  assert.equal(driftLabel(250).level, "premium");
  assert.match(driftLabel(250).text, /2\.50%/);
  assert.equal(driftLabel(-300).level, "discount");
});

test("sorts catalogue by held value and holders", () => {
  const entries = [
    { name: "A", rewardLegCount: 1, totalSupply: "10", heldUsd: 5, holders: 9 },
    { name: "B", rewardLegCount: 3, totalSupply: "10", heldUsd: 50, holders: 1 },
    { name: "C", rewardLegCount: 2, totalSupply: "10", heldUsd: null, holders: null }
  ];
  assert.deepEqual(sortCatalogueEntries(entries, "reward").map((e) => e.name), ["B", "C", "A"]);
  assert.deepEqual(sortCatalogueEntries(entries, "held").map((e) => e.name), ["B", "A", "C"]);
  assert.deepEqual(sortCatalogueEntries(entries, "holders").map((e) => e.name), ["A", "B", "C"]);
});

import { formatGasPriceWei, preflightVerdict, strandedRanking } from "../lib/harvestmate.mjs";

test("preflight warns when a reward token switch is off", () => {
  const v = preflightVerdict([
    { symbol: "WHYPE", paysRewards: false, on: false },
    { symbol: "MONTRA", paysRewards: true, rewardSymbol: "KNTQ", on: false }
  ]);
  assert.equal(v.safe, false);
  assert.equal(v.warnings.length, 1);
  assert.equal(v.warnings[0].symbol, "MONTRA");
  assert.equal(v.recommendedMask, "2");
  assert.equal(v.recommendedHex, "0x2");
});

test("preflight safe when reward switches are on", () => {
  const v = preflightVerdict([
    { symbol: "MONTRA", paysRewards: true, rewardSymbol: "KNTQ", on: true },
    { symbol: "WHYPE", paysRewards: false, on: false }
  ]);
  assert.equal(v.safe, true);
  assert.equal(v.recommendedMask, "1");
});

test("stranded ranking puts most stranded legs first", () => {
  const ranked = strandedRanking([
    { name: "A", strandedCount: 1, rewardsInsideUsd: 0 },
    { name: "B", strandedCount: 10, rewardsInsideUsd: 0 },
    { name: "C", strandedCount: 0, rewardsInsideUsd: 0.5 },
    { name: "D", strandedCount: 0, rewardsInsideUsd: 0 }
  ]);
  assert.deepEqual(ranked.map((r) => r.name), ["B", "A", "C"]);
});

test("preflight never calls an unknown token safe", () => {
  const v = preflightVerdict([
    { symbol: "0x1234…abcd", paysRewards: false, unknown: true, on: true }
  ]);
  assert.equal(v.safe, false);
  assert.equal(v.unknown.length, 1);
  assert.equal(v.recommendedMask, "1");
  const off = preflightVerdict([
    { symbol: "0x1234…abcd", paysRewards: false, unknown: true, on: false }
  ]);
  assert.equal(off.safe, false);
  assert.equal(off.warnings.length, 1);
});

test("gas price formats in gwei without truncating to zero", () => {
  assert.equal(formatGasPriceWei(0n), "0 gwei");
  assert.equal(formatGasPriceWei(100n), "0.0000001 gwei");
  assert.equal(formatGasPriceWei(10000000n), "0.01 gwei");
  assert.equal(formatGasPriceWei(2000000000n), "2 gwei");
  assert.equal(formatGasPriceWei(null), null);
});
