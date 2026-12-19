# Hand-over: getting Earmark live and submitted

This file is written for **Claude Code** (or any developer) picking up the repo, and for **you**, the entrant. Steps marked **YOU** need you personally: signing up, signing in, approving, or submitting. Claude Code must stop and ask you at each of those.

**Hackathon:** Stellar Hacks: Full Orbit (DoraHacks)
**Submission window closes:** Tue 29 Dec 2026, 20:00 UTC (21:00 in Lagos). Aim to submit by **Mon 28 Dec**.

**Judging weights (from the rules):** working product 30%, innovation 25%, market fit 25%, code quality 20%. Anything judges can't confirm counts as not done, so every claim below is backed by a link, a contract ID or a transaction hash.

**What the rules require in the submission:** a public GitHub repo; a README that says what it is, who it's for and how to run it, and is honest about anything mocked; a deployment on testnet or mainnet with contract IDs or transaction hashes; a "how to run" section or AGENTS.md. A live link is welcome. A video is optional but strongly recommended.

---

## 0. What's already done

* Three Soroban contracts with 41 passing tests, clippy clean, wasm built.
* Full React web app (11 screens), typecheck, lint, 20 tests and production build all pass.
* One-command testnet deploy and demo seeding script.
* README, AGENTS.md, CI workflow, Vercel and Netlify config, logo files.

**Done since:** the testnet deployment (18 Dec 2026), and a full click-through in a real browser with the built-in demo wallets (19 Dec 2026). **Not done:** the same click-through with a wallet extension such as Freighter; step 4 covers it.

---

## 1. Put the code on GitHub

**YOU:** have a GitHub account (free, github.com/signup) and sign in to GitHub inside Claude Code (`gh auth login`, or connect GitHub when it asks).

**Claude Code:**

```bash
cd earmark
git add -A
git commit -m "Earmark: purpose-bound remittances on Stellar"
gh repo create earmark --public --source=. --remote=origin --push
```

Then replace `YOUR_GITHUB_USERNAME` in `Cargo.toml` with the real username, commit and push. Check the Actions tab: both CI jobs (contracts, web) should pass. If the Stellar CLI download step fails, adjust the version in `.github/workflows/ci.yml` to the latest 30.x release.

The repo must be **public** for judging. Ask before making it public if you want to keep it private until submission day.

## 2. Deploy to Stellar testnet

No account sign-up needed: testnet identities are free and funded by Friendbot.

**Claude Code** (on your machine, which has internet access):

```bash
rustup target add wasm32v1-none
# install Stellar CLI 30.x if missing: https://developers.stellar.org/docs/tools/cli/install-cli
brew install jq   # or: sudo apt install jq
./scripts/deploy-testnet.sh
```

The script prints every contract ID and writes `deployments/testnet.json` and `web/.env.local`. It ends by proving that a payment to the wrong category is rejected.

Then:

1. Copy the four contract IDs into the **Deployed contracts** table in `README.md`.
2. Open each one on `https://stellar.expert/explorer/testnet/contract/<ID>` and check it shows.
3. From `deployments/testnet.log` or the explorer, pick 2–3 transaction hashes (the demo plan creation, a school payment, the cash withdrawal) and add them under the table as "Example transactions".
4. Commit `README.md` and `deployments/testnet.json` (the `.log` and `.env.local` are git-ignored on purpose) and push.

If Friendbot is rate-limited, wait a minute and rerun; the script reuses identities it already made.

## 3. Host the web app

Pick one. Vercel is simplest.

**YOU:** create a free account at vercel.com (sign up with GitHub), and approve Vercel's access to the `earmark` repo when it asks.

**Claude Code** (or you, in the Vercel dashboard):

1. Import the GitHub repo. `vercel.json` already sets the build command, output folder and single-page-app rewrites.
2. Add these environment variables (values from `web/.env.local`): `VITE_NETWORK`, `VITE_RPC_URL`, `VITE_NETWORK_PASSPHRASE`, `VITE_FRIENDBOT_URL`, `VITE_EXPLORER_URL`, `VITE_VAULT_ID`, `VITE_REGISTRY_ID`, `VITE_FAUCET_ID`, `VITE_TOKEN_ID`, `VITE_TOKEN_CODE`, `VITE_TOKEN_ISSUER`. None of these are secrets.
3. Deploy, then put the live URL in `README.md` under "Live app" and push.

Netlify works the same way with `netlify.toml`.

## 4. Click through the live app (30 minutes, do this before recording)

**YOU:** install the Freighter browser extension (freighter.app), create a wallet, write the recovery phrase down on paper, and switch it to **Testnet** in settings. Make a second account in Freighter for the "family member" role. Never share the recovery phrase with anyone, including Claude.

Walk through, fixing anything that breaks:

1. Landing page loads, stats show numbers from the chain.
2. Connect wallet → setup card → Activate → Add TUSD → Claim 500 TUSD.
3. Create plan → "School & health" template → second Freighter account as beneficiary → $300 deposit → 3-month lock.
4. Switch Freighter to the second account → Plans I receive → pay Greenfield Academy $50 → open the receipt link in a private window (it must load without a wallet).
5. Paste Mama Nkechi Provisions' address into the pay form → the app says "None of your plans has a Groceries envelope." (The deploy script already proved the contract itself rejects it too.)
6. Withdraw $10 cash.
7. Merchant desk: apply with a third account, show the QR, pay it from the plan via `/pay` link.
8. Operator console with the admin identity: approve or suspend a merchant. (To use the admin key in Freighter, run `stellar keys show earmark-admin` locally and import it into Freighter as a testnet-only account. Do this on your own machine only and never paste it anywhere else.)
9. Check on a phone: the layout is responsive.

## 5. Record the demo video (optional, recommended)

See `PITCH.md` for the 3-minute script. Record the screen with Loom, OBS or QuickTime, upload to YouTube as **Unlisted**, and add the link to the README.

**YOU:** the recording and the YouTube upload are yours. Uploading is a public post, so it's your call.

## 6. Submit on DoraHacks

**YOU:** all of this step. Claude Code can prepare the text but must not submit.

1. Sign in at dorahacks.io (free account) and open Stellar Hacks: Full Orbit.
2. Create a BUIDL: name **Earmark**, tagline from `PITCH.md`, the logo (`web/public/logo-mark.svg`, export to PNG at 512×512 if a PNG is required), the GitHub link, the live link, the video link.
3. Paste the description from `PITCH.md` ("Submission text").
4. Add the contract IDs and 2–3 transaction hashes.
5. Read and accept DoraHacks' terms yourself, then submit before **29 Dec 20:00 UTC**.

### Submission checklist

- [ ] GitHub repo is public and CI is green
- [ ] README has real contract IDs, example transaction hashes and the live link
- [ ] `deployments/testnet.json` committed
- [ ] Live app works end to end with a fresh Freighter testnet wallet
- [ ] Receipt page opens without a wallet
- [ ] Video uploaded (unlisted) and linked
- [ ] BUIDL submitted on DoraHacks with repo, live link, video, contract IDs
- [ ] Submitted before 29 Dec 2026, 20:00 UTC

## If you win

Prize payouts need you to complete an identity check (Didit) and a W-8BEN tax form within 14 days of the announcement. Both are yours to do personally. Entrants must be 18 or older.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `stellar contract build` fails with a target error | `rustup target add wasm32v1-none` |
| `Error(Contract, #9)` when paying | The merchant isn't active. Approve it in the Operator console, or redeploy with open enrollment (the script already does). |
| `Error(Contract, #10)` when paying | The plan has no envelope for that merchant's category. That's the product working. |
| Wallet says "trustline missing" | Use the setup card's "Add TUSD" step. |
| Blank page after a refresh on a deep link when hosted | The SPA rewrite is missing; check `vercel.json` / `netlify.toml` were picked up. |
| App shows "Contracts not configured" | The `VITE_*` contract variables are not set in the host. |
