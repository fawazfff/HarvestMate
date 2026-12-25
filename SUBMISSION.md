# HarvestMate · Composites competition submission

Before you create a basket, HarvestMate warns which rewards you'd strand forever. For baskets that already exist, it shows what's stranded and safely collects what can still be saved.

## Project

**Name:** HarvestMate

**Tagline:** See what your Composite can earn.

**Live demo:** https://harvestmate.vercel.app

**Source:** https://github.com/fawazfff/HarvestMate

**Competition:** https://composites.montramarkets.xyz/competition — "something that isn't a token": an app. It also uses Elysium's precompiles. Entry submitted 25 Dec 2026.

**Demo thread (video):** https://x.com/fawaztechyt_/status/2136473800946622603

## Short description

HarvestMate stops Montra Composite rewards getting stranded, and rescues the ones that can still be collected. Montra's own site shows rewards one Composite at a time; HarvestMate works across all of them. A stranded leaderboard ranks baskets by reward legs that can never be collected (15 stranded legs across 6 Composites at last check, 25 Dec 2026), and a creator preflight warns you before you create a Composite with a reward switch locked off forever, with the recommended claim mask ready to copy. Its catalogue lists every Composite from Montra's public API, verifying each claim mask live on Elysium to show which tokens have reward collection enabled (28 of 56 at last check), with holders, held value and stranded-reward warnings. Users can search, filter and watchlist Composites, then open any of them (or paste any Composite link) in a factory-verified inspector that shows the recipe, balances, what one share holds, recent Harvested events, and a per-leg plus full-mask harvest simulation with a gas estimate priced from the ArbGasInfo precompile. Finally, users can connect a wallet, re-check the live claim mask, simulate from their own account, and explicitly approve a real `harvest(mask)` transaction. Harvests are never automatic; the user pays any network gas, and after confirmation HarvestMate shows the Composite's balance changes.

## The problem

A Composite can contain several tokens, but only the tokens marked for rewards at creation can have their holder rewards collected by that Composite. Those marks are fixed for life, rewards owed to an unmarked token can never be collected, and redeeming does not collect waiting rewards. Holders and creators need a quick way to see which Composites can collect what, whether the harvest call currently works, what it would cost, and to trigger it safely.

## What HarvestMate does

1. Builds a live catalogue of every Composite from Montra's public API, verifying each claimMask and asset list onchain, with a CompositeFactory seed plus log scanning as fallback.
2. Surfaces reward-enabled Composites first, with search, a reward-only filter and a device-local watchlist.
3. Verifies any inspected address against the factory's `isComposite` and warns when an address is not factory-recognised.
4. Reads the recipe, balances, total supply and per-share holdings (`previewRedeem` for one share).
5. Scans recent blocks for `Harvested` events.
6. Simulates every marked harvest leg independently, then the full claim mask, and estimates gas priced with the live precompile gas price.
7. Warns creators before creation (Creator check: pick tokens, set switches, get the recommended claim mask) and ranks already-stranded baskets (Stranded leaderboard).
8. Connects an injected wallet on Elysium, re-checks the mask, simulates from the connected account, requests explicit wallet approval, broadcasts `harvest(mask)`, tracks the receipt, and shows before/after balance changes.

It does not claim rewards are owed or promise that a harvest will succeed.

## Elysium precompile integration

HarvestMate reads Elysium ArbOS precompiles directly. The server verifies chain ID `99901`, calls `ArbGasInfo` (`0x...006c`) `getPricesInWei()` and `ArbSys` (`0x...0064`) `arbBlockNumber()`, and decodes all six gas-pricing return values. The dashboard shows the current L2 block, total L2 gas price, L1 calldata price per byte, and the congestion component, refreshing every 30 seconds with stale/unavailable states. The total gas price also prices the inspector's harvest gas estimate in HYPE. Both calls are read-only.

## Verified live examples

### Bedrock

https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806

- 3 underlying assets, claimMask = 1, MONTRA is the single reward-enabled asset.
- Factory `isComposite` returns true.
- Individual and full harvest simulations pass; `Harvested(uint256)` events are present in recent history.

### Meme Mania

https://composites.montramarkets.xyz/c/0x5a4e29bffc1475b61cde0034181edbfde1983ddd

- 4 underlying assets, claimMask = 3, EACCAT and BLOB are reward-enabled.
- Both individual harvest simulations and the full simulation pass.

These results were read from Elysium mainnet, chain ID 99901, in December 2026. They are point-in-time results, not guarantees about future calls.

## One-minute demo

1. Open https://harvestmate.vercel.app. Live counters show 56 Composites, 28 reward-enabled. Click **Creator check**, add MONTRA, flip its switch OFF to see the stranded-forever warning, then ON for the safe verdict. Click **Stranded** for the ranked leaderboard (15 stranded legs, 6 Composites).
2. Click **Browse reward Composites**: reward-enabled first, token images and generated avatars, live claim masks. Search for Bedrock.
3. Click **Inspect** on Bedrock. Point out the factory-verified badge, the MONTRA reward flag, and the per-share column.
4. Show the recent Harvested events.
5. Click **Simulate harvest**: per-leg and full-mask results, plus the gas estimate in HYPE from the precompile price.
6. Optionally connect a wallet to show the live harvest panel and its safety checks. No transaction is sent without wallet approval.

A shareable deep link opens the inspector directly: https://harvestmate.vercel.app/?c=0x78688be7f30a2c57614ea3ac62ad48bcc8c69806

## Technical details

- Next.js App Router, React and TypeScript; viem for Elysium reads, `eth_call` simulations and wallet transactions.
- Elysium mainnet, chain ID 99901, with RPC fallback across Kinetiq, Montra and the Montra gateway.
- CompositeFactory `0x8263e6da770ee872c48a57e934fc633f519205ab` (as published at api.montramarkets.xyz/api/config) for provenance and catalogue discovery.
- Server-side caching and rate limiting on the inspect API; catalogue and history responses are cached briefly.
- No database, private keys or paid API required. Unit tests cover address parsing, claim-mask mapping, gas estimation, catalogue ordering, rate limiting, preflight verdicts, stranded ranking and precompile decoding. A CI workflow (tests, lint, build) is prepared and pending manual addition via GitHub's web editor, as the connected GitHub App cannot push workflow files.

## Scope and honesty

HarvestMate does not run a background keeper, calculate an exact pending reward amount, or split/recover rewards to holders — collected rewards stay inside the Composite by design. The catalogue comes from Montra's public API with onchain claim-mask verification and a factory-seed fallback, so a Composite created moments ago may take a refresh to appear. Harvest history comes from Montra's activity API with an onchain event scan fallback. A successful simulation only means the call did not revert at the time of the check.
