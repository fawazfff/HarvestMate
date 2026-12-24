export const ELYSIUM_CHAIN_ID = 99901;
export const ARB_GAS_INFO = "0x000000000000000000000000000000000000006c";
export const ARB_SYS = "0x0000000000000000000000000000000000000064";

export function decodeUint256Words(data, expectedWords = 1) {
  if (typeof data !== "string" || !/^0x[0-9a-fA-F]+$/.test(data)) {
    throw new Error("Precompile returned malformed ABI data.");
  }
  const body = data.slice(2);
  if (body.length !== expectedWords * 64) {
    throw new Error(`Expected ${expectedWords} ABI words, received ${Math.floor(body.length / 64)}.`);
  }
  return Array.from({ length: expectedWords }, (_, index) =>
    BigInt("0x" + body.slice(index * 64, (index + 1) * 64))
  );
}

export function assertElysiumChainId(chainId) {
  if (Number(chainId) !== ELYSIUM_CHAIN_ID) {
    throw new Error(`Wrong network: expected Elysium chain ID ${ELYSIUM_CHAIN_ID}, received ${chainId}.`);
  }
  return true;
}

export function formatWei(value, fractionDigits = 6) {
  const wei = BigInt(value);
  const whole = wei / 10n ** 18n;
  const fraction = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, fractionDigits);
  return whole.toString() + (fractionDigits ? "." + fraction : "");
}
