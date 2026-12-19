# AGENTS.md

Notes for AI coding agents (Claude Code, Codex, Cursor and others) working on Earmark.

## What this is

Purpose-bound payments on Stellar. Three Soroban contracts in `contracts/` and a React app in `web/`. Read `README.md` first for the product.

## Commands

| Task | Command (from repo root unless noted) |
| --- | --- |
| Contract tests | `cargo test` |
| Lint contracts | `cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings` |
| Build wasm | `stellar contract build` (plain `cargo build --target wasm32...` is refused by soroban-sdk 30) |
| Regenerate TS clients | `./scripts/bindings.sh` (after `stellar contract build`) |
| Deploy to testnet | `./scripts/deploy-testnet.sh` (writes `deployments/testnet.json` and `web/.env.local`) |
| Web dev server | `cd web && npm run dev` |
| Web checks | `cd web && npm run lint && npm test && npm run build` |

Toolchain: Rust stable + `wasm32v1-none`, Stellar CLI 30.x, Node 22.12+, `jq`.

## Layout

* `contracts/vault/src/lib.rs`: plans, envelopes, spending windows, receipts. Errors are numbered `Error` variants; the web app maps them in `web/src/lib/errors.ts`, so keep both in sync.
* `contracts/registry/src/lib.rs`: merchants and categories. The vault only calls `active_category`.
* `contracts/faucet/src/lib.rs`: testnet faucet.
* `web/src/contracts/*.ts`: generated, do not edit by hand.
* `web/src/lib/chain.ts`: every RPC read and write goes through here.
* `web/src/lib/wallet.tsx`: Stellar Wallets Kit setup, and switching to the demo wallets.
* `web/src/lib/demo.ts`: the two throwaway testnet wallets behind "Try the demo". Testnet only.
* `web/src/pages/*`: one file per screen. `web/src/components/ui.tsx` holds the design system pieces.

## Conventions

* Amounts are `i128` with 7 decimals everywhere (contract, CLI and `web/src/lib/format.ts`).
* Categories are a unit enum; in TS they look like `{ tag: "Education", values: undefined }`.
* Never commit secrets. Identities live in the Stellar CLI key store; `.env.local` is git-ignored. Only public contract IDs and public addresses go in `deployments/testnet.json`.
* Keep UI copy plain and friendly. The brand colours and fonts are Tailwind tokens in `web/src/styles.css`.
* Any contract change needs a test in the matching `test.rs`, a wasm rebuild, regenerated bindings and a redeploy.
