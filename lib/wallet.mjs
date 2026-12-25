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
