declare module "@/lib/elysium-precompiles.mjs" {
  export const ELYSIUM_CHAIN_ID: number;
  export const ARB_GAS_INFO: `0x${string}`;
  export const ARB_SYS: `0x${string}`;
  export function decodeUint256Words(data: string, expectedWords?: number): bigint[];
  export function assertElysiumChainId(chainId: number): true;
  export function formatWei(value: bigint | string, fractionDigits?: number): string;
}
