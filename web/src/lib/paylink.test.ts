import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { buildPayLink, parsePayLink } from "./paylink";

describe("pay links", () => {
  const to = Keypair.random().publicKey();

  it("round-trips a merchant request", () => {
    const link = buildPayLink("https://earmark.app", { to, amount: "1,250.50", memo: "Term 2 fees" });
    const parsed = parsePayLink(new URL(link).search);
    expect(parsed).toEqual({ to, amount: 12_505_000_000n, memo: "Term 2 fees" });
  });

  it("rejects links without a valid merchant", () => {
    expect(parsePayLink("?to=nope&amount=5")).toBeNull();
  });

  it("ignores a bad amount but keeps the merchant", () => {
    expect(parsePayLink(`?to=${to}&amount=abc`)).toEqual({ to, amount: undefined, memo: undefined });
  });
});
