# Earmark: pitch, submission text and demo script

## One line

**Earmark: money that arrives with a purpose.** Send money home for school fees, medicine or rent, and it can only be spent at verified merchants in those categories, with a public receipt for every payment.

## Tagline (under 100 characters)

Purpose-bound remittances on Stellar: school fees, medicine and rent, paid where they're meant to go.

## Submission text (paste into DoraHacks)

**The problem.** Families abroad send hundreds of billions of dollars home every year, and much of it is meant for something specific: a child's school term, a parent's prescriptions, the rent. Once it lands, the sender has no say and no proof. NGOs running cash-aid programmes face the same gap and spend heavily on paper vouchers and audits.

**What Earmark does.** A sponsor creates a plan on Stellar with spending envelopes, for example Education $300 a month, Health $100 a month and a small Cash allowance. The beneficiary pays verified schools, pharmacies, landlords and utilities straight from the plan by scanning a QR code. Payments to any other kind of merchant are rejected by the contract itself. Every payment produces a public receipt the sponsor can share. Sponsors can lock a plan for 3 to 12 months so support can't be withdrawn on a whim, and reclaim whatever is left afterwards.

**Who it's for.** Diaspora workers supporting family (first target corridors: UK and US to Nigeria, Ghana and Kenya), NGOs and churches running cash-aid programmes, employers paying education or health stipends, and the schools and pharmacies that want to be paid on time.

**How it's built.** Three Soroban contracts in Rust: a merchant registry with categories and operator approval, a vault that enforces envelopes, rolling per-period limits, commitment locks and receipts, and a testnet faucet. 41 contract tests. A React web app with Stellar Wallets Kit, typed clients generated from the wasm, a merchant payment desk with QR codes and payment links, public receipts and an operator console. All deployed on Stellar testnet by one script; contract IDs and example transactions are in the README.

**Why Stellar.** Stable-value assets, settlement in seconds for a fraction of a cent, and anchors that let merchants cash out to local currency. Those three things make a $12 prescription payment practical.

**Honest status.** Everything shown runs on testnet against the real contracts; the test dollar (TUSD) stands in for USDC, and the demo merchants are fictional. Merchant cash-out through anchors and NGO bulk funding are next on the roadmap.

## Demo video script (about 3 minutes)

Record at 1440×900 or 1920×1080, browser zoom 110%, Freighter on Testnet. Prepare two Freighter accounts: **Sponsor (Tunde, in London)** and **Family (Ada, in Lagos)**, both already set up with TUSD.

| Time | Screen | Say |
| --- | --- | --- |
| 0:00 | Landing page | "Every month, families abroad send money home for school fees, medicine and rent. Once it lands, there's no way to make sure it goes there. Earmark fixes that on Stellar." |
| 0:15 | Scroll to "How it works" | "A sponsor sets envelopes. The family spends them only at verified merchants. Every payment leaves a public receipt." |
| 0:25 | Connect as Tunde → New plan → School & health template | "I'm Tunde in London. I'll set up a plan for my sister Ada: 300 dollars a month for school, 100 for health, and 50 in cash for the little things." |
| 0:50 | Pick 3-month lock, deposit $900, sign | "I'm locking it for three months, so Ada knows the support is there for the whole term. One signature, and it's on Stellar." |
| 1:05 | Plan detail page | "Here's the plan: envelopes, balance, and the date the lock ends." |
| 1:15 | Switch to Ada → Plans I receive → Pay Greenfield Academy $120, memo "Term 2 fees" | "Now I'm Ada. I pay the school straight from the plan. The school gets dollars in seconds." |
| 1:35 | Open the receipt, copy link, open in a private window | "Every payment has a public receipt. Tunde can forward this to anyone. No wallet needed to view it." |
| 1:50 | Try paying Mama Nkechi Provisions | "What if Ada tries to spend school money at a grocery shop? The app won't allow it, and neither will the contract." |
| 2:00 | Withdraw $20 cash | "For bus fares and odds and ends, there's a small cash allowance." |
| 2:10 | Merchant desk: QR code, request amount, live payments | "Merchants get a payment desk: a QR code at the counter, payment links for invoices, and payments appearing live." |
| 2:25 | Operator console | "An operator approves merchants and can suspend a bad actor instantly. But no one, not even us, can move a plan's money anywhere else." |
| 2:35 | README: contract IDs, Stellar Expert | "Three Soroban contracts, 41 tests, all open source and live on testnet." |
| 2:45 | Landing hero | "Earmark. Money that arrives with a purpose." |

## Answers for judges' likely questions

* **Can't the merchant just give the beneficiary cash back?** A merchant who does that risks suspension by the operator, which stops all their Earmark income at once. Earmark reduces leakage to the level of shop-level fraud, which is far better than handing over unrestricted cash, and it gives sponsors receipts to spot patterns.
* **Who approves merchants?** The registry operator. For a pilot that's the Earmark team or a partner NGO; the contract also supports open enrollment for test programmes.
* **What stops Earmark taking the money?** There's no function that sends plan funds anywhere except to approved merchants, the beneficiary's cash allowance, or back to the sponsor.
* **Why not just pay the school directly?** Sponsors can (the sponsor can pay merchants from the plan too), but most spending is many small payments decided locally by the family. Earmark lets the family decide within limits, without asking each time.
