/**
 * Turns contract, wallet and network errors into sentences a person can act on.
 * Contract errors arrive as text containing "Error(Contract, #N)".
 */
export type ContractName = "vault" | "registry" | "faucet";

const VAULT: Record<number, string> = {
  1: "Earmark is paused for maintenance. Funds are safe, and sponsors can still take back money once their commitment ends.",
  2: "That plan doesn't exist.",
  3: "This wallet isn't allowed to do that on this plan.",
  4: "Enter an amount greater than zero.",
  5: "Check the envelopes: 1 to 8 of them, each category once, each limit above zero.",
  6: "Pick how often the limits reset: between an hour and a year.",
  7: "The commitment date can be at most two years away.",
  8: "This plan has been closed.",
  9: "That merchant isn't verified yet, so the plan can't pay them.",
  10: "This plan has no envelope for that merchant's category.",
  11: "That's more than is left in this envelope for the current period.",
  12: "The plan doesn't have enough money left. Ask the sponsor to top it up.",
  13: "The sponsor committed this money until a later date, so it can't be taken back yet.",
  14: "Give the plan a name of up to 48 characters.",
  15: "Keep the note under 64 characters.",
  16: "The sponsor and the family member must be different wallets.",
  17: "This wallet has reached the limit of 100 plans.",
  18: "Ask for at most 50 records at a time.",
  19: "That amount is too large.",
};

const REGISTRY: Record<number, string> = {
  1: "This wallet is already registered as a merchant.",
  2: "No merchant is registered at that address.",
  3: "Give the business a name of 2 to 48 characters.",
  4: "Give a location of 2 to 64 characters.",
  5: "Ask for at most 50 merchants at a time.",
};

const FAUCET: Record<number, string> = {
  1: "You already claimed test dollars recently. Try again later.",
  2: "The test-dollar faucet is empty right now.",
  3: "The faucet amount isn't set.",
};

const TABLES: Record<ContractName, Record<number, string>> = { vault: VAULT, registry: REGISTRY, faucet: FAUCET };

export function friendlyError(err: unknown, contract?: ContractName): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : JSON.stringify(err);
  const msg = raw ?? "";

  const code = /Error\(Contract, #(\d+)\)/.exec(msg)?.[1];
  if (code) {
    const n = Number(code);
    if (contract && TABLES[contract][n]) return TABLES[contract][n];
    for (const t of Object.values(TABLES)) if (t[n]) return t[n];
  }
  if (/trustline|TrustLine|trust line/i.test(msg) || /#13\b.*token/i.test(msg)) {
    return "This wallet needs to accept test dollars first.";
  }
  if (/declin|reject|denied|cancel/i.test(msg)) return "You cancelled the request in your wallet.";
  if (/Account not found|does not exist/i.test(msg)) {
    return "This wallet isn't active on the network yet. Fund it with test XLM first.";
  }
  if (/insufficient|balance/i.test(msg) && /fee|XLM|native/i.test(msg)) {
    return "This wallet needs a little XLM to pay network fees.";
  }
  if (/Failed to fetch|NetworkError|timeout/i.test(msg)) {
    return "Couldn't reach the Stellar network. Check your connection and try again.";
  }
  return msg.length > 220 ? `${msg.slice(0, 220)}…` : msg || "Something went wrong.";
}
