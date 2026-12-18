//! # Earmark Registry
//!
//! The directory of merchants that Earmark plans are allowed to pay.
//!
//! Every merchant belongs to exactly one spending [`Category`] (a school is
//! `Education`, a clinic is `Health`, and so on). The Earmark vault asks this
//! contract, at payment time, whether a merchant is active and in which
//! category, so a sponsor's rules ("only school fees") are enforced on-chain.
//!
//! Merchants apply themselves. An operator (the `admin`) approves or suspends
//! them. On testnet the admin can switch on *open enrollment* so that new
//! applicants are activated immediately, which lets anyone try the full flow.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    BytesN, ContractExecutable, Env, String, Vec,
};

/// Spending categories. Variant names are part of the public interface: the
/// vault contract decodes this enum by name, so never rename a variant.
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
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum MerchantStatus {
    Pending = 0,
    Active = 1,
    Suspended = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Merchant {
    pub address: Address,
    pub name: String,
    pub category: Category,
    /// Free text such as "Ikeja, Lagos, NG". Shown to payers, never trusted.
    pub location: String,
    pub status: MerchantStatus,
    pub registered_at: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    OpenEnrollment,
    Count,
    /// Index -> merchant address, for paginated listing.
    ByIndex(u32),
    Merchant(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyRegistered = 1,
    NotFound = 2,
    InvalidName = 3,
    InvalidLocation = 4,
    InvalidLimit = 5,
}

// ---------------------------------------------------------------- events

#[contractevent(topics = ["merchant", "applied"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantApplied {
    #[topic]
    pub merchant: Address,
    pub category: Category,
    pub status: MerchantStatus,
}

#[contractevent(topics = ["merchant", "status"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantStatusChanged {
    #[topic]
    pub merchant: Address,
    pub status: MerchantStatus,
}

#[contractevent(topics = ["merchant", "category"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantCategoryChanged {
    #[topic]
    pub merchant: Address,
    pub category: Category,
}

#[contractevent(topics = ["registry", "enrollment"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EnrollmentChanged {
    pub open: bool,
}

// ------------------------------------------------------------- constants

const MAX_NAME_LEN: u32 = 64;
const MAX_LOCATION_LEN: u32 = 64;
const MAX_PAGE: u32 = 50;

/// About 30 days of ledgers at ~5s, the window after which we bump TTLs.
const TTL_THRESHOLD: u32 = 518_400;
/// About 120 days.
const TTL_EXTEND_TO: u32 = 2_073_600;

#[contract]
pub struct Registry;

#[contractimpl]
impl Registry {
    pub fn __constructor(env: Env, admin: Address, open_enrollment: bool) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&DataKey::OpenEnrollment, &open_enrollment);
        env.storage().instance().set(&DataKey::Count, &0u32);
    }

    // ------------------------------------------------------------ merchants

    /// A business applies to receive Earmark payments. Returns the status it
    /// starts in: `Active` under open enrollment, `Pending` otherwise.
    pub fn apply(
        env: Env,
        merchant: Address,
        name: String,
        category: Category,
        location: String,
    ) -> MerchantStatus {
        merchant.require_auth();
        bump_instance(&env);
        let key = DataKey::Merchant(merchant.clone());
        if env.storage().persistent().has(&key) {
            panic_with_error!(&env, Error::AlreadyRegistered);
        }
        validate_text(&env, &name, MAX_NAME_LEN, Error::InvalidName);
        validate_location(&env, &location);

        let status = if Self::open_enrollment(env.clone()) {
            MerchantStatus::Active
        } else {
            MerchantStatus::Pending
        };
        let record = Merchant {
            address: merchant.clone(),
            name,
            category,
            location,
            status,
            registered_at: env.ledger().timestamp(),
        };
        save_merchant(&env, &record);

        let index: u32 = env.storage().instance().get(&DataKey::Count).unwrap_or(0);
        let index_key = DataKey::ByIndex(index);
        env.storage().persistent().set(&index_key, &merchant);
        bump_persistent(&env, &index_key);
        env.storage().instance().set(&DataKey::Count, &(index + 1));

        MerchantApplied {
            merchant,
            category,
            status,
        }
        .publish(&env);
        status
    }

    /// A merchant edits its display name or location. The category can only
    /// be changed by the operator, so a business cannot reclassify itself.
    pub fn update_profile(env: Env, merchant: Address, name: String, location: String) {
        merchant.require_auth();
        bump_instance(&env);
        validate_text(&env, &name, MAX_NAME_LEN, Error::InvalidName);
        validate_location(&env, &location);
        let mut record = load_merchant(&env, &merchant);
        record.name = name;
        record.location = location;
        save_merchant(&env, &record);
    }

    // ---------------------------------------------------------- operator

    pub fn approve(env: Env, merchant: Address) {
        Self::set_status(env, merchant, MerchantStatus::Active);
    }

    pub fn suspend(env: Env, merchant: Address) {
        Self::set_status(env, merchant, MerchantStatus::Suspended);
    }

    pub fn set_category(env: Env, merchant: Address, category: Category) {
        require_admin(&env);
        let mut record = load_merchant(&env, &merchant);
        record.category = category;
        save_merchant(&env, &record);
        MerchantCategoryChanged { merchant, category }.publish(&env);
    }

    pub fn set_open_enrollment(env: Env, open: bool) {
        require_admin(&env);
        env.storage()
            .instance()
            .set(&DataKey::OpenEnrollment, &open);
        EnrollmentChanged { open }.publish(&env);
    }

    /// Hands the operator role to `new_admin`. Both parties must sign, so the
    /// role can never be sent to an address nobody controls.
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

    // ------------------------------------------------------------- views

    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }

    pub fn open_enrollment(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::OpenEnrollment)
            .unwrap_or(false)
    }

    pub fn merchant_count(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::Count).unwrap_or(0)
    }

    pub fn get_merchant(env: Env, merchant: Address) -> Option<Merchant> {
        env.storage().persistent().get(&DataKey::Merchant(merchant))
    }

    /// The category of `merchant` if, and only if, it is active. This is the
    /// single call the vault makes before releasing funds.
    pub fn active_category(env: Env, merchant: Address) -> Option<Category> {
        match Self::get_merchant(env, merchant) {
            Some(m) if m.status == MerchantStatus::Active => Some(m.category),
            _ => None,
        }
    }

    /// Merchants in registration order, `limit` at most 50 per page.
    pub fn list_merchants(env: Env, start: u32, limit: u32) -> Vec<Merchant> {
        if limit == 0 || limit > MAX_PAGE {
            panic_with_error!(&env, Error::InvalidLimit);
        }
        let count = Self::merchant_count(env.clone());
        let end = start.saturating_add(limit).min(count);
        let mut out = Vec::new(&env);
        let mut i = start;
        while i < end {
            let addr: Option<Address> = env.storage().persistent().get(&DataKey::ByIndex(i));
            if let Some(addr) = addr {
                if let Some(m) = Self::get_merchant(env.clone(), addr) {
                    out.push_back(m);
                }
            }
            i += 1;
        }
        out
    }
}

impl Registry {
    fn set_status(env: Env, merchant: Address, status: MerchantStatus) {
        require_admin(&env);
        let mut record = load_merchant(&env, &merchant);
        record.status = status;
        save_merchant(&env, &record);
        MerchantStatusChanged { merchant, status }.publish(&env);
    }
}

// --------------------------------------------------------------- helpers

fn require_admin(env: &Env) {
    let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
    admin.require_auth();
    bump_instance(env);
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_merchant(env: &Env, merchant: &Address) -> Merchant {
    env.storage()
        .persistent()
        .get(&DataKey::Merchant(merchant.clone()))
        .unwrap_or_else(|| panic_with_error!(env, Error::NotFound))
}

fn save_merchant(env: &Env, record: &Merchant) {
    let key = DataKey::Merchant(record.address.clone());
    env.storage().persistent().set(&key, record);
    bump_persistent(env, &key);
}

fn validate_text(env: &Env, value: &String, max: u32, error: Error) {
    let len = value.len();
    if len == 0 || len > max {
        panic_with_error!(env, error);
    }
}

fn validate_location(env: &Env, value: &String) {
    if value.len() > MAX_LOCATION_LEN {
        panic_with_error!(env, Error::InvalidLocation);
    }
}

#[cfg(test)]
mod test;
