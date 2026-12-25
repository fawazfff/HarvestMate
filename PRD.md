# HarvestMate

## Product requirements document

**Version:** 2.1  
**Status:** Competition entry submitted 25 Dec 2026; live at https://harvestmate.vercel.app  
**Competition:** Montra Composites competition (https://composites.montramarkets.xyz/competition)  
**Network:** Elysium mainnet, chain ID 99901  
**Primary demo Composite:** Bedrock  
**Reference:** https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806

## 1. Product summary

HarvestMate is a Composite reward catalogue, inspection and harvest tool for Montra. Before you create a basket, it warns which rewards you'd strand forever; for baskets that already exist, it shows what's stranded and safely collects what can still be saved. It lists every Composite from Montra's public API with claim masks verified live on Elysium (56 Composites, 28 reward-enabled, 15 stranded reward legs across 6 Composites at last check, 25 Dec 2026), ranks stranded baskets, preflights planned Composites for creators, and lets a user inspect any Composite's recipe, claim mask, per-share holdings and harvest history, simulate the harvest call, and finally submit a real harvest with explicit wallet approval.

Browsing, inspection and simulation are read-only and need no wallet. Live harvest is non-custodial and user-triggered: the app never asks for a private key or token approval, re-checks the claim mask, simulates from the connected account, and only broadcasts after the user approves in their wallet.

## 2. Problem

Montra Composites can hold tokens that pay holder rewards. When a Composite is created, the creator can mark which underlying tokens should have their rewards collected. Those marks are fixed in the Composite. Rewards collected by the Composite remain inside it and increase the underlying holdings per share.

A user looking at a Composite needs a quick way to answer:
- Which assets are in its fixed recipe?
- Which assets were marked for reward collection?
- Does the current harvest call simulate successfully?
- Does any individual marked leg revert when tested separately?

The product focuses on making this state understandable before a user takes action.

## 3. Target user

- Montra Composite holders.
- Composite creators checking their reward configuration.
- Builders and judges evaluating real integrations with Montra's Composite primitive.

## 4. Core user journey

1. Open HarvestMate.
2. Paste a Montra Composite page link or raw contract address.
3. HarvestMate extracts the address.
4. The backend verifies that the address has code on Elysium (chain 99901).
5. Read name, symbol, decimals, totalSupply, assets, and claimMask.
6. Read each underlying asset's symbol, decimals, and balanceOf(composite).
7. Map each bit of claimMask to the asset at the same index.
8. The user clicks **Simulate harvest**.
9. The backend performs eth_call simulations for each marked bit and the full claim mask.
10. Display pass/revert results, timestamps, and an explicit no-transaction safety notice.

## 5. Functional requirements

### FR-1: Composite link parsing
- Accept a full Montra Composite page URL or a raw EVM address.
- Extract exactly one 20-byte hexadecimal address.
- Reject malformed input before calling the RPC.

### FR-2: Network safety
- Use the Elysium public mainnet RPC first: https://rpc.elysium.kinetiq.xyz.
- Fall back to Montra's documented gateway: https://montralaunch.com/api/rpc.
- Confirm eth_chainId is 99901 before inspecting.
- Never silently switch to a testnet or another chain.

### FR-3: Composite inspection
- Verify the address has deployed contract bytecode.
- Read Composite ERC-20 metadata and total supply.
- Read assets() and claimMask().
- Enforce the documented 1 to 16 asset limit.
- Display asset addresses, symbols when readable, decimals, and current balances held by the Composite.

### FR-4: Reward-leg mapping
- Bit i in claimMask maps to assets()[i].
- Display marked and unmarked assets distinctly.
- Do not invent a pending rewards amount from the Composite's existing token balance.

### FR-5: Read-only preflight
- Perform harvest(mask) through eth_call only.
- Simulate each marked bit independently, then simulate the full claimMask.
- Display simulation success or revert reason.
- A successful simulation means only that the call did not revert at simulation time. It does not prove rewards are owed or guarantee a later transaction will succeed.

### FR-6: Wallet-approved live harvest
- Harvest execution is explicit and user-triggered, never automatic.
- The wallet must be on Elysium (99901); the live claim mask must match the inspected mask; simulation from the connected account must pass before signing is requested.
- Do not ask for a seed phrase or private key. Do not request token approvals.
- The user pays network gas; show an indicative HYPE estimate from the precompile gas price first.
- Track the receipt and show before/after Composite balance changes. Do not present an eth_call result as a completed harvest.

### FR-7: Elysium ArbOS precompile intelligence
- Verify the RPC chain ID is exactly `99901` before accepting precompile data.
- Read `ArbGasInfo.getPricesInWei()` at `0x...006c` and decode all six `uint256` values in ABI order.
- Read `ArbSys.arbBlockNumber()` at `0x...0064`.
- Display the current L2 block, total L2 gas price, L1 calldata price per byte, and congestion component.
- Refresh independently of Composite inspection every 30 seconds.
- Show loading, verified, stale/unavailable and error states. Never imply the network prices are an exact fee quote for a harvest call.

## 6. UX and visual direction

Use the user's LunchDrop visual language as the design reference:
- Warm cream/paper base with charcoal ink.
- Bright yellow as the main accent and restrained orange for emphasis.
- Large left-aligned typography with a serif italic phrase.
- Decorative orbit rings and a floating inspection card in the hero.
- Small proof chips, crisp borders, and subtle entrance/float motion.
- Compact navigation and a visible network indicator.
- Responsive mobile layout with the input as the primary action.
- Avoid a generic analytics dashboard, excessive rounded cards, gradients, neon, fake charts, and placeholder balances.

## 7. Technical approach

- Next.js App Router and React.
- TypeScript.
- viem for Elysium JSON-RPC reads and eth_call simulations.
- Next.js route handler keeps RPC requests server-side.
- No database, authentication or analytics vendor required; wallet access uses the injected EIP-1193 provider directly.
- No environment variables are required for the documented public RPC.
- Uses the network's public Elysium RPC first, with the Montra gateway as a fallback because the Montra gateway returned HTTP 403 from the Vercel runtime during deployment verification.

## 8. Trust and safety rules

- Mainnet is clearly labeled.
- All onchain balances are labeled as balances held by the Composite, not pending rewards.
- The app distinguishes reward configuration from claimable reward amounts.
- All simulations are explicitly labeled read-only.
- The app says no transaction was sent.
- Factory provenance is checked with the CompositeFactory isComposite call and shown in the UI; unrecognised addresses are warned about, not blocked from inspection.

## 9. Out of scope

- Automatic keeper scheduling or background harvesting.
- Exact pending-reward amount estimation unless a verified reward-preview interface is added.
- Testnet deployment, since a Montra Composite testnet deployment has not been verified.
- Zap-in, zap-out, swaps, mint/redeem execution, or portfolio actions.

## 10. Acceptance criteria

- A valid Composite page link is accepted.
- Bedrock can be inspected on Elysium using live RPC data.
- The app displays actual onchain metadata, recipe assets, reward flags, and balances when those reads are available.
- The preflight button runs eth_call only and estimates gas.
- The catalogue lists factory-discovered Composites read live from Elysium.
- Inspection shows factory provenance, per-share holdings and recent Harvested events.
- No transaction is broadcast until the user approves it in their wallet.
- Invalid addresses, non-contract addresses, RPC failures, and unsupported contracts produce readable errors.
- Layout works on desktop and mobile.
- Production build completes on Vercel.

## 11. Demo script

1. Open HarvestMate: live counters, then Creator check (MONTRA switch OFF shows the stranded-forever warning) and the Stranded leaderboard.
2. Browse reward Composites: reward-enabled first, token images/avatars; search Bedrock.
3. Click **Inspect** on Bedrock; show the factory-verified badge, recipe, reward flags and per-share holdings.
4. Show recent Harvested events.
5. Click **Simulate harvest**; show per-leg and full-mask results plus the HYPE gas estimate.
6. Optionally connect a wallet to show the live harvest safety checks.

## 12. Known limitations

- A passing eth_call is a preflight result, not a reward amount or a successful onchain harvest.
- HarvestMate does not query a dedicated pending-rewards view because an exact, verified generic reward-amount interface is not part of the Composite ABI used here.
- The catalogue comes from Montra's public API with onchain verification and a factory-seed fallback; very new Composites may take a refresh to appear.
- Harvest history comes from Montra's activity API with an onchain event scan fallback.
- A live harvest requires an Elysium wallet and HYPE for gas.