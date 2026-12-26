// Wallet session helpers: explicit disconnect must stick. Clearing the
// address in React state is not enough on its own, because the injected
// provider still has permission and an accountsChanged event can silently
// reconnect the same account. We persist an opt-out flag, check it before
// accepting provider-driven reconnects, and best-effort revoke the
// eth_accounts permission (not every wallet supports revocation).

export const WALLET_DISCONNECTED_KEY = "harvestmate-wallet-disconnected";

export function readWalletDisconnected(storage) {
  try {
    return storage?.getItem(WALLET_DISCONNECTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeWalletDisconnected(storage, disconnected) {
  try {
    if (disconnected) storage?.setItem(WALLET_DISCONNECTED_KEY, "1");
    else storage?.removeItem(WALLET_DISCONNECTED_KEY);
  } catch {
    // Storage can throw in private mode; disconnect still clears UI state.
  }
}

/** Best-effort permission revocation. Returns true only if it succeeded. */
export async function revokeWalletPermissions(provider) {
  if (!provider || typeof provider.request !== "function") return false;
  try {
    await provider.request({
      method: "wallet_revokePermissions",
      params: [{ eth_accounts: {} }]
    });
    return true;
  } catch {
    // Unsupported method or wallet refusal: local disconnect still stands.
    return false;
  }
}

/**
 * Full disconnect: persist the opt-out flag first (so provider events fired
 * by revocation cannot reconnect), clear local state, then revoke.
 */
export async function disconnectWalletSession({ provider, storage, clear } = {}) {
  writeWalletDisconnected(storage, true);
  if (typeof clear === "function") clear();
  return revokeWalletPermissions(provider);
}

export const ELYSIUM_CHAIN_ID = 99901;
export const ELYSIUM_CHAIN_HEX = "0x1863d";
export const ELYSIUM_CHAIN_PARAMS = {
  chainId: ELYSIUM_CHAIN_HEX,
  chainName: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: ["https://rpc.elysium.kinetiq.xyz"],
  blockExplorerUrls: ["https://explorer.elysium.xyz"]
};

function isUserRejection(error) {
  return error?.code === 4001 || /user rejected|rejected the request/i.test(error?.message ?? "");
}

function rejectedError(action) {
  const error = new Error(
    `${action} Elysium (99901) was rejected in your wallet. Approve it in your wallet to use HarvestMate, then try Connect again.`
  );
  error.code = 4001;
  return error;
}

/**
 * Make Elysium the wallet's active chain: prompt a switch, and if the
 * wallet does not know the chain yet (4902, or other wallets' variants),
 * prompt add-chain then switch again. Rejection (4001) is surfaced as a
 * clear message, never silently treated as connected.
 */
export async function ensureElysiumChain(provider, getChainId) {
  if ((await getChainId()) === ELYSIUM_CHAIN_ID) return ELYSIUM_CHAIN_ID;
  const switchChain = () =>
    provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: ELYSIUM_CHAIN_HEX }]
    });
  try {
    await switchChain();
  } catch (switchError) {
    if (isUserRejection(switchError)) throw rejectedError("Switching to");
    try {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [ELYSIUM_CHAIN_PARAMS]
      });
    } catch (addError) {
      if (isUserRejection(addError)) throw rejectedError("Adding");
      throw addError;
    }
    try {
      await switchChain();
    } catch (retryError) {
      if (isUserRejection(retryError)) throw rejectedError("Switching to");
      throw retryError;
    }
  }
  const chainId = await getChainId();
  if (chainId !== ELYSIUM_CHAIN_ID) {
    throw new Error("Please switch your wallet to Elysium (99901), then try Connect again.");
  }
  return chainId;
}
