import { StrKey } from "@stellar/stellar-sdk";
import { tryParseAmount } from "./format";

export interface PayRequest {
  to: string;
  amount?: bigint;
  memo?: string;
}

/** Builds the link a merchant shows as a QR code: /pay?to=G…&amount=12.5&memo=… */
export function buildPayLink(origin: string, req: { to: string; amount?: string; memo?: string }): string {
  const url = new URL("/pay", origin);
  url.searchParams.set("to", req.to);
  if (req.amount && tryParseAmount(req.amount)) url.searchParams.set("amount", req.amount.replace(/,/g, ""));
  if (req.memo) url.searchParams.set("memo", req.memo.slice(0, 64));
  return url.toString();
}

/** Reads a payment request from a query string; returns null if the merchant address is missing or invalid. */
export function parsePayLink(search: string | URLSearchParams): PayRequest | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const to = params.get("to")?.trim() ?? "";
  if (!StrKey.isValidEd25519PublicKey(to)) return null;
  const amountStr = params.get("amount");
  const amount = amountStr ? tryParseAmount(amountStr) : null;
  const memo = params.get("memo")?.slice(0, 64) || undefined;
  return { to, amount: amount && amount > 0n ? amount : undefined, memo };
}
