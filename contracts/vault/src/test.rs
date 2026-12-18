#![cfg(test)]
extern crate std;

use super::*;
use earmark_registry::{Category as RCategory, Registry, RegistryClient as RegClient};
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{vec, Env, String};

const DAY: u64 = 86_400;
const MONTH: u64 = 30 * DAY;
const T0: u64 = 1_766_000_000;
const USD: i128 = 10_000_000; // 7 decimals, like USDC on Stellar

struct World {
    env: Env,
    vault: VaultClient<'static>,
    registry: RegClient<'static>,
    token: TokenClient<'static>,
    sponsor: Address,
    mum: Address,
    school: Address,
    clinic: Address,
    bar: Address,
}

fn s(env: &Env, v: &str) -> String {
    String::from_str(env, v)
}

fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let admin = Address::generate(&env);

    let registry_id = env.register(Registry, (admin.clone(), false));
    let registry = RegClient::new(&env, &registry_id);

    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token = TokenClient::new(&env, &sac.address());
    let minter = StellarAssetClient::new(&env, &sac.address());

    let vault_id = env.register(Vault, (admin.clone(), registry_id.clone(), sac.address()));
    let vault = VaultClient::new(&env, &vault_id);

    let sponsor = Address::generate(&env);
    let mum = Address::generate(&env);
    minter.mint(&sponsor, &(10_000 * USD));

    let school = Address::generate(&env);
    registry.apply(
        &school,
        &s(&env, "Corona School"),
        &RCategory::Education,
        &s(&env, "Lagos"),
    );
    registry.approve(&school);
    let clinic = Address::generate(&env);
    registry.apply(
        &clinic,
        &s(&env, "Reddington"),
        &RCategory::Health,
        &s(&env, "Lagos"),
    );
    registry.approve(&clinic);
    // Applied but never approved.
    let bar = Address::generate(&env);
    registry.apply(
        &bar,
        &s(&env, "Night Bar"),
        &RCategory::Groceries,
        &s(&env, "Lagos"),
    );

    World {
        env,
        vault,
        registry,
        token,
        sponsor,
        mum,
        school,
        clinic,
        bar,
    }
}

fn envelopes(env: &Env) -> Vec<Envelope> {
    vec![
        env,
        Envelope {
            category: Category::Education,
            limit: 400 * USD,
        },
        Envelope {
            category: Category::Health,
            limit: 150 * USD,
        },
        Envelope {
            category: Category::Cash,
            limit: 50 * USD,
        },
    ]
}

fn open_plan(w: &World, deposit: i128, committed_until: u64) -> u64 {
    w.vault.create_plan(
        &w.sponsor,
        &w.mum,
        &s(&w.env, "Mum's support"),
        &envelopes(&w.env),
        &MONTH,
        &committed_until,
        &deposit,
    )
}

fn err<T, E: core::fmt::Debug>(
    r: Result<Result<T, E>, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>,
) -> soroban_sdk::Error {
    match r {
        Err(Ok(e)) => e,
        Err(Err(e)) => panic!("unexpected invoke error {e:?}"),
        Ok(_) => panic!("expected an error"),
    }
}

// ------------------------------------------------------------- creation

#[test]
fn create_plan_moves_deposit_into_vault() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    assert_eq!(id, 1);
    let plan = w.vault.get_plan(&id);
    assert_eq!(plan.balance, 1_000 * USD);
    assert_eq!(plan.total_funded, 1_000 * USD);
    assert_eq!(plan.receipt_count, 1);
    assert_eq!(w.token.balance(&w.vault.address), 1_000 * USD);
    assert_eq!(w.token.balance(&w.sponsor), 9_000 * USD);
    assert_eq!(w.vault.plans_by_sponsor(&w.sponsor), vec![&w.env, 1u64]);
    assert_eq!(w.vault.plans_by_beneficiary(&w.mum), vec![&w.env, 1u64]);
    assert_eq!(w.vault.config().plan_count, 1);
}

#[test]
fn create_plan_requires_sponsor_auth() {
    let w = world();
    open_plan(&w, 0, 0);
    let auths = w.env.auths();
    assert_eq!(auths[0].0, w.sponsor);
}

#[test]
fn create_plan_validates_input() {
    let w = world();
    let env = &w.env;
    let good = envelopes(env);

    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.sponsor, &s(env, "x"), &good, &MONTH, &0, &0);
    assert_eq!(err(r), Error::SameParty.into());

    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.mum, &s(env, ""), &good, &MONTH, &0, &0);
    assert_eq!(err(r), Error::InvalidTitle.into());

    let r = w.vault.try_create_plan(
        &w.sponsor,
        &w.mum,
        &s(env, "x"),
        &Vec::new(env),
        &MONTH,
        &0,
        &0,
    );
    assert_eq!(err(r), Error::InvalidEnvelopes.into());

    let dup = vec![
        env,
        Envelope {
            category: Category::Health,
            limit: USD,
        },
        Envelope {
            category: Category::Health,
            limit: USD,
        },
    ];
    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.mum, &s(env, "x"), &dup, &MONTH, &0, &0);
    assert_eq!(err(r), Error::InvalidEnvelopes.into());

    let zero = vec![
        env,
        Envelope {
            category: Category::Health,
            limit: 0,
        },
    ];
    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.mum, &s(env, "x"), &zero, &MONTH, &0, &0);
    assert_eq!(err(r), Error::InvalidEnvelopes.into());

    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.mum, &s(env, "x"), &good, &60, &0, &0);
    assert_eq!(err(r), Error::InvalidPeriod.into());

    let far = T0 + 3 * 366 * DAY;
    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.mum, &s(env, "x"), &good, &MONTH, &far, &0);
    assert_eq!(err(r), Error::InvalidCommitment.into());

    let r = w
        .vault
        .try_create_plan(&w.sponsor, &w.mum, &s(env, "x"), &good, &MONTH, &0, &-1);
    assert_eq!(err(r), Error::InvalidAmount.into());
}

#[test]
fn anyone_can_top_up_a_plan() {
    let w = world();
    let id = open_plan(&w, 100 * USD, 0);
    let sister = Address::generate(&w.env);
    StellarAssetClient::new(&w.env, &w.token.address).mint(&sister, &(80 * USD));
    w.vault.fund(&id, &sister, &(80 * USD));
    let plan = w.vault.get_plan(&id);
    assert_eq!(plan.balance, 180 * USD);
    let receipts = w.vault.receipts(&id, &0, &10);
    assert_eq!(receipts.len(), 2);
    assert_eq!(receipts.get(1).unwrap().kind, ReceiptKind::Funding);
    assert_eq!(receipts.get(1).unwrap().actor, sister);
}

// -------------------------------------------------------------- spending

#[test]
fn beneficiary_pays_a_verified_school() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    let seq = w.vault.spend(
        &id,
        &w.mum,
        &w.school,
        &(300 * USD),
        &s(&w.env, "JSS2 first term"),
    );
    assert_eq!(seq, 1);
    assert_eq!(w.token.balance(&w.school), 300 * USD);

    let plan = w.vault.get_plan(&id);
    assert_eq!(plan.balance, 700 * USD);
    assert_eq!(plan.total_spent, 300 * USD);

    let r = w.vault.receipts(&id, &1, &1).get(0).unwrap();
    assert_eq!(r.kind, ReceiptKind::Payment(Category::Education));
    assert_eq!(r.counterparty, w.school);
    assert_eq!(r.memo, s(&w.env, "JSS2 first term"));

    assert_eq!(w.vault.merchant_receipt_count(&w.school), 1);
    assert_eq!(
        w.vault.merchant_receipts(&w.school, &0, &5).get(0).unwrap(),
        r
    );
}

#[test]
fn spend_requires_payer_auth() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    w.vault
        .spend(&id, &w.mum, &w.clinic, &(20 * USD), &s(&w.env, ""));
    assert_eq!(w.env.auths()[0].0, w.mum);
}

#[test]
fn strangers_cannot_spend() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    let stranger = Address::generate(&w.env);
    let r = w
        .vault
        .try_spend(&id, &stranger, &w.school, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::NotAuthorized.into());
}

#[test]
fn unverified_or_suspended_merchants_are_refused() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    let r = w.vault.try_spend(&id, &w.mum, &w.bar, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::MerchantNotActive.into());

    let random = Address::generate(&w.env);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &random, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::MerchantNotActive.into());

    w.registry.suspend(&w.school);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.school, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::MerchantNotActive.into());
}

#[test]
fn merchants_outside_the_plans_categories_are_refused() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    let shop = Address::generate(&w.env);
    w.registry.apply(
        &shop,
        &s(&w.env, "Shoprite"),
        &RCategory::Groceries,
        &s(&w.env, ""),
    );
    w.registry.approve(&shop);
    let r = w.vault.try_spend(&id, &w.mum, &shop, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::CategoryNotAllowed.into());
}

#[test]
fn monthly_limit_is_enforced_and_resets_next_period() {
    let w = world();
    let id = open_plan(&w, 2_000 * USD, 0);
    w.vault
        .spend(&id, &w.mum, &w.clinic, &(100 * USD), &s(&w.env, ""));
    w.vault
        .spend(&id, &w.mum, &w.clinic, &(50 * USD), &s(&w.env, ""));
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.clinic, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::OverLimit.into());

    let o = w.vault.plan_overview(&id);
    let health = o.envelopes.get(1).unwrap();
    assert_eq!(health.spent, 150 * USD);
    assert_eq!(health.remaining, 0);
    assert_eq!(o.period_index, 0);
    assert_eq!(o.period_end, T0 + MONTH);

    w.env.ledger().set_timestamp(T0 + MONTH + 1);
    w.vault
        .spend(&id, &w.mum, &w.clinic, &(150 * USD), &s(&w.env, ""));
    let o = w.vault.plan_overview(&id);
    assert_eq!(o.period_index, 1);
    assert_eq!(o.envelopes.get(1).unwrap().remaining, 0);
    // Education is untouched by health spending.
    assert_eq!(o.envelopes.get(0).unwrap().remaining, 400 * USD);
}

#[test]
fn sponsor_can_pay_directly_beyond_the_monthly_limit() {
    let w = world();
    let id = open_plan(&w, 2_000 * USD, 0);
    w.vault.spend(
        &id,
        &w.sponsor,
        &w.school,
        &(1_200 * USD),
        &s(&w.env, "Full year fees"),
    );
    assert_eq!(w.token.balance(&w.school), 1_200 * USD);
    // Sponsor payments do not use up the beneficiary's allowance.
    let o = w.vault.plan_overview(&id);
    assert_eq!(o.envelopes.get(0).unwrap().spent, 0);
}

#[test]
fn spending_more_than_the_balance_fails() {
    let w = world();
    let id = open_plan(&w, 100 * USD, 0);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.clinic, &(120 * USD), &s(&w.env, ""));
    assert_eq!(err(r), Error::InsufficientBalance.into());
    // A failed payment leaves the allowance untouched.
    assert_eq!(
        w.vault.plan_overview(&id).envelopes.get(1).unwrap().spent,
        0
    );
}

#[test]
fn zero_amounts_and_long_memos_fail() {
    let w = world();
    let id = open_plan(&w, 100 * USD, 0);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.clinic, &0, &s(&w.env, ""));
    assert_eq!(err(r), Error::InvalidAmount.into());
    let long = "m".repeat(65);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.clinic, &USD, &s(&w.env, &long));
    assert_eq!(err(r), Error::InvalidMemo.into());
}

#[test]
fn cash_envelope_pays_the_beneficiary_within_limit() {
    let w = world();
    let id = open_plan(&w, 500 * USD, 0);
    w.vault
        .withdraw_cash(&id, &(30 * USD), &s(&w.env, "Transport"));
    assert_eq!(w.token.balance(&w.mum), 30 * USD);
    let r = w.vault.try_withdraw_cash(&id, &(25 * USD), &s(&w.env, ""));
    assert_eq!(err(r), Error::OverLimit.into());
    let receipt = w.vault.receipts(&id, &1, &1).get(0).unwrap();
    assert_eq!(receipt.kind, ReceiptKind::Cash);
}

#[test]
fn plans_without_cash_envelope_refuse_withdrawals() {
    let w = world();
    let only_school = vec![
        &w.env,
        Envelope {
            category: Category::Education,
            limit: 100 * USD,
        },
    ];
    let id = w.vault.create_plan(
        &w.sponsor,
        &w.mum,
        &s(&w.env, "Fees only"),
        &only_school,
        &MONTH,
        &0,
        &(100 * USD),
    );
    let r = w.vault.try_withdraw_cash(&id, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::CategoryNotAllowed.into());
}

// ---------------------------------------------------- sponsor controls

#[test]
fn committed_funds_cannot_be_reclaimed_early() {
    let w = world();
    let until = T0 + 90 * DAY;
    let id = open_plan(&w, 1_000 * USD, until);
    let r = w.vault.try_reclaim(&id, &(100 * USD));
    assert_eq!(err(r), Error::StillCommitted.into());
    let r = w.vault.try_close_plan(&id);
    assert_eq!(err(r), Error::StillCommitted.into());

    w.env.ledger().set_timestamp(until);
    w.vault.reclaim(&id, &(100 * USD));
    assert_eq!(w.token.balance(&w.sponsor), 9_100 * USD);
    assert_eq!(w.vault.get_plan(&id).total_reclaimed, 100 * USD);
}

#[test]
fn commitment_can_only_be_extended() {
    let w = world();
    let id = open_plan(&w, 0, T0 + 10 * DAY);
    let r = w.vault.try_extend_commitment(&id, &(T0 + 5 * DAY));
    assert_eq!(err(r), Error::InvalidCommitment.into());
    w.vault.extend_commitment(&id, &(T0 + 20 * DAY));
    assert_eq!(w.vault.get_plan(&id).committed_until, T0 + 20 * DAY);
}

#[test]
fn close_plan_refunds_and_blocks_further_use() {
    let w = world();
    let id = open_plan(&w, 500 * USD, 0);
    w.vault
        .spend(&id, &w.mum, &w.school, &(200 * USD), &s(&w.env, ""));
    w.vault.close_plan(&id);
    assert_eq!(w.token.balance(&w.sponsor), 9_800 * USD);
    let plan = w.vault.get_plan(&id);
    assert_eq!(plan.status, PlanStatus::Closed);
    assert_eq!(plan.balance, 0);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.school, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::PlanClosed.into());
    let r = w.vault.try_fund(&id, &w.sponsor, &USD);
    assert_eq!(err(r), Error::PlanClosed.into());
}

#[test]
fn sponsor_updates_envelopes() {
    let w = world();
    let id = open_plan(&w, 500 * USD, 0);
    let new = vec![
        &w.env,
        Envelope {
            category: Category::Health,
            limit: 300 * USD,
        },
    ];
    w.vault.update_envelopes(&id, &new);
    assert_eq!(w.env.auths()[0].0, w.sponsor);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.school, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::CategoryNotAllowed.into());
    w.vault
        .spend(&id, &w.mum, &w.clinic, &(250 * USD), &s(&w.env, ""));
}

// ------------------------------------------------------------- admin

#[test]
fn pause_stops_spending_but_not_reclaiming() {
    let w = world();
    let id = open_plan(&w, 500 * USD, 0);
    w.vault.set_paused(&true);
    assert!(w.vault.config().paused);
    let r = w
        .vault
        .try_spend(&id, &w.mum, &w.school, &USD, &s(&w.env, ""));
    assert_eq!(err(r), Error::Paused.into());
    let r = w.vault.try_fund(&id, &w.sponsor, &USD);
    assert_eq!(err(r), Error::Paused.into());
    w.vault.reclaim(&id, &(500 * USD));
    assert_eq!(w.vault.get_plan(&id).balance, 0);
    w.vault.set_paused(&false);
    assert!(!w.vault.config().paused);
}

#[test]
fn receipts_paginate_and_validate_limit() {
    let w = world();
    let id = open_plan(&w, 1_000 * USD, 0);
    for _ in 0..5 {
        w.vault
            .spend(&id, &w.mum, &w.school, &(10 * USD), &s(&w.env, ""));
    }
    assert_eq!(w.vault.get_plan(&id).receipt_count, 6);
    assert_eq!(w.vault.receipts(&id, &0, &4).len(), 4);
    assert_eq!(w.vault.receipts(&id, &4, &4).len(), 2);
    let r = w.vault.try_receipts(&id, &0, &51);
    assert_eq!(err(r), Error::InvalidLimit.into());
}

#[test]
fn unknown_plan_is_reported() {
    let w = world();
    let r = w.vault.try_get_plan(&42);
    assert_eq!(err(r), Error::PlanNotFound.into());
}

#[test]
fn balances_always_reconcile() {
    // Every unit that entered the vault is either still in a plan, spent, or
    // reclaimed: funded == balance + spent + reclaimed.
    let w = world();
    let a = open_plan(&w, 900 * USD, 0);
    let b = open_plan(&w, 400 * USD, 0);
    w.vault
        .spend(&a, &w.mum, &w.school, &(250 * USD), &s(&w.env, ""));
    w.vault.withdraw_cash(&a, &(40 * USD), &s(&w.env, ""));
    w.vault
        .spend(&b, &w.sponsor, &w.clinic, &(300 * USD), &s(&w.env, ""));
    w.vault.reclaim(&b, &(60 * USD));
    let mut held = 0;
    for id in [a, b] {
        let p = w.vault.get_plan(&id);
        assert_eq!(
            p.total_funded,
            p.balance + p.total_spent + p.total_reclaimed
        );
        held += p.balance;
    }
    assert_eq!(w.token.balance(&w.vault.address), held);
}
