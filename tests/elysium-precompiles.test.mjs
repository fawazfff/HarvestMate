import test from "node:test";
import assert from "node:assert/strict";
import { assertElysiumChainId, decodeUint256Words, formatWei } from "../lib/elysium-precompiles.mjs";

const word = (value) => BigInt(value).toString(16).padStart(64, "0");

test("decodes the six ArbGasInfo uint256 return values in ABI order", () => {
  const values = [1n, 2n, 3n, 4n, 5n, 6n];
  assert.deepEqual(decodeUint256Words("0x" + values.map(word).join(""), 6), values);
});

test("rejects truncated or malformed precompile return data", () => {
  assert.throws(() => decodeUint256Words("0x1234", 6), /Expected 6 ABI words/);
  assert.throws(() => decodeUint256Words("not-hex", 1), /malformed ABI data/);
});

test("accepts only Elysium chain ID 99901", () => {
  assert.equal(assertElysiumChainId(99901), true);
  assert.throws(() => assertElysiumChainId(1), /expected Elysium chain ID 99901/);
});

test("formats wei without floating-point precision loss", () => {
  assert.equal(formatWei(1234567890000000000n, 6), "1.234567");
});

test("unavailable RPC/precompile responses are treated as errors by the route contract", () => {
  assert.throws(() => decodeUint256Words(undefined, 6), /malformed ABI data/);
  assert.throws(() => decodeUint256Words("0x", 1), /malformed ABI data/);
});
