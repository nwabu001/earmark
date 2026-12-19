import { Account, Asset, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../config", async (original) => {
  const real = await original<typeof import("../config")>();
  return { ...real, isTestnet: true, config: { ...real.config, passphrase: "Test SDF Network ; September 2015", faucetId: "C_FAUCET" } };
});

const { clearDemo, demoSign, restoreDemo, setDemoRole } = await import("./demo");

const sponsor = Keypair.random();
const family = Keypair.random();
let store: Map<string, string>;

function save(extra: object = {}) {
  store.set("earmark.demo", JSON.stringify({ role: "sponsor", ready: true, sponsor: sponsor.secret(), family: family.secret(), ...extra }));
}

function unsigned(source: string) {
  return new TransactionBuilder(new Account(source, "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset: new Asset("TUSD", sponsor.publicKey()) }))
    .setTimeout(60)
    .build();
}

function signedBy(xdr: string, kp: Keypair) {
  const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  return tx.signatures.length === 1 && kp.verify(tx.hash(), tx.signatures[0].signature);
}

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});

describe("demo wallets", () => {
  it("starts empty", () => {
    expect(restoreDemo()).toBeNull();
  });

  it("restores finished wallets and never exposes their secrets", () => {
    save();
    expect(restoreDemo()).toEqual({ role: "sponsor", sponsor: sponsor.publicKey(), family: family.publicKey() });
  });

  it("doesn't restore a half-finished setup or damaged data", () => {
    save({ ready: false });
    expect(restoreDemo()).toBeNull();
    save({ sponsor: "not-a-key" });
    expect(restoreDemo()).toBeNull();
    store.set("earmark.demo", "{oops");
    expect(restoreDemo()).toBeNull();
  });

  it("remembers which side you're on until you leave", () => {
    save();
    setDemoRole("family");
    expect(restoreDemo()?.role).toBe("family");
    clearDemo();
    expect(restoreDemo()).toBeNull();
  });

  it("signs with the wallet the transaction is for", async () => {
    save();
    const { signedTxXdr, signerAddress } = await demoSign(unsigned(family.publicKey()).toXDR(), { address: family.publicKey() });
    expect(signerAddress).toBe(family.publicKey());
    expect(signedBy(signedTxXdr, family)).toBe(true);
  });

  it("signs with the active side when no address is given", async () => {
    save();
    const { signedTxXdr } = await demoSign(unsigned(sponsor.publicKey()).toXDR());
    expect(signedBy(signedTxXdr, sponsor)).toBe(true);
  });
});
