//! # Earmark Vault
//!
//! Purpose-bound money on Stellar.
//!
//! A **sponsor** (for example a nurse in London supporting her parents in
//! Lagos) opens a **plan** for a **beneficiary** and funds it with a
//! stablecoin. The plan holds one or more **envelopes**, each tied to a
//! spending [`Category`] with a limit per period ("Education: $400 a month",
//! "Health: $150 a month", "Cash: $50 a month").
//!
//! The beneficiary can only move money out of the plan by:
//! * paying a merchant that the Earmark registry lists as *active* in a
//!   category the plan has an envelope for, within that envelope's limit for
//!   the current period; or
//! * withdrawing to themselves from a `Cash` envelope, within its limit.
//!
//! Every movement of money writes a permanent on-chain [`Receipt`], so the
//! sponsor can see exactly where each dollar went. Sponsors can also *commit*
//! funds until a date (useful for a school term), after which, and only
//! after which, they can reclaim the unspent balance.
#![no_std]
// `create_plan` takes its whole configuration in one call so a plan is never
// half-made; the generated client mirrors that signature.
#![allow(clippy::too_many_arguments)]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    panic_with_error, token, Address, BytesN, ContractExecutable, Env, String, Vec,
};

#[cfg(test)]
mod test;

// ------------------------------------------------------------------ types

/// Spending categories. The first seven variants match the registry's
/// merchant categories by name, which is how they are encoded on-chain, so
/// the registry's answer decodes straight into this type. `Cash` exists only
/// in the vault: it is the beneficiary's free allowance.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq, PartialOrd, Ord)]
pub enum Category {
    Education,
    Health,
    Housing,
    Utilities,
    Groceries,
    Transport,
    Business,
    Cash,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Envelope {
    pub category: Category,
    /// Most the beneficiary may spend from this envelope in one period.
    pub limit: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PlanStatus {
    Active = 0,
    Closed = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plan {
    pub id: u64,
    pub sponsor: Address,
    pub beneficiary: Address,
    pub title: String,
    pub envelopes: Vec<Envelope>,
    pub period_secs: u64,
    pub start: u64,
    /// The sponsor cannot reclaim funds before this timestamp.
    pub committed_until: u64,
    pub balance: i128,
    pub total_funded: i128,
    pub total_spent: i128,
    pub total_reclaimed: i128,
    pub receipt_count: u32,
    pub status: PlanStatus,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReceiptKind {
    /// Money paid from the plan to a verified merchant of this category.
    Payment(Category),
    /// Money the beneficiary withdrew from the Cash envelope.
    Cash,
    /// Money added to the plan, by the sponsor or anyone else.
    Funding,
    /// Money the sponsor took back after the commitment ended.
    Reclaim,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub plan_id: u64,
    pub seq: u32,
    pub kind: ReceiptKind,
    /// Who signed: payer, funder or sponsor.
    pub actor: Address,
    /// Where the money went (merchant, beneficiary, vault or sponsor).
    pub counterparty: Address,
    pub amount: i128,
    pub memo: String,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EnvelopeStatus {
    pub category: Category,
    pub limit: i128,
    pub spent: i128,
    pub remaining: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanOverview {
    pub plan: Plan,
    pub period_index: u64,
    pub period_start: u64,
    pub period_end: u64,
    pub envelopes: Vec<EnvelopeStatus>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub registry: Address,
    pub token: Address,
    pub paused: bool,
    pub plan_count: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
struct SpentWindow {
    period: u64,
    amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
struct ReceiptRef {
    plan_id: u64,
    seq: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Registry,
    Token,
    Paused,
    PlanCount,
    Plan(u64),
    Spent(u64, Category),
    Receipt(u64, u32),
    SponsorPlans(Address),
    BeneficiaryPlans(Address),
    MerchantReceipt(Address, u32),
    MerchantReceiptCount(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    Paused = 1,
    PlanNotFound = 2,
    NotAuthorized = 3,
    InvalidAmount = 4,
    InvalidEnvelopes = 5,
    InvalidPeriod = 6,
    InvalidCommitment = 7,
    PlanClosed = 8,
    MerchantNotActive = 9,
    CategoryNotAllowed = 10,
    OverLimit = 11,
    InsufficientBalance = 12,
    StillCommitted = 13,
    InvalidTitle = 14,
    InvalidMemo = 15,
    SameParty = 16,
    TooManyPlans = 17,
    InvalidLimit = 18,
    Overflow = 19,
}

/// The one registry call the vault depends on.
#[contractclient(name = "RegistryClient")]
#[allow(dead_code)]
pub trait RegistryInterface {
    fn active_category(env: Env, merchant: Address) -> Option<Category>;
}

// ----------------------------------------------------------------- events

#[contractevent(topics = ["plan", "created"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanCreated {
    #[topic]
    pub plan_id: u64,
    #[topic]
    pub sponsor: Address,
    pub beneficiary: Address,
}

#[contractevent(topics = ["plan", "funded"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanFunded {
    #[topic]
    pub plan_id: u64,
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["plan", "spent"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanSpent {
    #[topic]
    pub plan_id: u64,
    #[topic]
    pub to: Address,
    pub category: Category,
    pub amount: i128,
    pub seq: u32,
}

#[contractevent(topics = ["plan", "reclaimed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanReclaimed {
    #[topic]
    pub plan_id: u64,
    pub amount: i128,
}

#[contractevent(topics = ["plan", "updated"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanUpdated {
    #[topic]
    pub plan_id: u64,
}

#[contractevent(topics = ["plan", "closed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanClosed {
    #[topic]
    pub plan_id: u64,
    pub refunded: i128,
}

#[contractevent(topics = ["vault", "paused"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PausedChanged {
    pub paused: bool,
}

// -------------------------------------------------------------- constants

pub const MAX_ENVELOPES: u32 = 8;
pub const MAX_TITLE_LEN: u32 = 48;
pub const MAX_MEMO_LEN: u32 = 64;
pub const MAX_PLANS_PER_ADDRESS: u32 = 100;
pub const MIN_PERIOD_SECS: u64 = 3_600;
pub const MAX_PERIOD_SECS: u64 = 366 * 86_400;
pub const MAX_COMMIT_SECS: u64 = 2 * 366 * 86_400;
const MAX_PAGE: u32 = 50;

const TTL_THRESHOLD: u32 = 518_400; // ~30 days
const TTL_EXTEND_TO: u32 = 3_110_400; // ~180 days

// --------------------------------------------------------------- contract

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    pub fn __constructor(env: Env, admin: Address, registry: Address, token: Address) {
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Registry, &registry);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Paused, &false);
        s.set(&DataKey::PlanCount, &0u64);
    }

    // ------------------------------------------------------- sponsor side

    /// Opens a plan and optionally funds it in the same call.
    /// Returns the new plan id.
    pub fn create_plan(
        env: Env,
        sponsor: Address,
        beneficiary: Address,
        title: String,
        envelopes: Vec<Envelope>,
        period_secs: u64,
        committed_until: u64,
        deposit: i128,
    ) -> u64 {
        sponsor.require_auth();
        require_not_paused(&env);
        bump_instance(&env);
        if sponsor == beneficiary {
            panic_with_error!(&env, Error::SameParty);
        }
        validate_title(&env, &title);
        validate_envelopes(&env, &envelopes);
        if !(MIN_PERIOD_SECS..=MAX_PERIOD_SECS).contains(&period_secs) {
            panic_with_error!(&env, Error::InvalidPeriod);
        }
        let now = env.ledger().timestamp();
        validate_commitment(&env, now, committed_until);
        if deposit < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::PlanCount)
            .unwrap_or(0)
            + 1;
        env.storage().instance().set(&DataKey::PlanCount, &id);

        let mut plan = Plan {
            id,
            sponsor: sponsor.clone(),
            beneficiary: beneficiary.clone(),
            title,
            envelopes,
            period_secs,
            start: now,
            committed_until,
            balance: 0,
            total_funded: 0,
            total_spent: 0,
            total_reclaimed: 0,
            receipt_count: 0,
            status: PlanStatus::Active,
            created_at: now,
        };
        index_plan(&env, DataKey::SponsorPlans(sponsor.clone()), id);
        index_plan(&env, DataKey::BeneficiaryPlans(beneficiary.clone()), id);

        PlanCreated {
            plan_id: id,
            sponsor: sponsor.clone(),
            beneficiary,
        }
        .publish(&env);

        if deposit > 0 {
            deposit_into(&env, &mut plan, &sponsor, deposit);
        }
        save_plan(&env, &plan);
        id
    }

    /// Adds money to a plan. Anyone may top up a plan (a sibling can chip
    /// in); the money then follows the plan's rules.
    pub fn fund(env: Env, plan_id: u64, from: Address, amount: i128) {
        from.require_auth();
        require_not_paused(&env);
        bump_instance(&env);
        let mut plan = load_active_plan(&env, plan_id);
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        deposit_into(&env, &mut plan, &from, amount);
        save_plan(&env, &plan);
    }

    /// Replaces the plan's envelopes. Spending already recorded in the
    /// current period still counts against the new limits.
    pub fn update_envelopes(env: Env, plan_id: u64, envelopes: Vec<Envelope>) {
        let mut plan = load_active_plan(&env, plan_id);
        plan.sponsor.require_auth();
        bump_instance(&env);
        validate_envelopes(&env, &envelopes);
        plan.envelopes = envelopes;
        save_plan(&env, &plan);
        PlanUpdated { plan_id }.publish(&env);
    }

    /// Pushes the commitment date later. It can never be brought forward.
    pub fn extend_commitment(env: Env, plan_id: u64, committed_until: u64) {
        let mut plan = load_active_plan(&env, plan_id);
        plan.sponsor.require_auth();
        bump_instance(&env);
        let now = env.ledger().timestamp();
        if committed_until <= plan.committed_until {
            panic_with_error!(&env, Error::InvalidCommitment);
        }
        validate_commitment(&env, now, committed_until);
        plan.committed_until = committed_until;
        save_plan(&env, &plan);
        PlanUpdated { plan_id }.publish(&env);
    }

    /// The sponsor takes back part of the unspent balance. Allowed only after
    /// the commitment date, and allowed even while the vault is paused, so
    /// funds can always find their way home.
    pub fn reclaim(env: Env, plan_id: u64, amount: i128) {
        let mut plan = load_active_plan(&env, plan_id);
        plan.sponsor.require_auth();
        bump_instance(&env);
        if env.ledger().timestamp() < plan.committed_until {
            panic_with_error!(&env, Error::StillCommitted);
        }
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if amount > plan.balance {
            panic_with_error!(&env, Error::InsufficientBalance);
        }
        let sponsor = plan.sponsor.clone();
        pay_out(&env, &sponsor, amount);
        plan.balance -= amount;
        plan.total_reclaimed = checked_add(&env, plan.total_reclaimed, amount);
        let memo = String::from_str(&env, "");
        write_receipt(
            &env,
            &mut plan,
            ReceiptKind::Reclaim,
            &sponsor,
            &sponsor,
            amount,
            memo,
        );
        save_plan(&env, &plan);
        PlanReclaimed { plan_id, amount }.publish(&env);
    }

    /// Closes the plan and refunds whatever is left to the sponsor.
    pub fn close_plan(env: Env, plan_id: u64) {
        let mut plan = load_active_plan(&env, plan_id);
        plan.sponsor.require_auth();
        bump_instance(&env);
        if env.ledger().timestamp() < plan.committed_until {
            panic_with_error!(&env, Error::StillCommitted);
        }
        let refunded = plan.balance;
        if refunded > 0 {
            let sponsor = plan.sponsor.clone();
            pay_out(&env, &sponsor, refunded);
            plan.total_reclaimed = checked_add(&env, plan.total_reclaimed, refunded);
            write_receipt(
                &env,
                &mut plan,
                ReceiptKind::Reclaim,
                &sponsor,
                &sponsor,
                refunded,
                String::from_str(&env, "Plan closed"),
            );
        }
        plan.balance = 0;
        plan.status = PlanStatus::Closed;
        save_plan(&env, &plan);
        PlanClosed { plan_id, refunded }.publish(&env);
    }

    // --------------------------------------------------- spending side

    /// Pays a verified merchant from the plan.
    ///
    /// `payer` must be the beneficiary or the sponsor. The merchant's
    /// category comes from the registry, never from the caller, so a payment
    /// can't be mislabelled. Beneficiary payments count against the
    /// envelope's limit for the current period; sponsor payments (for
    /// example a full term's fees paid directly) don't.
    /// Returns the receipt sequence number.
    pub fn spend(
        env: Env,
        plan_id: u64,
        payer: Address,
        merchant: Address,
        amount: i128,
        memo: String,
    ) -> u32 {
        payer.require_auth();
        require_not_paused(&env);
        bump_instance(&env);
        let mut plan = load_active_plan(&env, plan_id);
        let is_beneficiary = payer == plan.beneficiary;
        if !is_beneficiary && payer != plan.sponsor {
            panic_with_error!(&env, Error::NotAuthorized);
        }
        validate_memo(&env, &memo);
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let category = RegistryClient::new(&env, &registry(&env))
            .active_category(&merchant)
            .unwrap_or_else(|| panic_with_error!(&env, Error::MerchantNotActive));
        let envelope = find_envelope(&plan, category)
            .unwrap_or_else(|| panic_with_error!(&env, Error::CategoryNotAllowed));
        if is_beneficiary {
            charge_window(&env, &plan, &envelope, amount);
        }
        if amount > plan.balance {
            panic_with_error!(&env, Error::InsufficientBalance);
        }

        pay_out(&env, &merchant, amount);
        plan.balance -= amount;
        plan.total_spent = checked_add(&env, plan.total_spent, amount);
        let seq = write_receipt(
            &env,
            &mut plan,
            ReceiptKind::Payment(category),
            &payer,
            &merchant,
            amount,
            memo,
        );
        index_merchant_receipt(&env, &merchant, plan_id, seq);
        save_plan(&env, &plan);
        PlanSpent {
            plan_id,
            to: merchant,
            category,
            amount,
            seq,
        }
        .publish(&env);
        seq
    }

    /// The beneficiary withdraws pocket money from the plan's Cash envelope.
    pub fn withdraw_cash(env: Env, plan_id: u64, amount: i128, memo: String) -> u32 {
        require_not_paused(&env);
        bump_instance(&env);
        let mut plan = load_active_plan(&env, plan_id);
        plan.beneficiary.require_auth();
        validate_memo(&env, &memo);
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let envelope = find_envelope(&plan, Category::Cash)
            .unwrap_or_else(|| panic_with_error!(&env, Error::CategoryNotAllowed));
        charge_window(&env, &plan, &envelope, amount);
        if amount > plan.balance {
            panic_with_error!(&env, Error::InsufficientBalance);
        }
        let beneficiary = plan.beneficiary.clone();
        pay_out(&env, &beneficiary, amount);
        plan.balance -= amount;
        plan.total_spent = checked_add(&env, plan.total_spent, amount);
        let seq = write_receipt(
            &env,
            &mut plan,
            ReceiptKind::Cash,
            &beneficiary,
            &beneficiary,
            amount,
            memo,
        );
        save_plan(&env, &plan);
        PlanSpent {
            plan_id,
            to: beneficiary,
            category: Category::Cash,
            amount,
            seq,
        }
        .publish(&env);
        seq
    }

    // -------------------------------------------------------------- views

    pub fn config(env: Env) -> Config {
        let s = env.storage().instance();
        Config {
            admin: s.get(&DataKey::Admin).unwrap(),
            registry: s.get(&DataKey::Registry).unwrap(),
            token: s.get(&DataKey::Token).unwrap(),
            paused: s.get(&DataKey::Paused).unwrap_or(false),
            plan_count: s.get(&DataKey::PlanCount).unwrap_or(0),
        }
    }

    pub fn get_plan(env: Env, plan_id: u64) -> Plan {
        load_plan(&env, plan_id)
    }

    /// A plan together with where each envelope stands in the current period.
    pub fn plan_overview(env: Env, plan_id: u64) -> PlanOverview {
        let plan = load_plan(&env, plan_id);
        let now = env.ledger().timestamp();
        let index = period_index(&plan, now);
        let period_start = plan.start + index * plan.period_secs;
        let mut envelopes = Vec::new(&env);
        for e in plan.envelopes.iter() {
            let spent = spent_in(&env, plan.id, e.category, index);
            let remaining = (e.limit - spent).max(0);
            envelopes.push_back(EnvelopeStatus {
                category: e.category,
                limit: e.limit,
                spent,
                remaining,
            });
        }
        PlanOverview {
            plan: plan.clone(),
            period_index: index,
            period_start,
            period_end: period_start + plan.period_secs,
            envelopes,
        }
    }

    pub fn plans_by_sponsor(env: Env, sponsor: Address) -> Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::SponsorPlans(sponsor))
            .unwrap_or_else(|| Vec::new(&env))
    }

    pub fn plans_by_beneficiary(env: Env, beneficiary: Address) -> Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::BeneficiaryPlans(beneficiary))
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Receipts of a plan in order, `limit` at most 50 per page.
    pub fn receipts(env: Env, plan_id: u64, start: u32, limit: u32) -> Vec<Receipt> {
        check_page(&env, limit);
        let plan = load_plan(&env, plan_id);
        let end = start.saturating_add(limit).min(plan.receipt_count);
        let mut out = Vec::new(&env);
        let mut seq = start;
        while seq < end {
            if let Some(r) = env
                .storage()
                .persistent()
                .get::<_, Receipt>(&DataKey::Receipt(plan_id, seq))
            {
                out.push_back(r);
            }
            seq += 1;
        }
        out
    }

    pub fn merchant_receipt_count(env: Env, merchant: Address) -> u32 {
        env.storage()
            .persistent()
            .get(&DataKey::MerchantReceiptCount(merchant))
            .unwrap_or(0)
    }

    /// Payments a merchant has received from any plan, in order.
    pub fn merchant_receipts(env: Env, merchant: Address, start: u32, limit: u32) -> Vec<Receipt> {
        check_page(&env, limit);
        let count = Self::merchant_receipt_count(env.clone(), merchant.clone());
        let end = start.saturating_add(limit).min(count);
        let mut out = Vec::new(&env);
        let mut i = start;
        while i < end {
            let r: Option<ReceiptRef> = env
                .storage()
                .persistent()
                .get(&DataKey::MerchantReceipt(merchant.clone(), i));
            if let Some(r) = r {
                if let Some(receipt) = env
                    .storage()
                    .persistent()
                    .get::<_, Receipt>(&DataKey::Receipt(r.plan_id, r.seq))
                {
                    out.push_back(receipt);
                }
            }
            i += 1;
        }
        out
    }

    // -------------------------------------------------------------- admin

    /// Emergency brake: stops new plans, funding and spending. Sponsors can
    /// still reclaim and close once their commitment ends.
    pub fn set_paused(env: Env, paused: bool) {
        require_admin(&env);
        env.storage().instance().set(&DataKey::Paused, &paused);
        PausedChanged { paused }.publish(&env);
    }

    pub fn transfer_admin(env: Env, new_admin: Address) {
        require_admin(&env);
        new_admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &new_admin);
    }

    pub fn upgrade(env: Env, wasm_hash: BytesN<32>) {
        require_admin(&env);
        env.deployer()
            .update_current_contract(ContractExecutable::Wasm(wasm_hash));
    }
}

// --------------------------------------------------------------- helpers

fn registry(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Registry).unwrap()
}

fn token_client(env: &Env) -> token::TokenClient<'_> {
    let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
    token::TokenClient::new(env, &token)
}

fn pay_out(env: &Env, to: &Address, amount: i128) {
    token_client(env).transfer(&env.current_contract_address(), to, &amount);
}

fn deposit_into(env: &Env, plan: &mut Plan, from: &Address, amount: i128) {
    let vault = env.current_contract_address();
    token_client(env).transfer(from, &vault, &amount);
    plan.balance = checked_add(env, plan.balance, amount);
    plan.total_funded = checked_add(env, plan.total_funded, amount);
    write_receipt(
        env,
        plan,
        ReceiptKind::Funding,
        from,
        &vault,
        amount,
        String::from_str(env, ""),
    );
    PlanFunded {
        plan_id: plan.id,
        from: from.clone(),
        amount,
    }
    .publish(env);
}

fn require_admin(env: &Env) {
    let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
    admin.require_auth();
    bump_instance(env);
}

fn require_not_paused(env: &Env) {
    if env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false)
    {
        panic_with_error!(env, Error::Paused);
    }
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_plan(env: &Env, plan_id: u64) -> Plan {
    env.storage()
        .persistent()
        .get(&DataKey::Plan(plan_id))
        .unwrap_or_else(|| panic_with_error!(env, Error::PlanNotFound))
}

fn load_active_plan(env: &Env, plan_id: u64) -> Plan {
    let plan = load_plan(env, plan_id);
    if plan.status != PlanStatus::Active {
        panic_with_error!(env, Error::PlanClosed);
    }
    plan
}

fn save_plan(env: &Env, plan: &Plan) {
    let key = DataKey::Plan(plan.id);
    env.storage().persistent().set(&key, plan);
    bump(env, &key);
}

fn index_plan(env: &Env, key: DataKey, plan_id: u64) {
    let mut ids: Vec<u64> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env));
    if ids.len() >= MAX_PLANS_PER_ADDRESS {
        panic_with_error!(env, Error::TooManyPlans);
    }
    ids.push_back(plan_id);
    env.storage().persistent().set(&key, &ids);
    bump(env, &key);
}

fn index_merchant_receipt(env: &Env, merchant: &Address, plan_id: u64, seq: u32) {
    let count_key = DataKey::MerchantReceiptCount(merchant.clone());
    let n: u32 = env.storage().persistent().get(&count_key).unwrap_or(0);
    let key = DataKey::MerchantReceipt(merchant.clone(), n);
    env.storage()
        .persistent()
        .set(&key, &ReceiptRef { plan_id, seq });
    bump(env, &key);
    env.storage().persistent().set(&count_key, &(n + 1));
    bump(env, &count_key);
}

fn write_receipt(
    env: &Env,
    plan: &mut Plan,
    kind: ReceiptKind,
    actor: &Address,
    counterparty: &Address,
    amount: i128,
    memo: String,
) -> u32 {
    let seq = plan.receipt_count;
    let receipt = Receipt {
        plan_id: plan.id,
        seq,
        kind,
        actor: actor.clone(),
        counterparty: counterparty.clone(),
        amount,
        memo,
        timestamp: env.ledger().timestamp(),
    };
    let key = DataKey::Receipt(plan.id, seq);
    env.storage().persistent().set(&key, &receipt);
    bump(env, &key);
    plan.receipt_count = seq + 1;
    seq
}

fn find_envelope(plan: &Plan, category: Category) -> Option<Envelope> {
    plan.envelopes.iter().find(|e| e.category == category)
}

fn period_index(plan: &Plan, now: u64) -> u64 {
    now.saturating_sub(plan.start) / plan.period_secs
}

fn spent_in(env: &Env, plan_id: u64, category: Category, index: u64) -> i128 {
    let window: Option<SpentWindow> = env
        .storage()
        .persistent()
        .get(&DataKey::Spent(plan_id, category));
    match window {
        Some(w) if w.period == index => w.amount,
        _ => 0,
    }
}

/// Records `amount` against the envelope for the current period, or fails
/// with `OverLimit` if that would exceed its limit.
fn charge_window(env: &Env, plan: &Plan, envelope: &Envelope, amount: i128) {
    let index = period_index(plan, env.ledger().timestamp());
    let spent = spent_in(env, plan.id, envelope.category, index);
    let next = checked_add(env, spent, amount);
    if next > envelope.limit {
        panic_with_error!(env, Error::OverLimit);
    }
    let key = DataKey::Spent(plan.id, envelope.category);
    env.storage().persistent().set(
        &key,
        &SpentWindow {
            period: index,
            amount: next,
        },
    );
    bump(env, &key);
}

fn checked_add(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_add(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn validate_title(env: &Env, title: &String) {
    if title.is_empty() || title.len() > MAX_TITLE_LEN {
        panic_with_error!(env, Error::InvalidTitle);
    }
}

fn validate_memo(env: &Env, memo: &String) {
    if memo.len() > MAX_MEMO_LEN {
        panic_with_error!(env, Error::InvalidMemo);
    }
}

fn validate_commitment(env: &Env, now: u64, committed_until: u64) {
    if committed_until > now.saturating_add(MAX_COMMIT_SECS) {
        panic_with_error!(env, Error::InvalidCommitment);
    }
}

fn validate_envelopes(env: &Env, envelopes: &Vec<Envelope>) {
    let n = envelopes.len();
    if n == 0 || n > MAX_ENVELOPES {
        panic_with_error!(env, Error::InvalidEnvelopes);
    }
    for i in 0..n {
        let e = envelopes.get_unchecked(i);
        if e.limit <= 0 {
            panic_with_error!(env, Error::InvalidEnvelopes);
        }
        for j in (i + 1)..n {
            if envelopes.get_unchecked(j).category == e.category {
                panic_with_error!(env, Error::InvalidEnvelopes);
            }
        }
    }
}

fn check_page(env: &Env, limit: u32) {
    if limit == 0 || limit > MAX_PAGE {
        panic_with_error!(env, Error::InvalidLimit);
    }
}
