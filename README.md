# HarvestMate

**See what your Montra Composite can earn: browse the full catalogue, inspect reward settings, preflight the harvest, and submit it with explicit wallet approval.**

HarvestMate is a discovery, inspection, and user-triggered harvest tool for Montra Composites on Elysium, built for the [Composites competition](https://composites.montramarkets.xyz/competition).

Live app: https://harvestmate.vercel.app

## What it does

- **Rewards catalogue.** Lists every Composite from Montra's public API (the same API the Composites site runs on), verifying each claim mask live on Elysium, with holders, held value and stranded-reward warnings. If that API is unavailable it falls back to a CompositeFactory seed extended by log scanning. Search, filter to reward-enabled only, and star Composites into a watchlist kept on your device.
- **Factory-verified inspector.** Paste any Composite page link or contract address (or share a `?c=<address>` deep link). HarvestMate checks the address against the CompositeFactory's `isComposite`, reads the fixed recipe, current balances, and what one share holds via `previewRedeem`.
- **Harvest history.** Scans recent blocks for the Composite's `Harvested` events.
- **Preflight.** Simulates each reward leg and the full `harvest(mask)` call with `eth_call`, estimates the gas, and prices it in HYPE using the live ArbGasInfo precompile price.
- **Wallet-approved harvest.** Connect an injected EVM wallet on Elysium; the app re-checks the live claim mask, simulates from your account, and only then asks your wallet to approve `harvest(mask)`. After confirmation it re-reads the Composite and shows the balance changes.

Verified examples: **Bedrock** (MONTRA reward-enabled, claim mask 1) and **Meme Mania** (EACCAT and BLOB, claim mask 3).

## Elysium precompile integration

The dashboard includes live network intelligence from two Elysium ArbOS precompiles, after verifying `eth_chainId` is `99901`: `ArbGasInfo` (`0x...006c`) via `getPricesInWei()` and `ArbSys` (`0x...0064`) via `arbBlockNumber()`. The six `uint256` gas values are decoded in the official order: per-L2-transaction, L1 calldata per byte, storage allocation, base ArbGas price, congestion ArbGas price, and total ArbGas price. The UI refreshes every 30 seconds, reports stale/unavailable data honestly, and uses the total gas price to estimate the HYPE cost of a simulated harvest. That estimate is indicative, not a fee quote.

## Important distinction

A reward-enabled flag means a Composite is configured to collect a token's holder rewards. It does not mean rewards are currently waiting to be collected. Token balances held by a Composite are not pending-reward amounts. Montra's design collects rewards into the Composite, where they benefit all share holders; there is no separate holder claim for these Composite rewards. Redeeming does not collect waiting rewards, so collect first if you want your part of them.

## Run locally

Requirements: Node.js 22 or newer.

    npm install
    npm run dev

Open http://localhost:3000.

## Test and build

    npm test
    npm run lint
    npm run build
    npm start

## Network

| Setting | Value |
| --- | --- |
| Network | Elysium |
| Chain ID | 99901 |
| Gas token | HYPE |
| RPCs (fallback order) | https://rpc.elysium.kinetiq.xyz, https://rpc.montramarkets.xyz, https://montralaunch.com/api/rpc |
| CompositeFactory | 0x8263e6da770ee872c48a57e934fc633f519205ab (as published at api.montramarkets.xyz/api/config) |

## Safety

Browsing, inspection and simulation are read-only and need no wallet. Harvest execution is user-triggered, never automatic: the wallet must be on Elysium (chain ID 99901), the live claim mask must still match the inspected mask, and simulation from the connected account must pass before the wallet is asked to sign. The user pays any network gas. A passing simulation is not proof that rewards are owed or a guarantee of success. Review the wallet's transaction details before approving.

## Project docs

See SUBMISSION.md for the competition submission and PRD.md for product requirements and scope.

## Built with

Next.js, React, TypeScript, and viem.
