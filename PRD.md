# HarvestMate

## Product requirements document

**Version:** 1.0  
**Status:** MVP scope  
**Competition:** Montra Holidays Builders  
**Network:** Elysium mainnet, chain ID 99901  
**Primary demo Composite:** Bedrock  
**Reference:** https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806

## 1. Product summary

HarvestMate is a read-only Composite reward inspection and harvest preflight tool for Montra. A user pastes a Composite page URL or contract address. HarvestMate reads the Composite's asset recipe and reward claim mask, maps marked reward legs to the correct underlying assets, and runs non-broadcasting simulations of the harvest call.

The MVP is deliberately non-custodial and read-only. It does not ask for a wallet connection, approval, private key, gas balance, or signature. It does not send transactions.

## 2. Problem

Montra Composites can hold tokens that pay holder rewards. When a Composite is created, the creator can mark which underlying tokens should have their rewards collected. Those marks are fixed in the Composite. Rewards collected by the Composite remain inside it and increase the underlying holdings per share.

A user looking at a Composite needs a quick way to answer:
- Which assets are in its fixed recipe?
- Which assets were marked for reward collection?
- Does the current harvest call simulate successfully?
- Does any individual marked leg revert when tested separately?

The MVP focuses on making this state understandable before a user takes action.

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

### FR-6: No transaction execution in the MVP
- Do not call wallet.writeContract, eth_sendRawTransaction, eth_sendTransaction, or any transaction submission method.
- Do not ask for a seed phrase or private key.
- Do not request token approvals.
- Do not add gas costs or fees to the user's balance.
- Do not present an eth_call result as a completed harvest.

### FR-7: Elysium ArbOS precompile intelligence\n- Verify the RPC chain ID is exactly `99901` before accepting precompile data.\n- Read `ArbGasInfo.getPricesInWei()` at `0x...006c` and decode all six `uint256` values in ABI order.\n- Read `ArbSys.arbBlockNumber()` at `0x...0064`.\n- Display the current L2 block, total L2 gas price, L1 calldata price per byte, and congestion component.\n- Refresh independently of Composite inspection every 30 seconds.\n- Show loading, verified, stale/unavailable and error states. Never imply the network prices are an exact fee quote for a harvest call.\n\n## 6. UX and visual direction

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
- No database, authentication, analytics vendor, or wallet SDK required for this MVP.
- No environment variables are required for the documented public RPC.
- Uses the network's public Elysium RPC first, with the Montra gateway as a fallback because the Montra gateway returned HTTP 403 from the Vercel runtime during deployment verification.

## 8. Trust and safety rules

- Mainnet is clearly labeled.
- All onchain balances are labeled as balances held by the Composite, not pending rewards.
- The app distinguishes reward configuration from claimable reward amounts.
- All simulations are explicitly labeled read-only.
- The app says no transaction was sent.
- Factory provenance is not independently attested by this MVP; it reports that it read a Composite-compatible interface.

## 9. Out of scope for MVP

- Automatic keeper scheduling or background harvesting.
- Reward amount estimation unless a verified reward-preview interface is added.
- Real transaction execution.
- Wallet connection and approvals.
- Composite discovery/indexing across all Montra addresses.
- Testnet deployment, since a Montra Composite testnet deployment has not been verified.
- Zap-in, zap-out, swaps, or portfolio actions.

## 10. MVP acceptance criteria

- A valid Composite page link is accepted.
- Bedrock can be inspected on Elysium using live RPC data.
- The app displays actual onchain metadata, recipe assets, reward flags, and balances when those reads are available.
- The preflight button runs eth_call only.
- No transaction is broadcast and no wallet is requested.
- Invalid addresses, non-contract addresses, RPC failures, and unsupported contracts produce readable errors.
- Layout works on desktop and mobile.
- Production build completes on Vercel.

## 11. Demo script

1. Open HarvestMate.
2. Leave the Bedrock Composite URL in the input.
3. Click **Inspect Composite**.
4. Show the live asset recipe and reward flag mapping.
5. Explain that the claim mask, not the Composite's name, determines which assets have reward collection enabled.
6. Click **Simulate harvest**.
7. Show the per-leg and full-mask preflight results.
8. Point out the read-only notice: no wallet connection, approvals, gas, or transaction are used.

## 12. Known limitations

- A passing eth_call is a preflight result, not a reward amount or a successful onchain harvest.
- The MVP does not query a dedicated pending-rewards view because an exact, verified generic reward-amount interface is not part of the Composite ABI used here.
- Factory provenance is not checked in this version.
- A real transaction would require a separate explicit execution feature, an Elysium wallet, and HYPE for gas.