import assert from "node:assert/strict";
import test from "node:test";
import {
  WALLET_DISCONNECTED_KEY,
  disconnectWalletSession,
  ensureElysiumChain,
  readWalletDisconnected,
  revokeWalletPermissions,
  writeWalletDisconnected
} from "../lib/wallet.mjs";

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

test("disconnect flag persists and clears", () => {
  const storage = fakeStorage();
  assert.equal(readWalletDisconnected(storage), false);
  writeWalletDisconnected(storage, true);
  assert.equal(storage.map.get(WALLET_DISCONNECTED_KEY), "1");
  assert.equal(readWalletDisconnected(storage), true);
  writeWalletDisconnected(storage, false);
  assert.equal(readWalletDisconnected(storage), false);
});

test("disconnect sets flag, clears state, then revokes eth_accounts", async () => {
  const storage = fakeStorage();
  const calls = [];
  const provider = {
    request: async (args) => {
      calls.push(args);
      // Flag must already be set when revocation fires provider events.
      assert.equal(readWalletDisconnected(storage), true);
      return null;
    }
  };
  let cleared = false;
  const revoked = await disconnectWalletSession({
    provider,
    storage,
    clear: () => {
      cleared = true;
    }
  });
  assert.equal(revoked, true);
  assert.equal(cleared, true);
  assert.deepEqual(calls, [
    { method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }
  ]);
});

test("revoke failure is ignored, local disconnect still stands", async () => {
  const storage = fakeStorage();
  const provider = {
    request: async () => {
      throw new Error("method not supported");
    }
  };
  let cleared = false;
  const revoked = await disconnectWalletSession({
    provider,
    storage,
    clear: () => {
      cleared = true;
    }
  });
  assert.equal(revoked, false);
  assert.equal(cleared, true);
  assert.equal(readWalletDisconnected(storage), true);
});

test("revoke with no provider is a no-op", async () => {
  assert.equal(await revokeWalletPermissions(null), false);
  assert.equal(await revokeWalletPermissions({}), false);
});

test("throwing storage does not break disconnect", async () => {
  const storage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    }
  };
  assert.equal(readWalletDisconnected(storage), false);
  let cleared = false;
  await disconnectWalletSession({
    provider: null,
    storage,
    clear: () => {
      cleared = true;
    }
  });
  assert.equal(cleared, true);
});

test("ensureElysiumChain no-ops when already on Elysium", async () => {
  const provider = { request: async () => { throw new Error("must not prompt"); } };
  assert.equal(await ensureElysiumChain(provider, async () => 99901), 99901);
});

test("ensureElysiumChain switches from wrong chain", async () => {
  let chain = 1; const calls = [];
  const provider = { request: async (a) => { calls.push(a.method); chain = 99901; } };
  assert.equal(await ensureElysiumChain(provider, async () => chain), 99901);
  assert.deepEqual(calls, ["wallet_switchEthereumChain"]);
});

test("ensureElysiumChain adds unknown chain then switches (4902 and variants)", async () => {
  for (const code of [4902, -32603]) {
    let chain = 1; const calls = [];
    const provider = { request: async (a) => {
      calls.push(a.method);
      if (a.method === "wallet_switchEthereumChain" && calls.length === 1) {
        const e = new Error("Unrecognized chain"); e.code = code; throw e;
      }
      if (a.method === "wallet_switchEthereumChain") chain = 99901;
    } };
    assert.equal(await ensureElysiumChain(provider, async () => chain), 99901);
    assert.deepEqual(calls, ["wallet_switchEthereumChain", "wallet_addEthereumChain", "wallet_switchEthereumChain"]);
  }
});

test("ensureElysiumChain rejection gives clear message, no add prompt", async () => {
  const calls = [];
  const provider = { request: async (a) => {
    calls.push(a.method);
    const e = new Error("User rejected the request."); e.code = 4001; throw e;
  } };
  await assert.rejects(
    ensureElysiumChain(provider, async () => 1),
    /Switching to Elysium \(99901\) was rejected/
  );
  assert.deepEqual(calls, ["wallet_switchEthereumChain"]);
});
