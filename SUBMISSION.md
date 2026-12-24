# HarvestMate · Montra Builders submission

## Project

**Name:** HarvestMate

**Tagline:** See what a Composite can collect before you call harvest.

**Live demo:** https://harvestmate.vercel.app

**Source:** https://github.com/fawazfff/HarvestMate

**Product requirements:** PRD.md

## Short description

HarvestMate is a reward discovery and harvest preflight tool for Montra Composites. Its Rewards watchlist checks two verified demo Composites on Elysium and surfaces their reward-enabled assets. Users can inspect a sample or paste any Composite link to read its onchain recipe and claim mask, then simulate each enabled harvest leg alongside the full harvest call. The inspection and preflight checks use read-only EVM calls. Users can connect an injected wallet on Elysium, re-check the live claim mask, simulate `harvest(mask)` from their own account, and explicitly approve the transaction in their wallet. Harvests are never automatic; the user pays any network gas.

## Elysium precompile integration\n\nHarvestMate also reads Elysium ArbOS precompiles directly. The server verifies chain ID `99901`, calls `ArbGasInfo` (`0x...006c`) `getPricesInWei()` and `ArbSys` (`0x...0064`) `arbBlockNumber()`, and decodes all six gas-pricing return values. The dashboard shows the current L2 block, total L2 gas price, L1 calldata price per byte, and the congestion component. This is live network context only, not a transaction-specific harvest fee estimate. Both calls are read-only and independently refreshed.\n\n## The problem

A Composite can contain several tokens, but only the tokens marked for rewards at creation can have their holder rewards collected by that Composite. A holder needs to understand those reward settings and check whether the current harvest call is viable before attempting an onchain transaction.

## What HarvestMate does

1. Accepts a Composite page URL or contract address.
2. Reads the Composite's metadata, asset recipe, supply and claimMask from Elysium.
3. Maps each reward-enabled bit to the underlying asset at the same index.
4. Reads each asset's current balance held by the Composite.
5. Simulates every marked harvest leg independently.
6. Simulates the full claim mask and reports pass/revert results.

Inspection is read-only. Live harvest is an explicit user action: the app re-reads the claim mask, simulates from the connected account, requests wallet confirmation, broadcasts the harvest call, and tracks its receipt. It does not claim rewards are owed or promise that a harvest will succeed.

## Verified live examples

### Bedrock

https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806

- 3 underlying assets.
- claimMask = 1.
- MONTRA is the single reward-enabled asset.
- The individual MONTRA harvest simulation passed.
- The full harvest simulation passed.

### Meme Mania

https://composites.montramarkets.xyz/c/0x5a4e29bffc1475b61cde0034181edbfde1983ddd

- 4 underlying assets.
- claimMask = 3.
- EACCAT and BLOB are reward-enabled.
- Both individual harvest simulations passed.
- The full harvest simulation passed.

These results were read from Elysium mainnet, chain ID 99901, on December 24, 2026. They are point-in-time simulation results, not guarantees about future calls.

## One-minute demo

1. Open https://harvestmate.vercel.app.
2. Leave the Bedrock link in the input and click Inspect Composite.
3. Show the three assets and the MONTRA reward flag.
4. Click Simulate harvest and show the individual and aggregate passed results.
5. Paste the Meme Mania link.
6. Show that two reward legs are marked and that both individual simulations plus the aggregate simulation pass.
7. Point out the read-only notice: no wallet connected and no transaction sent.

## Technical details

- Next.js App Router, React and TypeScript.
- viem for Elysium reads and eth_call simulations.
- Elysium mainnet, chain ID 99901.
- Kinetiq's public Elysium RPC with Montra's RPC gateway as fallback.
- No database, private keys, wallet connection or paid API required.

## Scope and honesty

HarvestMate currently inspects and simulates. It does not send a real harvest transaction, run a background keeper, calculate an exact pending reward amount, or split/recover actual rewards. A successful simulation only means the call did not revert at the time of the check. It does not prove rewards are owed or guarantee a later transaction will succeed.
