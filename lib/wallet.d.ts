export declare const WALLET_DISCONNECTED_KEY: string;
export declare function readWalletDisconnected(
  storage: Pick<Storage, "getItem"> | null | undefined
): boolean;
export declare function writeWalletDisconnected(
  storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
  disconnected: boolean
): void;
export declare function revokeWalletPermissions(
  provider:
    | { request: (args: { method: string; params?: unknown }) => Promise<unknown> }
    | null
    | undefined
): Promise<boolean>;
export declare function disconnectWalletSession(options?: {
  provider?:
    | { request: (args: { method: string; params?: unknown }) => Promise<unknown> }
    | null;
  storage?: Pick<Storage, "setItem" | "removeItem"> | null;
  clear?: () => void;
}): Promise<boolean>;
export declare const ELYSIUM_CHAIN_ID: number;
export declare const ELYSIUM_CHAIN_HEX: string;
export declare const ELYSIUM_CHAIN_PARAMS: {
  chainId: string;
  chainName: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  rpcUrls: string[];
  blockExplorerUrls: string[];
};
export declare function ensureElysiumChain(
  provider: { request: (args: { method: string; params?: unknown }) => Promise<unknown> },
  getChainId: () => Promise<number>
): Promise<number>;
