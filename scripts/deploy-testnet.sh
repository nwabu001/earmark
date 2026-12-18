#!/usr/bin/env bash
# Deploys Earmark to Stellar testnet from scratch and seeds demo data.
#
#   ./scripts/deploy-testnet.sh            # full deploy + demo merchants + demo plan
#   SEED_DEMO=0 ./scripts/deploy-testnet.sh  # contracts only
#
# What it does:
#   1. Creates (or reuses) testnet identities in the Stellar CLI's own key store
#      (~/.config/stellar). No secret ever touches this repository.
#   2. Builds the three contracts and deploys them with their constructors.
#   3. Issues the TUSD test dollar, wraps it as a Stellar Asset Contract and
#      fills the faucet contract.
#   4. Registers demo merchants and creates a demo plan with real payments.
#   5. Writes deployments/testnet.json and web/.env.local.
#
# Needs: stellar CLI 30.x, rustup target wasm32v1-none, jq, internet access.
set -euo pipefail
cd "$(dirname "$0")/.."

NETWORK=testnet
CODE=${TOKEN_CODE:-TUSD}
SEED_DEMO=${SEED_DEMO:-1}
PREFIX=${KEY_PREFIX:-earmark}
WASM=target/wasm32v1-none/release
LOG=deployments/testnet.log
mkdir -p deployments
: > "$LOG"

say() { printf '\n\033[1;32m==>\033[0m %s\n' "$*"; }
need() { command -v "$1" >/dev/null || { echo "Missing $1. See README.md > Prerequisites." >&2; exit 1; }; }
need stellar
need jq

# 7-decimal amounts: dollars -> smallest unit
units() { echo "$(( $1 * 10000000 ))"; }

key() {
  local name="$PREFIX-$1"
  if ! stellar keys address "$name" >/dev/null 2>&1; then
    stellar keys generate "$name" --network "$NETWORK" --fund >/dev/null
  else
    stellar keys fund "$name" --network "$NETWORK" >/dev/null 2>&1 || true
  fi
  stellar keys address "$name"
}

invoke() { # invoke <contract-id> <source-name> -- args...
  local id=$1 src=$2; shift 2
  stellar contract invoke --id "$id" --source "$PREFIX-$src" --network "$NETWORK" "$@" 2>>"$LOG"
}

say "Identities (stored by the Stellar CLI, not in this repo)"
ADMIN=$(key admin)
ISSUER=$(key issuer)
echo "admin   $ADMIN"
echo "issuer  $ISSUER"

say "Building contracts"
stellar contract build >/dev/null

say "Deploying merchant registry (open enrollment for the demo)"
REGISTRY_ID=$(stellar contract deploy --wasm "$WASM/earmark_registry.wasm" --source "$PREFIX-admin" --network "$NETWORK" \
  --alias earmark-registry -- --admin "$ADMIN" --open_enrollment true 2>>"$LOG")
echo "registry $REGISTRY_ID"

say "Issuing $CODE and wrapping it as a Stellar Asset Contract"
ASSET="$CODE:$ISSUER"
TOKEN_ID=$(stellar contract asset deploy --asset "$ASSET" --source "$PREFIX-issuer" --network "$NETWORK" --alias earmark-token 2>>"$LOG" \
  || stellar contract id asset --asset "$ASSET" --network "$NETWORK")
echo "token    $TOKEN_ID"

say "Deploying vault"
VAULT_ID=$(stellar contract deploy --wasm "$WASM/earmark_vault.wasm" --source "$PREFIX-admin" --network "$NETWORK" \
  --alias earmark-vault -- --admin "$ADMIN" --registry "$REGISTRY_ID" --token "$TOKEN_ID" 2>>"$LOG")
echo "vault    $VAULT_ID"

say "Deploying faucet (500 $CODE per claim, once an hour)"
FAUCET_ID=$(stellar contract deploy --wasm "$WASM/earmark_faucet.wasm" --source "$PREFIX-admin" --network "$NETWORK" \
  --alias earmark-faucet -- --admin "$ADMIN" --token "$TOKEN_ID" --amount "$(units 500)" --cooldown_secs 3600 2>>"$LOG")
echo "faucet   $FAUCET_ID"

say "Minting 10,000,000 $CODE into the faucet"
invoke "$TOKEN_ID" issuer -- mint --to "$FAUCET_ID" --amount "$(units 10000000)" >/dev/null

trust() { stellar tx new change-trust --source "$PREFIX-$1" --line "$ASSET" --network "$NETWORK" >/dev/null 2>>"$LOG" || true; }
pay()   { stellar tx new payment --source "$PREFIX-issuer" --destination "$1" --asset "$ASSET" --amount "$(units "$2")" --network "$NETWORK" >/dev/null 2>>"$LOG"; }

DEMO_PLAN=""
MERCHANTS_JSON="[]"
if [ "$SEED_DEMO" = "1" ]; then
  say "Registering demo merchants"
  # name | category | location   (fictional businesses)
  while IFS='|' read -r slug name category location; do
    addr=$(key "m-$slug")
    trust "m-$slug"
    invoke "$REGISTRY_ID" "m-$slug" -- apply --merchant "$addr" --name "$name" --category "$category" --location "$location" >/dev/null || true
    echo "  $name ($category) $addr"
    MERCHANTS_JSON=$(jq -c --arg a "$addr" --arg n "$name" --arg c "$category" '. + [{address:$a,name:$n,category:$c}]' <<<"$MERCHANTS_JSON")
  done <<'LIST'
greenfield|Greenfield Academy|Education|Yaba, Lagos
carepoint|CarePoint Pharmacy|Health|Ikeja, Lagos
nkechi|Mama Nkechi Provisions|Groceries|Surulere, Lagos
brightgrid|BrightGrid Power|Utilities|Lekki, Lagos
sunrise|Sunrise Lettings|Housing|East Legon, Accra
kijani|Kijani Books & Uniforms|Education|Westlands, Nairobi
LIST

  say "Creating a demo plan: sponsor abroad -> family member"
  SPONSOR=$(key sponsor)
  FAMILY=$(key family)
  trust sponsor
  trust family
  pay "$SPONSOR" 2000
  NOW=$(date +%s)
  COMMIT=$(( NOW + 180 * 86400 ))
  ENVELOPES=$(jq -c -n --arg e "$(units 300)" --arg h "$(units 100)" --arg c "$(units 50)" \
    '[{category:"Education",limit:$e},{category:"Health",limit:$h},{category:"Cash",limit:$c}]')
  DEMO_PLAN=$(invoke "$VAULT_ID" sponsor -- create_plan --sponsor "$SPONSOR" --beneficiary "$FAMILY" \
    --title "Ada's school & health" --envelopes "$ENVELOPES" --period_secs 2592000 \
    --committed_until "$COMMIT" --deposit "$(units 900)" | tr -d '"')
  echo "  plan #$DEMO_PLAN"

  GREEN=$(stellar keys address "$PREFIX-m-greenfield")
  CARE=$(stellar keys address "$PREFIX-m-carepoint")
  invoke "$VAULT_ID" family -- spend --plan_id "$DEMO_PLAN" --payer "$FAMILY" --merchant "$GREEN" --amount "$(units 120)" --memo "Term 2 fees" >/dev/null
  invoke "$VAULT_ID" family -- spend --plan_id "$DEMO_PLAN" --payer "$FAMILY" --merchant "$CARE" --amount "$(units 35)" --memo "Inhaler refill" >/dev/null
  invoke "$VAULT_ID" family -- withdraw_cash --plan_id "$DEMO_PLAN" --amount "$(units 20)" --memo "Bus fare" >/dev/null
  invoke "$VAULT_ID" sponsor -- spend --plan_id "$DEMO_PLAN" --payer "$SPONSOR" --merchant "$GREEN" --amount "$(units 250)" --memo "Uniform and books, paid by sponsor" >/dev/null
  echo "  3 merchant payments and 1 cash withdrawal recorded"

  say "Checking the contract rejects a payment to the wrong category"
  NKECHI=$(stellar keys address "$PREFIX-m-nkechi")
  if invoke "$VAULT_ID" family -- spend --plan_id "$DEMO_PLAN" --payer "$FAMILY" --merchant "$NKECHI" --amount "$(units 5)" --memo "should fail" >/dev/null 2>&1; then
    echo "  UNEXPECTED: groceries payment from a school plan went through" >&2; exit 1
  else
    echo "  rejected as expected (no Groceries envelope)"
  fi
fi

say "Writing deployments/testnet.json and web/.env.local"
jq -n \
  --arg network "$NETWORK" --arg rpc "https://soroban-testnet.stellar.org" \
  --arg vault "$VAULT_ID" --arg registry "$REGISTRY_ID" --arg faucet "$FAUCET_ID" \
  --arg token "$TOKEN_ID" --arg code "$CODE" --arg issuer "$ISSUER" --arg admin "$ADMIN" \
  --arg plan "$DEMO_PLAN" --argjson merchants "$MERCHANTS_JSON" \
  --arg sponsor "$(stellar keys address "$PREFIX-sponsor" 2>/dev/null || true)" \
  --arg family "$(stellar keys address "$PREFIX-family" 2>/dev/null || true)" \
  --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{network:$network, rpcUrl:$rpc, deployedAt:$at, admin:$admin,
    contracts:{vault:$vault, registry:$registry, faucet:$faucet, token:$token},
    token:{code:$code, issuer:$issuer},
    demo:{plan:$plan, sponsor:$sponsor, family:$family, merchants:$merchants}}' > deployments/testnet.json

cat > web/.env.local <<ENV
VITE_NETWORK=testnet
VITE_RPC_URL=https://soroban-testnet.stellar.org
VITE_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
VITE_FRIENDBOT_URL=https://friendbot.stellar.org
VITE_EXPLORER_URL=https://stellar.expert/explorer/testnet
VITE_VAULT_ID=$VAULT_ID
VITE_REGISTRY_ID=$REGISTRY_ID
VITE_FAUCET_ID=$FAUCET_ID
VITE_TOKEN_ID=$TOKEN_ID
VITE_TOKEN_CODE=$CODE
VITE_TOKEN_ISSUER=$ISSUER
ENV

say "Done"
cat deployments/testnet.json
echo
echo "Explorer: https://stellar.expert/explorer/testnet/contract/$VAULT_ID"
echo "Next: cd web && npm run dev"
