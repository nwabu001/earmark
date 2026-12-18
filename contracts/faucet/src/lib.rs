//! # Earmark Faucet (testnet only)
//!
//! Hands out the demo stablecoin so judges and testers can try Earmark
//! without asking anyone for funds. Each address can claim a fixed amount
//! once per cooldown window. The faucet holds its own balance, topped up by
//! the deploy script.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env,
};

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Token,
    Amount,
    Cooldown,
    LastClaim(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    TooSoon = 1,
    Empty = 2,
    InvalidAmount = 3,
}

#[contractevent(topics = ["faucet", "claimed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Claimed {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

const TTL_THRESHOLD: u32 = 518_400;
const TTL_EXTEND_TO: u32 = 2_073_600;

#[contract]
pub struct Faucet;

#[contractimpl]
impl Faucet {
    pub fn __constructor(
        env: Env,
        admin: Address,
        token: Address,
        amount: i128,
        cooldown_secs: u64,
    ) {
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Amount, &amount);
        s.set(&DataKey::Cooldown, &cooldown_secs);
    }

    /// Sends the claim amount to `to`. Returns the amount sent.
    pub fn claim(env: Env, to: Address) -> i128 {
        to.require_auth();
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        let now = env.ledger().timestamp();
        let key = DataKey::LastClaim(to.clone());
        if let Some(last) = env.storage().temporary().get::<_, u64>(&key) {
            if now < last.saturating_add(Self::cooldown(env.clone())) {
                panic_with_error!(&env, Error::TooSoon);
            }
        }
        let amount = Self::amount(env.clone());
        let token = token::TokenClient::new(&env, &Self::token(env.clone()));
        let me = env.current_contract_address();
        if token.balance(&me) < amount {
            panic_with_error!(&env, Error::Empty);
        }
        token.transfer(&me, &to, &amount);
        env.storage().temporary().set(&key, &now);
        env.storage()
            .temporary()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        Claimed { to, amount }.publish(&env);
        amount
    }

    /// Seconds until `who` may claim again (0 if they can claim now).
    pub fn wait_time(env: Env, who: Address) -> u64 {
        let last: Option<u64> = env.storage().temporary().get(&DataKey::LastClaim(who));
        match last {
            Some(last) => last
                .saturating_add(Self::cooldown(env.clone()))
                .saturating_sub(env.ledger().timestamp()),
            None => 0,
        }
    }

    pub fn set_amount(env: Env, amount: i128) {
        Self::admin(env.clone()).require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        env.storage().instance().set(&DataKey::Amount, &amount);
    }

    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }

    pub fn amount(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::Amount).unwrap()
    }

    pub fn cooldown(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::Cooldown).unwrap()
    }
}

#[cfg(test)]
mod test {
    extern crate std;
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger};
    use soroban_sdk::token::{StellarAssetClient, TokenClient};

    fn setup() -> (Env, FaucetClient<'static>, TokenClient<'static>) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000);
        let admin = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let id = env.register(Faucet, (admin, sac.address(), 500i128, 86_400u64));
        StellarAssetClient::new(&env, &sac.address()).mint(&id, &1_200);
        (
            env.clone(),
            FaucetClient::new(&env, &id),
            TokenClient::new(&env, &sac.address()),
        )
    }

    #[test]
    fn claim_sends_tokens_once_per_cooldown() {
        let (env, faucet, token) = setup();
        let me = Address::generate(&env);
        assert_eq!(faucet.claim(&me), 500);
        assert_eq!(token.balance(&me), 500);
        assert_eq!(faucet.wait_time(&me), 86_400);
        assert_eq!(
            faucet.try_claim(&me).unwrap_err().unwrap(),
            Error::TooSoon.into()
        );
        env.ledger().set_timestamp(1_000 + 86_400);
        assert_eq!(faucet.wait_time(&me), 0);
        faucet.claim(&me);
        assert_eq!(token.balance(&me), 1_000);
    }

    #[test]
    fn empty_faucet_says_so() {
        let (env, faucet, _) = setup();
        faucet.claim(&Address::generate(&env));
        faucet.claim(&Address::generate(&env));
        assert_eq!(
            faucet
                .try_claim(&Address::generate(&env))
                .unwrap_err()
                .unwrap(),
            Error::Empty.into()
        );
    }

    #[test]
    fn admin_changes_amount() {
        let (env, faucet, token) = setup();
        faucet.set_amount(&100);
        let me = Address::generate(&env);
        faucet.claim(&me);
        assert_eq!(token.balance(&me), 100);
    }
}
