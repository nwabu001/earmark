<p align="center">
  <img src="web/public/logo.svg" alt="Earmark" width="260" />
</p>

<p align="center"><b>Money that arrives with a purpose.</b><br/>
Purpose-bound remittances and aid on Stellar: send money home for school fees, medicine or rent, and it can only be spent at verified merchants in those categories, with a public receipt for every payment.</p>

<p align="center">
  <a href="#run-it-locally">Run it</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#deployed-contracts">Contract IDs</a> ·
  <a href="#honest-status">Status</a>
</p>

---

## The problem

Hundreds of billions of dollars a year are sent home to families in Africa, South Asia and Latin America, and a large share of it is meant for something specific: a child's school term, a parent's prescriptions, the rent. The sender has no say once the money lands. Families end up in awkward conversations ("did the fees get paid?"), senders pay schools and hospitals directly through slow wires, and NGOs running cash-aid programs spend heavily on paper vouchers and audits to prove funds went where donors intended.

## What Earmark does

Earmark is a Soroban vault that holds money **on behalf of** a beneficiary and lets them spend it only in the categories the sponsor chose.

| Who | What they get |
| --- | --- |
| **Sponsor** (diaspora worker, parent, NGO, employer) | Create a plan with up to 8 *envelopes*, e.g. Education $300/month, Health $100/month, Cash $50/month. Top it up any time. Optionally lock it for 3–12 months so it can't be pulled back on a whim. Watch every receipt live. |
| **Beneficiary** (family member, student, aid recipient) | Pay any verified merchant straight from the plan by scanning a QR or opening a payment link. A small Cash envelope keeps flexibility for bus fares and odds and ends. |
| **Merchant** (school, pharmacy, landlord, grocer, utility) | Register once with a category, get a payment desk with QR codes and payment links, and receive stable-value tokens instantly with on-chain receipts. |
| **Operator** (Earmark or an NGO running a program) | Approves merchants, can suspend bad actors, can pause the vault in an emergency. Cannot move anyone's money. |

Every payment produces a public receipt page (`/receipt/:plan/:seq`) that a sponsor can share with a donor, an auditor or a relative.

### Why on Stellar

* **Stable value and real cash-out**: plans hold a Stellar asset (TUSD on testnet; USDC or a local stablecoin on mainnet), and merchants can sell it at existing Stellar anchors for local currency.
* **Rules enforced by code, not trust**: category limits, per-period spending windows and commitment locks live in the Soroban contract, so neither the beneficiary nor Earmark can route money elsewhere.
* **Cents in fees, seconds to settle**, which matters when the payment is a $12 prescription.

## How it works

```
 Sponsor ──create_plan / fund──▶  ┌──────────────┐  ◀── apply / approve ── Merchant, Operator
                                  │ Earmark Vault │ ───── active_category ────▶ Merchant Registry
 Beneficiary ───── spend ───────▶ │  (holds TUSD) │
                                  └──────┬────────┘
                                         │ token.transfer
                                         ▼
                                     Merchant
```

Three Soroban contracts (Rust, `soroban-sdk` 30):

| Contract | Role |
| --- | --- |
| `contracts/registry` | Merchant directory. Each merchant has one category (Education, Health, Housing, Utilities, Groceries, Transport, Business) and a status (Pending, Active, Suspended). Open enrollment can be switched on for pilots. |
| `contracts/vault` | Plans, envelopes and payments. `spend` asks the registry for the merchant's live category, checks the envelope and its rolling period window, moves tokens to the merchant and writes a receipt. `withdraw_cash` draws on the optional Cash envelope. `reclaim` and `close_plan` return unspent funds to the sponsor once any commitment lock has passed. |
| `contracts/faucet` | Testnet-only helper that hands out 500 TUSD per hour so judges and testers can try the app without asking anyone. |

Key rules enforced on-chain (see `contracts/vault/src/lib.rs`):

* 1–8 envelopes per plan, no duplicate categories, positive limits.
* Beneficiary spending is capped per envelope per period (weekly, fortnightly or monthly, any length from 1 hour to 366 days). The sponsor can also pay merchants directly from the plan and is not capped.
* A commitment lock (up to two years) stops the sponsor reclaiming money early; it can only ever be extended, never shortened.
* A suspended merchant stops receiving payments immediately, because the vault checks the registry on every payment.
* Title ≤ 48 characters, memo ≤ 64 characters, list endpoints paginated (≤ 50 per page).
* Admin can pause payments and upgrade wasm, but there is no function that moves a plan's funds anywhere except to its merchants, its beneficiary's Cash allowance or back to its sponsor.

### The web app (`web/`)

React 19 + Vite + Tailwind v4, Stellar Wallets Kit (Freighter, xBull, Albedo, LOBSTR, Hana, Rabet and more), `@stellar/stellar-sdk` 17 with typed contract clients generated from the wasm.

| Screen | Path |
| --- | --- |
| Landing page with live on-chain stats | `/` |
| Overview: your account, plans you fund and plans you receive | `/app` |
| Guided first-time setup (activate, add TUSD trustline, claim test dollars) | on every app page until done |
| Create a plan (templates, envelopes, period, deposit, lock) | `/app/plans/new` |
| Plan detail: envelopes, receipts, top up, pay, cash, edit limits, extend or reclaim | `/app/plans/:id` |
| Plans I send / plans I receive | `/app/send`, `/app/family` |
| Merchant: apply, then a payment desk with QR codes, payment requests and live incoming payments | `/app/merchant` |
| Pay from a link or QR | `/pay?to=…&amount=…&memo=…` |
| Public merchant directory | `/directory` |
| Public receipt | `/receipt/:plan/:seq` |
| Operator console (approve and suspend merchants, pause) | `/app/operator` |

## Run it locally

### Prerequisites

* Rust (stable) with the `wasm32v1-none` target: `rustup target add wasm32v1-none`
* [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.x (`stellar --version`)
* Node.js 22.12 or newer
* `jq`
* Optional: a browser wallet such as [Freighter](https://www.freighter.app/) switched to **Testnet** (the built-in demo wallets work without one)

### 1. Test and build the contracts

```bash
cargo test              # 41 unit tests across the three contracts
stellar contract build  # writes target/wasm32v1-none/release/earmark_*.wasm
```

### 2. Deploy to testnet (one command)

```bash
./scripts/deploy-testnet.sh
```

This creates testnet identities in the Stellar CLI's own key store (`~/.config/stellar`, never in this repo), deploys the registry, the TUSD asset contract, the vault and the faucet, fills the faucet, registers six demo merchants in Lagos, Accra and Nairobi, creates a demo plan with real payments, checks that a payment to the wrong category is rejected, and writes:

* `deployments/testnet.json`: every contract ID and demo address
* `web/.env.local`: the frontend configuration

Use `SEED_DEMO=0` to deploy contracts only.

### 3. Run the app

```bash
cd web
npm install
npm run dev     # http://localhost:5173
```

Open the app, connect a testnet wallet, and the setup card walks you through activating the account, adding the TUSD trustline and claiming 500 test dollars. Then create a plan for a second wallet and pay one of the demo merchants from it.

### Regenerating contract clients

After changing a contract: `stellar contract build && ./scripts/bindings.sh` regenerates `web/src/contracts/*.ts`.

### Checks

```bash
cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test
cd web && npm run lint && npm test && npm run build
```

GitHub Actions runs the same checks on every push (`.github/workflows/ci.yml`).

## Deployed contracts

Testnet, deployed by `scripts/deploy-testnet.sh`. Full details in [`deployments/testnet.json`](deployments/testnet.json).

| Contract | ID |
| --- | --- |
| Vault | [`CBNLHC5EWX3BRZJHUDI6X2LWXK2UJLSQ4LKSIWPRGZUPLYBEE35QSX33`](https://stellar.expert/explorer/testnet/contract/CBNLHC5EWX3BRZJHUDI6X2LWXK2UJLSQ4LKSIWPRGZUPLYBEE35QSX33) |
| Merchant registry | [`CBQ5Y4TJWFGDNHVYL4CKCQSRGNSZ57KH66FTYHXJEUOK4RDLRF37X3VJ`](https://stellar.expert/explorer/testnet/contract/CBQ5Y4TJWFGDNHVYL4CKCQSRGNSZ57KH66FTYHXJEUOK4RDLRF37X3VJ) |
| TUSD asset contract | [`CBZTVQHARRSIF5XABN3IWJF5FRSWPYGEP4NKRXD5XCUUHOJVE2KF4VV2`](https://stellar.expert/explorer/testnet/contract/CBZTVQHARRSIF5XABN3IWJF5FRSWPYGEP4NKRXD5XCUUHOJVE2KF4VV2) |
| Faucet | [`CDTJKABWG764WHNEKRUEMIH5LC4APWAIKXLW5SOZ43A5ZCKS5ERWLBXZ`](https://stellar.expert/explorer/testnet/contract/CDTJKABWG764WHNEKRUEMIH5LC4APWAIKXLW5SOZ43A5ZCKS5ERWLBXZ) |

Example transactions:

* Demo plan created and funded with $900: [`a9cef93ff2b6…`](https://stellar.expert/explorer/testnet/tx/a9cef93ff2b6600f49be5caac01dfcfe09b8de9b5e64a346cd1838d6199a7cfc)
* Family pays Greenfield Academy $120 (Education): [`bb3f5ab30c01…`](https://stellar.expert/explorer/testnet/tx/bb3f5ab30c0128a8ee29f9dd5ac90949d6e120103d6b0c5064005def3b4cdcb9)
* Family pays CarePoint Pharmacy $35 (Health): [`1e356e54f81d…`](https://stellar.expert/explorer/testnet/tx/1e356e54f81d0f7e60e026e21269a8728ec26cdbc4a2d69fab8dc89b842c8e76)
* Family withdraws $20 cash allowance: [`e416613e6b7c…`](https://stellar.expert/explorer/testnet/tx/e416613e6b7ca0ce085da6a626e5c3444efd14ac2c34ca760377fa1f45b4b82c)

Live app: https://earmark-67x.pages.dev

Demo video (under 2 minutes): https://youtu.be/_HGQm_fpRRk

**Try it in a minute, without a wallet:** press *Try the demo* on the home page. It makes two throwaway testnet wallets in your browser, Tunde (sending) and Ada (receiving), gives Tunde 500 test dollars, and lets you switch between them to see both sides. Every action is a real transaction on the contracts above.

## Honest status

* **Real**: all three contracts, their 41 tests, the testnet deploy script, and the full web app, which reads and writes the deployed contracts through a real wallet or the built-in demo wallets. Nothing in the app is mocked.
* **Demo wallets**: the two demo keys are made in the browser, kept in its local storage and used on testnet only. They are for trying the app, not for holding real money.
* **Test money**: plans hold TUSD, a test dollar issued by the deploy script. On mainnet the vault would be deployed with USDC or a local stablecoin; no code change is needed, only the token address.
* **Demo data**: the six merchants seeded by the deploy script are fictional businesses.
* **Not built yet**: anchor cash-out for merchants (SEP-24) is linked out rather than built in; merchant KYC is an operator approval step rather than an integrated identity check; there is no mobile app.

## Roadmap

1. Mainnet pilot with USDC and one school plus one pharmacy in Lagos.
2. SEP-24 cash-out button inside the merchant desk.
3. NGO mode: one sponsor funds hundreds of beneficiaries from a CSV, with a donor report built from on-chain receipts.
4. SMS payment links for beneficiaries on feature phones.

## Repository layout

```
contracts/registry   Merchant directory contract + tests
contracts/vault      Plans, envelopes and payments contract + tests
contracts/faucet     Testnet faucet contract + tests
scripts/             deploy-testnet.sh, bindings.sh
deployments/         Contract IDs written by the deploy script
web/                 React app (src/pages, src/components, src/lib, src/contracts)
AGENTS.md            Notes for AI coding agents working on this repo
HANDOVER.md          Steps to deploy, host and submit
PITCH.md             Pitch, submission text and demo-video script
```

## License

MIT
