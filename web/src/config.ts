import { Networks } from "@stellar/stellar-sdk";

const env = import.meta.env;

function value(v: string | undefined, fallback = ""): string {
  return (v ?? "").trim() || fallback;
}

export const config = {
  network: value(env.VITE_NETWORK, "testnet"),
  rpcUrl: value(env.VITE_RPC_URL, "https://soroban-testnet.stellar.org"),
  passphrase: value(env.VITE_NETWORK_PASSPHRASE, Networks.TESTNET),
  friendbotUrl: value(env.VITE_FRIENDBOT_URL, "https://friendbot.stellar.org"),
  explorerUrl: value(env.VITE_EXPLORER_URL, "https://stellar.expert/explorer/testnet"),
  vaultId: value(env.VITE_VAULT_ID),
  registryId: value(env.VITE_REGISTRY_ID),
  faucetId: value(env.VITE_FAUCET_ID),
  tokenId: value(env.VITE_TOKEN_ID),
  tokenCode: value(env.VITE_TOKEN_CODE, "TUSD"),
  tokenIssuer: value(env.VITE_TOKEN_ISSUER),
};

export const isTestnet = config.passphrase === Networks.TESTNET;

/** True once the deploy script has written the contract IDs. */
export const isConfigured = Boolean(
  config.vaultId && config.registryId && config.tokenId && config.tokenIssuer,
);

export const explorer = {
  tx: (hash: string) => `${config.explorerUrl}/tx/${hash}`,
  account: (id: string) => `${config.explorerUrl}/${id.startsWith("C") ? "contract" : "account"}/${id}`,
};
