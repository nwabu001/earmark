# Earmark: pitch, submission text and demo script

## One line

**Earmark: money that arrives with a purpose.** Send money home for school fees, medicine or rent, and it can only be spent at verified merchants in those categories, with a public receipt for every payment.

## Tagline (under 100 characters)

Purpose-bound remittances on Stellar: school fees, medicine and rent, paid where they're meant to go.

## Submission text (paste into DoraHacks)

**The problem.** Families abroad send hundreds of billions of dollars home every year, and much of it is meant for something specific: a child's school term, a parent's prescriptions, the rent. Once it lands, the sender has no say and no proof. NGOs running cash-aid programmes face the same gap and spend heavily on paper vouchers and audits.

**What Earmark does.** A sponsor creates a plan on Stellar with spending envelopes, for example Education $300 a month, Health $100 a month and a small Cash allowance. The beneficiary pays verified schools, pharmacies, landlords and utilities straight from the plan by scanning a QR code. Payments to any other kind of merchant are rejected by the contract itself. Every payment produces a public receipt the sponsor can share. Sponsors can lock a plan for 3 to 12 months so support can't be withdrawn on a whim, and reclaim whatever is left afterwards.

**Who it's for.** Diaspora workers supporting family (first target corridors: UK and US to Nigeria, Ghana and Kenya), NGOs and churches running cash-aid programmes, employers paying education or health stipends, and the schools and pharmacies that want to be paid on time.

**How it's built.** Three Soroban contracts in Rust: a merchant registry with categories and operator approval, a vault that enforces envelopes, rolling per-period limits, commitment locks and receipts, and a testnet faucet. 41 contract tests. A React web app with Stellar Wallets Kit, plus one-click demo wallets so anyone can try both sides without installing anything, typed clients generated from the wasm, a merchant payment desk with QR codes and payment links, public receipts and an operator console. All deployed on Stellar testnet by one script; contract IDs and example transactions are in the README.

**Why Stellar.** Stable-value assets, settlement in seconds for a fraction of a cent, and anchors that let merchants cash out to local currency. Those three things make a $12 prescription payment practical.

**Honest status.** Everything shown runs on testnet against the real contracts; the test dollar (TUSD) stands in for USDC, and the demo merchants are fictional. Merchant cash-out through anchors and NGO bulk funding are next on the roadmap.

## Demo video

A narrated walkthrough of the live app on testnet, recorded with the built-in demo wallets: the sender creates and locks a plan, the family member pays a school, the public receipt opens, a grocery payment is refused, and a little pocket money is withdrawn. Every step is a real testnet transaction; parts that waited on the network are sped up and say so on screen.

## Answers for judges' likely questions

* **Can't the merchant just give the beneficiary cash back?** A merchant who does that risks suspension by the operator, which stops all their Earmark income at once. Earmark reduces leakage to the level of shop-level fraud, which is far better than handing over unrestricted cash, and it gives sponsors receipts to spot patterns.
* **Who approves merchants?** The registry operator. For a pilot that's the Earmark team or a partner NGO; the contract also supports open enrollment for test programmes.
* **What stops Earmark taking the money?** There's no function that sends plan funds anywhere except to approved merchants, the beneficiary's cash allowance, or back to the sponsor.
* **Why not just pay the school directly?** Sponsors can (the sponsor can pay merchants from the plan too), but most spending is many small payments decided locally by the family. Earmark lets the family decide within limits, without asking each time.
