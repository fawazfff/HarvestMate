# HarvestMate

**See what your Montra Composite can earn.**

[![HarvestMate: see what your Composite can earn](docs/images/social-preview.svg)](https://harvestmate.vercel.app)

[![Live app](https://img.shields.io/badge/live-harvestmate.vercel.app-2868e8)](https://harvestmate.vercel.app)
[![Montra Composites competition](https://img.shields.io/badge/Montra-Composites_competition-101b35)](https://composites.montramarkets.xyz/competition)
[![Elysium chain 99901](https://img.shields.io/badge/Elysium-chain_99901-21a779)](https://harvestmate.vercel.app)
[![Unit tests](https://img.shields.io/badge/unit_tests-15-536582)](#run-it-yourself)

Live app: https://harvestmate.vercel.app
Built for the [Montra Composites competition](https://composites.montramarkets.xyz/competition) on Elysium.

At the last live check on 25 December 2026, the catalogue tracked **56 Composites, 28 of them reward-enabled**. Those numbers move as new Composites launch; the app reads them live rather than hard-coding them.

## Judge walkthrough, about a minute

No account and no wallet are needed for steps 1 to 4.

1. Open https://harvestmate.vercel.app and click **Browse reward Composites**. Reward-enabled Composites come first, each claim mask verified on Elysium.
2. Search a reward token, for example `MONTRA`, or star a Composite to watchlist it on your device.
3. Click **See a live example: Bedrock** on the home screen, or open the [Bedrock deep link](https://harvestmate.vercel.app/?c=0x78688be7f30a2c57614ea3ac62ad48bcc8c69806). Check the factory-verified badge, the MONTRA reward flag, and what one share holds.
4. Click **Simulate harvest**. Each reward leg and the full claim mask are tested against the live chain, with the fee estimated in HYPE from the ArbGasInfo precompile.
5. Optional: connect a wallet on Elysium to see the live harvest panel. HarvestMate re-checks the mask and simulates from your account before your wallet is ever asked to approve. Nothing is sent automatically.

## The idea, in plain words

A **Composite** is a basket of tokens. You hold one share token, and behind it sits a fixed mix of other tokens.

Some of those tokens pay **rewards to their holders**. But a Composite can only collect those rewards if it was set up that way when it was created. If nobody marked a token for reward collection at creation, its rewards are lost for good. That setting is stored onchain as a **claim mask**: one on/off switch per token in the basket.

That information is hard to see at a glance. So HarvestMate answers three simple questions for every Composite:

1. **Which Composites can collect rewards, and from which tokens?**
2. **What is inside this Composite, and what does one share hold?**
3. **Does collecting (the "harvest") actually work right now, and what would it cost?**

And when you are ready, it lets you run the harvest yourself, with your own wallet approving the transaction.

## How to use it

No account, no wallet needed to look around.

1. **Browse.** The home screen lists every Composite on Elysium, reward-enabled ones first. Search by name or reward token, sort by reward legs, held value or holders, and star the ones you care about to keep a watchlist on your device.
2. **Inspect.** Click any Composite (or paste a Montra link or contract address). You will see:
   - a **factory-verified** badge if Montra's CompositeFactory confirms it is real,
   - the tokens inside, which ones have reward collection switched on, current balances, and what **one share** holds,
   - market value per share, holders, how far the trading pool price has drifted from share value, and warnings for **stranded rewards** that can never be collected,
   - past harvests, with the amounts that were collected.
3. **Test.** "Simulate harvest" runs the exact harvest call against the live chain without sending anything. It checks each reward token separately and all together, and estimates the fee in HYPE.
4. **Collect.** Connect your wallet (Elysium network), and HarvestMate re-checks the settings, re-runs the test from your account, and only then asks your wallet to approve. After it confirms, you see exactly which balances changed.

You can also share any inspection as a link, for example:
https://harvestmate.vercel.app/?c=0x78688be7f30a2c57614ea3ac62ad48bcc8c69806 (Bedrock)

## Good to know

- **"Reward enabled" does not mean rewards are waiting.** It means the Composite is allowed to collect that token's rewards. Whether anything is waiting depends on the token.
- **Balances are not pending rewards.** The amounts shown are what the Composite currently holds.
- **Collect before you redeem.** Redeeming shares does not collect waiting rewards first, so harvest first if you want your part of them.
- **Names prove nothing.** Anyone can name a Composite anything. HarvestMate checks the address against Montra's factory and warns you if it is not recognised.
- **Nothing is automatic.** HarvestMate never sends a transaction on its own. Every harvest needs your wallet's approval, and you pay the network fee.

## How it works under the hood

![HarvestMate architecture: Montra API and Elysium reads feed the catalogue and inspector, simulation prices gas from ArbGasInfo, and harvest needs wallet approval](docs/images/architecture.svg)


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
- [DESIGN.md](DESIGN.md) — the chosen blue design direction; read before touching UI.
- [docs/images/social-preview.svg](docs/images/social-preview.svg) — social preview artwork (also served live as the site's Open Graph image).
