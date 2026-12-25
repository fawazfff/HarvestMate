# HarvestMate

![HarvestMate](docs/images/social-preview.svg)

**See what your Montra Composite can earn.**

Before you create a basket, HarvestMate warns which rewards you'd strand forever. For baskets that already exist, it shows what's stranded and safely collects what can still be saved.

Live app: https://harvestmate.vercel.app  
Demo thread (video): https://x.com/fawaztechyt_/status/2136473800946622603  
Built for the [Montra Composites competition](https://composites.montramarkets.xyz/competition) on Elysium.

## The idea, in plain words

A **Composite** is a basket of tokens. You hold one share token, and behind it sits a fixed mix of other tokens.

Some of those tokens pay **rewards to their holders**. But a Composite can only collect those rewards if it was set up that way when it was created. If nobody marked a token for reward collection at creation, its rewards are lost for good. That setting is stored onchain as a **claim mask**: one on/off switch per token in the basket.

That information is hard to see at a glance. So HarvestMate answers three simple questions for every Composite:

1. **Which Composites can collect rewards, and from which tokens?**
2. **What is inside this Composite, and what does one share hold?**
3. **Does collecting (the "harvest") actually work right now, and what would it cost?**

And when you are ready, it lets you run the harvest yourself, with your own wallet approving the transaction.

HarvestMate stops rewards getting stranded, and rescues the ones that can still be collected. Of the **56 Composites** on Elysium, **28 are reward-enabled**, and there are **15 stranded reward legs across 6 Composites** (checked 25 Dec 2026), rewards those baskets can never collect because a switch was left off at creation. The **Stranded** tab ranks them. The **Creator check** tab is the prevention side: pick tokens for a planned Composite, set the switches, and get warned before a mistake gets locked in forever, with the recommended claim mask ready to copy.

## How to use it

No account, no wallet needed to look around.

1. **Browse.** The home screen lists every Composite on Elysium, reward-enabled ones first, with token images (generated avatars where Montra has none, so nothing is a blank tile). Search by name or reward token, sort by reward legs, held value or holders, and star the ones you care about to keep a watchlist on your device. Baskets sharing a name are flagged, since names prove nothing.
2. **Inspect.** Click any Composite (or paste a Montra link or contract address). You will see:
   - a **factory-verified** badge if Montra's CompositeFactory confirms it is real,
   - the tokens inside, which ones have reward collection switched on, current balances, and what **one share** holds,
   - market value per share, holders, how far the trading pool price has drifted from share value, and warnings for **stranded rewards** that can never be collected,
   - past harvests, with the amounts that were collected.
3. **Test.** "Simulate harvest" runs the exact harvest call against the live chain without sending anything. It checks each reward token separately and all together, and estimates the fee in HYPE.
4. **Check the stranded leaderboard** to see which baskets already lost rewards for good, or use **Creator check** before creating your own Composite.
5. **Collect.** Connect your wallet (Elysium network), and HarvestMate re-checks the settings, re-runs the test from your account, and only then asks your wallet to approve. After it confirms, you see exactly which balances changed.

You can also share any inspection as a link, for example:
https://harvestmate.vercel.app/?c=0x78688be7f30a2c57614ea3ac62ad48bcc8c69806 (Bedrock)

## One-minute judge walkthrough

1. Open https://harvestmate.vercel.app — live counters show 56 Composites, 28 reward-enabled.
2. Click **Browse reward Composites**: the catalogue opens, reward-enabled first, with the checked-at time and block. Search Bedrock and click **Inspect**: factory-verified badge, MONTRA reward switch on, what one share holds, market panel and harvest history.
3. Click **Simulate harvest**: per-leg and full results plus the gas estimate in HYPE. No wallet needed until you choose to collect.
4. Click **Stranded**: 15 stranded reward legs across 6 Composites, ranked, Hypra Top Montra first with 10.
5. Click **Creator check**, add MONTRA, flip its switch OFF: the stranded-forever warning appears. Flip it ON for the safe verdict and recommended claim mask. Paste an unknown token address and it warns unknown, never safe.

## Good to know

- **"Reward enabled" does not mean rewards are waiting.** It means the Composite is allowed to collect that token's rewards. Whether anything is waiting depends on the token.
- **Balances are not pending rewards.** The amounts shown are what the Composite currently holds.
- **Collect before you redeem.** Redeeming shares does not collect waiting rewards first, so harvest first if you want your part of them.
- **Names prove nothing.** Anyone can name a Composite anything. HarvestMate checks the address against Montra's factory and warns you if it is not recognised.
- **Nothing is automatic.** HarvestMate never sends a transaction on its own. Every harvest needs your wallet's approval, and you pay the network fee.

## How it works under the hood

- **Catalogue:** Montra's public API (the same one the Composites site runs on) lists every Composite. HarvestMate then verifies each one's claim mask directly on Elysium before calling it reward-enabled. If that API is down, it falls back to a seed list extended by scanning the CompositeFactory's creation logs.
- **Inspection:** reads the Composite contract itself: recipe (`assets()`), claim mask, balances, and per-share holdings (`previewRedeem`). Provenance comes from the factory's `isComposite()`.
- **Harvest history:** Montra's activity API for collected amounts, with an onchain `Harvested` event scan as fallback.
- **Simulation:** `eth_call` against the live chain, per reward leg and for the full mask, plus a gas estimate.
- **Elysium precompiles:** the network panel reads ArbGasInfo (`0x...006c`) for live gas prices and ArbSys (`0x...0064`) for the block number, after checking the chain ID is `99901`. The total gas price is what prices your harvest estimate in HYPE.
- **Safety checks before signing:** correct network, claim mask unchanged since inspection, simulation passing from your account. No token approvals are ever requested.

## Run it yourself

You need Node.js 22 or newer.

    npm install
    npm run dev

Then open http://localhost:3000.

Checks:

    npm test        # unit tests
    npm run lint    # ESLint
    npm run build   # production build
    npm start       # serve the production build

## Network details

| Setting | Value |
| --- | --- |
| Network | Elysium |
| Chain ID | 99901 |
| Gas token | HYPE |
| RPCs (fallback order) | https://rpc.elysium.kinetiq.xyz, https://rpc.montramarkets.xyz, https://montralaunch.com/api/rpc |
| CompositeFactory | 0x8263e6da770ee872c48a57e934fc633f519205ab |

## More docs

- [SUBMISSION.md](SUBMISSION.md) — the competition submission write-up.
- [PRD.md](PRD.md) — product requirements and scope.
- [DESIGN.md](DESIGN.md) — the chosen blue design and its guardrails.

![How HarvestMate works](docs/images/architecture.svg)

## License

MIT — see [LICENSE](LICENSE).
