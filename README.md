# HarvestMate

**Inspect the reward settings inside a Montra Composite. Preflight its harvest path without connecting a wallet or sending a transaction.**

HarvestMate is a read-only builder tool for Montra Composites on Elysium.

## Demo

The default sample is Bedrock:

https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806

Paste that link into the app, inspect the onchain recipe and claim mask, then run the read-only harvest preflight.

## What it does

- Accepts a Montra Composite URL or contract address.
- Reads live contract state from Elysium (chain ID 99901).
- Displays the fixed asset recipe and current token balances held by the Composite.
- Maps claimMask bits to the corresponding assets.
- Simulates individual marked reward legs and the full harvest call with eth_call.
- Clearly labels the result as a simulation. It never submits a transaction.

## Run locally

Requirements: Node.js 20.9 or newer.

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

The public RPC URL and network settings come from Montra's developer documentation.

## Safety

This MVP is read-only. It does not connect a wallet, request approvals, sign messages, broadcast transactions, or spend gas. A passing simulation is not proof that rewards are owed and is not a completed harvest.

## Project docs

See PRD.md for the complete product requirements, MVP boundaries, acceptance criteria, and demo script.

## Built with

Next.js, React, TypeScript, and viem.