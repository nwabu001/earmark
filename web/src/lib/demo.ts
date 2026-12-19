import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { config, isTestnet } from "../config";
import { addTrustline, fundWithFriendbot, getAccountState, submit, writers, type SignTransaction } from "./chain";
import { saveName } from "./names";

/**
 * Two throwaway testnet wallets, a sender and a family member, so anyone can
 * try both sides of Earmark without installing a wallet extension. The keys are
 * made in this browser, stay in its local storage and only ever hold test
 * money. Nothing here runs when the app is configured for another network.
 */
export type DemoRole = "sponsor" | "family";

export interface DemoWallets {
  role: DemoRole;
  sponsor: string;
  family: string;
}

export const DEMO_NAMES: Record<DemoRole, string> = { sponsor: "Tunde", family: "Ada" };
export const demoAvailable = isTestnet && Boolean(config.faucetId);

const KEY = "earmark.demo";

interface Stored {
  role: DemoRole;
  ready: boolean;
  sponsor: string;
  family: string;
}

function load(): Stored | null {
  if (!demoAvailable || typeof localStorage === "undefined") return null;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null;
    if (!s) return null;
    Keypair.fromSecret(s.sponsor);
    Keypair.fromSecret(s.family);
    return { ...s, role: s.role === "family" ? "family" : "sponsor" };
  } catch {
    return null;
  }
}

function publicView(s: Stored): DemoWallets {
  return {
    role: s.role,
    sponsor: Keypair.fromSecret(s.sponsor).publicKey(),
    family: Keypair.fromSecret(s.family).publicKey(),
  };
}

/** The demo wallets from an earlier visit, if their setup finished. */
export function restoreDemo(): DemoWallets | null {
  const s = load();
  return s?.ready ? publicView(s) : null;
}

export function setDemoRole(role: DemoRole): DemoWallets | null {
  const s = load();
  if (!s) return null;
  const next = { ...s, role };
  localStorage.setItem(KEY, JSON.stringify(next));
  return publicView(next);
}

export function clearDemo() {
  localStorage.removeItem(KEY);
}

/** Signs with whichever demo wallet the transaction is for. */
export const demoSign: SignTransaction = async (xdr, opts) => {
  const s = load();
  if (!s) throw new Error("The demo wallets are gone. Start the demo again.");
  const keys = [Keypair.fromSecret(s.sponsor), Keypair.fromSecret(s.family)];
  const signer = keys.find((k) => k.publicKey() === opts?.address) ?? keys[s.role === "sponsor" ? 0 : 1];
  const tx = TransactionBuilder.fromXDR(xdr, config.passphrase);
  tx.sign(signer);
  return { signedTxXdr: tx.toXDR(), signerAddress: signer.publicKey() };
};

/** Activates an account and lets it hold test dollars, skipping finished steps. */
async function prepare(address: string) {
  let state = await getAccountState(address);
  if (!state.exists) {
    await fundWithFriendbot(address);
    state = await getAccountState(address);
  }
  if (state.tusd === null) await addTrustline(address, demoSign);
}

/** Creates both wallets and gets them ready. Safe to call again after a failure. */
export async function startDemo(onStep: (label: string) => void): Promise<DemoWallets> {
  if (!demoAvailable) throw new Error("Demo wallets only work on testnet.");
  const s: Stored = load() ?? {
    role: "sponsor",
    ready: false,
    sponsor: Keypair.random().secret(),
    family: Keypair.random().secret(),
  };
  localStorage.setItem(KEY, JSON.stringify(s));
  const demo = publicView(s);

  onStep("Creating two test wallets…");
  await Promise.all([prepare(demo.sponsor), prepare(demo.family)]);

  const { tusd } = await getAccountState(demo.sponsor);
  if (!tusd) {
    onStep("Claiming test dollars…");
    await submit(await writers(demo.sponsor, demoSign).faucet.claim({ to: demo.sponsor }));
  }

  saveName(demo.sponsor, DEMO_NAMES.sponsor);
  saveName(demo.family, DEMO_NAMES.family);
  localStorage.setItem(KEY, JSON.stringify({ ...s, role: "sponsor", ready: true }));
  return { ...demo, role: "sponsor" };
}
