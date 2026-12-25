import assert from "node:assert/strict";
import test from "node:test";
import {
  WALLET_DISCONNECTED_KEY,
  disconnectWalletSession,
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
