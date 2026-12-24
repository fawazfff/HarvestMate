# HarvestMate

**Find reward-enabled Montra Composites, inspect their onchain settings, preflight harvests, and submit transactions with explicit wallet approval.**

HarvestMate is a discovery, inspection, and user-triggered harvest tool for Montra Composites on Elysium.

## Demo

Live app: https://harvestmate.vercel.app

The Rewards watchlist currently includes two verified demo Composites:

- **Bedrock**: MONTRA is reward-enabled.
  https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806
- **Meme Mania**: EACCAT and BLOB are reward-enabled.
  https://composites.montramarkets.xyz/c/0x5a4e29bffc1475b61cde0034181edbfde1983ddd

The app re-reads these contracts on Elysium when the Rewards tab opens. It only lists a sample if its current onchain claim mask has at least one reward-enabled asset.

**Scope note:** these are verified demo examples, not a complete indexed catalogue of every Composite on Montra. Use the Explore all Composites link to browse the full Montra catalogue.

## What it does

- Opens with a short welcome page, then takes users into the Rewards watchlist.
- Checks the Bedrock and Meme Mania sample Composite contracts directly on Elysium.
- Shows reward-enabled assets from each Composite's onchain `claimMask`.
- Opens a detailed inspector for a selected Composite or any pasted Montra Composite URL/address.
- Reads the fixed asset recipe, current token balances, and reward flags.
- Simulates individual marked reward legs and the full harvest call with `eth_call`.
- Connects an injected EVM wallet on Elysium and re-checks the live claim mask.
- Simulates the harvest from the connected account, then requests explicit wallet approval before broadcasting `harvest(mask)`.
- Tracks the submitted transaction until confirmation.

## Elysium precompile integration\n\nThe dashboard includes live network intelligence from two Elysium ArbOS precompiles, after verifying `eth_chainId` is `99901`: `ArbGasInfo` (`0x...006c`) via `getPricesInWei()` and `ArbSys` (`0x...0064`) via `arbBlockNumber()`. The six `uint256` gas values are decoded in the official order: per-L2-transaction, L1 calldata per byte, storage allocation, base ArbGas price, congestion ArbGas price, and total ArbGas price. The UI refreshes independently every 30 seconds and reports unavailable data honestly. These are network pricing indicators, not an estimate of a specific harvest transaction fee.\n\n## Important distinction

A reward-enabled flag means a Composite is configured to collect a token's holder rewards. It does not mean rewards are currently waiting to be collected. Token balances held by a Composite are not pending-reward amounts. Montra's design collects rewards into the Composite, where they benefit all share holders; there is no separate holder claim for these Composite rewards.

## Run locally

Requirements: Node.js 22.

    npm install
    npm run dev

Open http://localhost:3000.

## Build

    npm run build
    npm start

## Network

| Setting | Value |
| --- | --- |
| Network | Elysium |
| Chain ID | 99901 |
| Gas token | HYPE |
| Primary RPC | https://rpc.elysium.kinetiq.xyz |
| Fallback RPC | https://montralaunch.com/api/rpc |

## Safety

Harvest execution is user-triggered, never automatic. The connected wallet must be on Elysium (chain ID 99901), the live claim mask must still match the inspected mask, and the connected account's simulation must pass before the wallet is asked to sign. The user pays any network gas. A passing simulation is not proof that rewards are owed or a guarantee of success. Review the wallet's transaction details and understand the Composite's harvest behavior before approving.

## Project docs

See PRD.md for the product requirements, MVP boundaries, and demo flow.

## Built with

Next.js, React, TypeScript, and viem.
