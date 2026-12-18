import {
  Asset,
  BASE_FEE,
  Operation,
  StrKey,
  TransactionBuilder,
  rpc,
} from "@stellar/stellar-sdk";
import type { contract } from "@stellar/stellar-sdk";
import { config } from "../config";
import * as Faucet from "../contracts/faucet";
import * as Registry from "../contracts/registry";
import * as Vault from "../contracts/vault";

export { Faucet, Registry, Vault };

export const server = new rpc.Server(config.rpcUrl, { allowHttp: config.rpcUrl.startsWith("http://") });

/** The test dollar: a classic asset wrapped as a Stellar Asset Contract. */
export const token = config.tokenIssuer ? new Asset(config.tokenCode, config.tokenIssuer) : null;

export type SignTransaction = (
  xdr: string,
  opts?: { networkPassphrase?: string; address?: string },
) => Promise<{ signedTxXdr: string; signerAddress?: string }>;

function options(contractId: string, publicKey?: string, signTransaction?: SignTransaction) {
  return {
    contractId,
    networkPassphrase: config.passphrase,
    rpcUrl: config.rpcUrl,
    allowHttp: config.rpcUrl.startsWith("http://"),
    publicKey,
    signTransaction,
  };
}

/** Clients for read-only calls: they simulate and never ask a wallet to sign. */
export const readers = {
  vault: new Vault.Client(options(config.vaultId)),
  registry: new Registry.Client(options(config.registryId)),
  faucet: new Faucet.Client(options(config.faucetId)),
};

/** Clients that sign as `address` through the connected wallet. */
export function writers(address: string, sign: SignTransaction) {
  return {
    vault: new Vault.Client(options(config.vaultId, address, sign)),
    registry: new Registry.Client(options(config.registryId, address, sign)),
    faucet: new Faucet.Client(options(config.faucetId, address, sign)),
  };
}

export interface TxOutcome<T> {
  result: T;
  hash?: string;
}

/** Signs and submits a contract call, waiting until it lands in a ledger. */
export async function submit<T>(tx: contract.AssembledTransaction<T>): Promise<TxOutcome<T>> {
  const sent = await tx.signAndSend();
  const hash =
    sent.sendTransactionResponse?.hash ??
    (sent.getTransactionResponse as { txHash?: string } | undefined)?.txHash;
  return { result: sent.result, hash };
}

/** Reads the value of a read-only contract call. */
export async function read<T>(tx: Promise<contract.AssembledTransaction<T>>): Promise<T> {
  return (await tx).result;
}

export function isAccountId(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value.trim());
}

export interface AccountState {
  exists: boolean;
  /** Native balance in stroops. */
  xlm: bigint;
  /** Test-dollar balance in its smallest unit, or null without a trustline. */
  tusd: bigint | null;
}

export async function getAccountState(address: string): Promise<AccountState> {
  let xlm: bigint;
  try {
    const entry = await server.getAccountEntry(address);
    xlm = BigInt(entry.balance);
  } catch {
    return { exists: false, xlm: 0n, tusd: null };
  }
  let tusd: bigint | null = null;
  if (token) {
    try {
      const res = await server.getAssetBalance(address, token, config.passphrase);
      tusd = res.balanceEntry ? BigInt(res.balanceEntry.amount) : null;
    } catch {
      tusd = null;
    }
  }
  return { exists: true, xlm, tusd };
}

/** Creates and funds a testnet account through Friendbot. */
export async function fundWithFriendbot(address: string): Promise<void> {
  const res = await fetch(`${config.friendbotUrl}?addr=${encodeURIComponent(address)}`);
  if (!res.ok) {
    const text = await res.text();
    if (/already funded|createAccountAlreadyExist/i.test(text)) return;
    throw new Error("Friendbot couldn't fund this account. Try again in a minute.");
  }
}

/** Sends a classic transaction that lets this account hold test dollars. */
export async function addTrustline(address: string, sign: SignTransaction): Promise<string> {
  if (!token) throw new Error("The test dollar isn't configured.");
  const account = await server.getAccount(address);
  const tx = new TransactionBuilder(account, { fee: (Number(BASE_FEE) * 10).toString(), networkPassphrase: config.passphrase })
    .addOperation(Operation.changeTrust({ asset: token }))
    .setTimeout(180)
    .build();
  const { signedTxXdr } = await sign(tx.toXDR(), { networkPassphrase: config.passphrase, address });
  const signed = TransactionBuilder.fromXDR(signedTxXdr, config.passphrase);
  const sent = await server.sendTransaction(signed);
  if (sent.status === "ERROR") throw new Error("The network rejected the trustline transaction.");
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error("The trustline transaction didn't go through.");
  }
  return sent.hash;
}

// ---------- Merchant lookups, cached for the session ----------

const merchantCache = new Map<string, Promise<Registry.Merchant | null>>();

export function getMerchant(address: string): Promise<Registry.Merchant | null> {
  let hit = merchantCache.get(address);
  if (!hit) {
    hit = read(readers.registry.get_merchant({ merchant: address }))
      .then((m) => (m ?? null) as Registry.Merchant | null)
      .catch(() => null);
    merchantCache.set(address, hit);
  }
  return hit;
}

export function forgetMerchant(address: string) {
  merchantCache.delete(address);
}

/** Every merchant in the registry, paged 50 at a time. */
export async function listAllMerchants(): Promise<Registry.Merchant[]> {
  const count = await read(readers.registry.merchant_count());
  const all: Registry.Merchant[] = [];
  for (let start = 0; start < count; start += 50) {
    const page = await read(readers.registry.list_merchants({ start, limit: 50 }));
    all.push(...page);
  }
  for (const m of all) merchantCache.set(m.address, Promise.resolve(m));
  return all;
}

/** All receipts of a plan, newest first. */
export async function listReceipts(planId: bigint, count: number): Promise<Vault.Receipt[]> {
  const all: Vault.Receipt[] = [];
  for (let start = 0; start < count; start += 50) {
    all.push(...(await read(readers.vault.receipts({ plan_id: planId, start, limit: 50 }))));
  }
  return all.reverse();
}

export async function listMerchantReceipts(merchant: string): Promise<Vault.Receipt[]> {
  const count = await read(readers.vault.merchant_receipt_count({ merchant }));
  const all: Vault.Receipt[] = [];
  for (let start = 0; start < count; start += 50) {
    all.push(...(await read(readers.vault.merchant_receipts({ merchant, start, limit: 50 }))));
  }
  return all.reverse();
}

export async function loadPlans(ids: bigint[]): Promise<Vault.PlanOverview[]> {
  const list = await Promise.all(ids.map((id) => read(readers.vault.plan_overview({ plan_id: id })).catch(() => null)));
  return list.filter((p): p is Vault.PlanOverview => p !== null).sort((a, b) => Number(b.plan.id - a.plan.id));
}
