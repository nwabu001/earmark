#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Events as _, Ledger};
use soroban_sdk::{Env, String};

fn setup(open: bool) -> (Env, RegistryClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_766_000_000);
    let admin = Address::generate(&env);
    let id = env.register(Registry, (admin.clone(), open));
    let client = RegistryClient::new(&env, &id);
    (env, client, admin)
}

fn s(env: &Env, v: &str) -> String {
    String::from_str(env, v)
}

#[test]
fn constructor_sets_config() {
    let (_env, client, admin) = setup(false);
    assert_eq!(client.admin(), admin);
    assert!(!client.open_enrollment());
    assert_eq!(client.merchant_count(), 0);
}

#[test]
fn apply_starts_pending_without_open_enrollment() {
    let (env, client, _) = setup(false);
    let school = Address::generate(&env);
    let status = client.apply(
        &school,
        &s(&env, "Corona Secondary School"),
        &Category::Education,
        &s(&env, "Lekki, Lagos, NG"),
    );
    assert_eq!(status, MerchantStatus::Pending);
    assert_eq!(client.active_category(&school), None);
    let m = client.get_merchant(&school).unwrap();
    assert_eq!(m.registered_at, 1_766_000_000);
    assert_eq!(client.merchant_count(), 1);
}

#[test]
fn apply_is_active_with_open_enrollment() {
    let (env, client, _) = setup(true);
    let clinic = Address::generate(&env);
    let status = client.apply(
        &clinic,
        &s(&env, "Reddington Clinic"),
        &Category::Health,
        &s(&env, ""),
    );
    assert_eq!(status, MerchantStatus::Active);
    assert_eq!(client.active_category(&clinic), Some(Category::Health));
}

#[test]
fn apply_requires_merchant_auth() {
    let (env, client, _) = setup(false);
    let shop = Address::generate(&env);
    client.apply(
        &shop,
        &s(&env, "Shoprite"),
        &Category::Groceries,
        &s(&env, "Ikeja"),
    );
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, shop);
}

#[test]
fn apply_emits_event() {
    let (env, client, _) = setup(true);
    let shop = Address::generate(&env);
    client.apply(
        &shop,
        &s(&env, "Shoprite"),
        &Category::Groceries,
        &s(&env, "Ikeja"),
    );
    assert_eq!(env.events().all().events().len(), 1);
}

#[test]
fn duplicate_application_fails() {
    let (env, client, _) = setup(false);
    let shop = Address::generate(&env);
    client.apply(
        &shop,
        &s(&env, "Shoprite"),
        &Category::Groceries,
        &s(&env, "Ikeja"),
    );
    let err = client
        .try_apply(
            &shop,
            &s(&env, "Shoprite 2"),
            &Category::Groceries,
            &s(&env, "Ikeja"),
        )
        .unwrap_err()
        .unwrap();
    assert_eq!(err, Error::AlreadyRegistered.into());
}

#[test]
fn empty_or_long_names_are_rejected() {
    let (env, client, _) = setup(false);
    let shop = Address::generate(&env);
    let err = client
        .try_apply(&shop, &s(&env, ""), &Category::Groceries, &s(&env, ""))
        .unwrap_err()
        .unwrap();
    assert_eq!(err, Error::InvalidName.into());
    let long = "x".repeat(65);
    let err = client
        .try_apply(&shop, &s(&env, &long), &Category::Groceries, &s(&env, ""))
        .unwrap_err()
        .unwrap();
    assert_eq!(err, Error::InvalidName.into());
    let err = client
        .try_apply(&shop, &s(&env, "Ok"), &Category::Groceries, &s(&env, &long))
        .unwrap_err()
        .unwrap();
    assert_eq!(err, Error::InvalidLocation.into());
}

#[test]
fn admin_approves_and_suspends() {
    let (env, client, admin) = setup(false);
    let school = Address::generate(&env);
    client.apply(
        &school,
        &s(&env, "Corona"),
        &Category::Education,
        &s(&env, ""),
    );
    client.approve(&school);
    assert_eq!(env.auths()[0].0, admin);
    assert_eq!(client.active_category(&school), Some(Category::Education));
    client.suspend(&school);
    assert_eq!(client.active_category(&school), None);
    assert_eq!(
        client.get_merchant(&school).unwrap().status,
        MerchantStatus::Suspended
    );
}

#[test]
fn approving_unknown_merchant_fails() {
    let (env, client, _) = setup(false);
    let err = client
        .try_approve(&Address::generate(&env))
        .unwrap_err()
        .unwrap();
    assert_eq!(err, Error::NotFound.into());
}

#[test]
#[should_panic]
fn approve_without_admin_auth_panics() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(Registry, (admin, false));
    let client = RegistryClient::new(&env, &id);
    let shop = Address::generate(&env);
    env.mock_all_auths();
    client.apply(&shop, &s(&env, "Shop"), &Category::Groceries, &s(&env, ""));
    env.set_auths(&[]);
    client.approve(&shop);
}

#[test]
fn only_admin_can_change_category() {
    let (env, client, admin) = setup(true);
    let shop = Address::generate(&env);
    client.apply(&shop, &s(&env, "Shop"), &Category::Groceries, &s(&env, ""));
    client.set_category(&shop, &Category::Health);
    assert_eq!(env.auths()[0].0, admin);
    assert_eq!(client.active_category(&shop), Some(Category::Health));
}

#[test]
fn merchant_updates_profile_but_keeps_category() {
    let (env, client, _) = setup(true);
    let shop = Address::generate(&env);
    client.apply(&shop, &s(&env, "Shop"), &Category::Groceries, &s(&env, ""));
    client.update_profile(&shop, &s(&env, "Shop & Co"), &s(&env, "Yaba, Lagos"));
    assert_eq!(env.auths()[0].0, shop);
    let m = client.get_merchant(&shop).unwrap();
    assert_eq!(m.name, s(&env, "Shop & Co"));
    assert_eq!(m.category, Category::Groceries);
}

#[test]
fn toggling_enrollment_changes_new_applicants() {
    let (env, client, _) = setup(false);
    client.set_open_enrollment(&true);
    let a = Address::generate(&env);
    assert_eq!(
        client.apply(&a, &s(&env, "A"), &Category::Transport, &s(&env, "")),
        MerchantStatus::Active
    );
    client.set_open_enrollment(&false);
    let b = Address::generate(&env);
    assert_eq!(
        client.apply(&b, &s(&env, "B"), &Category::Transport, &s(&env, "")),
        MerchantStatus::Pending
    );
}

#[test]
fn list_merchants_paginates() {
    let (env, client, _) = setup(true);
    for i in 0..7u32 {
        let m = Address::generate(&env);
        let name = std::format!("Merchant {i}");
        client.apply(&m, &s(&env, &name), &Category::Groceries, &s(&env, ""));
    }
    assert_eq!(client.list_merchants(&0, &5).len(), 5);
    assert_eq!(client.list_merchants(&5, &5).len(), 2);
    assert_eq!(client.list_merchants(&10, &5).len(), 0);
    let err = client.try_list_merchants(&0, &0).unwrap_err().unwrap();
    assert_eq!(err, Error::InvalidLimit.into());
}

#[test]
fn transfer_admin_needs_both_signatures() {
    let (env, client, admin) = setup(false);
    let next = Address::generate(&env);
    client.transfer_admin(&next);
    let signers: std::vec::Vec<Address> = env.auths().iter().map(|a| a.0.clone()).collect();
    assert!(signers.contains(&admin));
    assert!(signers.contains(&next));
    assert_eq!(client.admin(), next);
}
