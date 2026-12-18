import { BadgeCheck, Search, Store } from "lucide-react";
import { useMemo, useState } from "react";
import type { Registry, Vault } from "../lib/chain";
import { getMerchant, isAccountId, listAllMerchants, submit, writers } from "../lib/chain";
import { categoryMeta, tagOf } from "../lib/categories";
import { parseAmount, shortAddress, toInputAmount, tryParseAmount } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { useTx } from "../lib/useTx";
import { useWallet } from "../lib/wallet";
import { AmountInput, CategoryIcon, CategoryPill, Money } from "./money";
import { Badge, Button, Field, Spinner } from "./ui";

/** How much `payer` may spend from `overview` at a merchant of `tag` right now. */
export function spendableFor(overview: Vault.PlanOverview, payer: string, tag: string): bigint | null {
  const env = overview.envelopes.find((e) => tagOf(e.category) === tag);
  if (!env || overview.plan.status !== 0) return null;
  const balance = overview.plan.balance;
  if (payer === overview.plan.sponsor) return balance;
  return env.remaining < balance ? env.remaining : balance;
}

export interface PayFormProps {
  plans: Vault.PlanOverview[];
  initialMerchant?: string;
  initialAmount?: bigint;
  initialMemo?: string;
  onDone: (receipt: { planId: bigint; seq: number }) => void;
}

export function PayForm({ plans, initialMerchant, initialAmount, initialMemo, onDone }: PayFormProps) {
  const { address, sign } = useWallet();
  const { run, pending } = useTx();
  const [merchantAddr, setMerchantAddr] = useState(initialMerchant ?? "");
  const [query, setQuery] = useState("");
  const [amount, setAmount] = useState(initialAmount ? toInputAmount(initialAmount) : "");
  const [memo, setMemo] = useState(initialMemo ?? "");
  const [planId, setPlanId] = useState<bigint | null>(plans.length === 1 ? plans[0].plan.id : null);

  const allowedTags = useMemo(
    () => new Set<string>(plans.flatMap((p) => p.envelopes.map((e) => tagOf(e.category))).filter((t) => t !== "Cash")),
    [plans],
  );

  const directory = useAsync(() => listAllMerchants(), []);
  const merchant = useAsync(
    () => (isAccountId(merchantAddr) ? getMerchant(merchantAddr) : Promise.resolve(null)),
    [merchantAddr],
  );

  const candidates = (directory.data ?? []).filter(
    (m) =>
      m.status === 1 &&
      allowedTags.has(tagOf(m.category)) &&
      (!query || `${m.name} ${m.location}`.toLowerCase().includes(query.toLowerCase())),
  );

  const m = merchant.data;
  const tag = m ? tagOf(m.category) : null;
  const usablePlans = tag && address ? plans.filter((p) => (spendableFor(p, address, tag) ?? 0n) > 0n) : [];
  const chosen = plans.find((p) => p.plan.id === planId) ?? (usablePlans.length === 1 ? usablePlans[0] : undefined);
  const limit = chosen && tag && address ? spendableFor(chosen, address, tag) : null;
  const value = tryParseAmount(amount);

  let problem: string | null = null;
  if (m && m.status !== 1) problem = "This merchant isn't verified yet, so plans can't pay them.";
  else if (m && tag && !allowedTags.has(tag)) problem = `None of your plans has a ${categoryMeta(tag).label} envelope.`;
  else if (m && usablePlans.length === 0) problem = `Nothing is left in your ${categoryMeta(tag!).label} envelopes this period.`;
  else if (value !== null && limit !== null && value > limit) problem = "That's more than this plan allows here right now.";
  if (memo.length > 64) problem = "Keep the note under 64 characters.";

  async function pay() {
    if (!address || !chosen || !m || value === null) return;
    const seq = await run(
      "pay",
      async () =>
        submit(
          await writers(address, sign).vault.spend({
            plan_id: chosen.plan.id,
            payer: address,
            merchant: m.address,
            amount: parseAmount(amount),
            memo: memo.trim(),
          }),
        ),
      { success: `Paid ${m.name}`, contract: "vault" },
    );
    if (seq !== false && seq !== undefined) onDone({ planId: chosen.plan.id, seq: Number(seq) });
  }

  if (!m) {
    return (
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            className="input pl-10"
            placeholder="Search merchants, or paste a merchant address"
            value={query}
            onChange={(e) => {
              const v = e.target.value.trim();
              if (isAccountId(v)) setMerchantAddr(v);
              else setQuery(e.target.value);
            }}
          />
        </div>
        {merchant.loading && isAccountId(merchantAddr) && <Spinner />}
        {isAccountId(merchantAddr) && !merchant.loading && !m && (
          <p className="text-sm text-danger">No merchant is registered at {shortAddress(merchantAddr)}.</p>
        )}
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {directory.loading ? (
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          ) : candidates.length === 0 ? (
            <p className="rounded-xl bg-sand p-4 text-sm text-ink-soft">
              No verified merchants match your plan's envelopes yet. Ask the school, clinic or shop to register on Earmark.
            </p>
          ) : (
            candidates.map((c) => <MerchantRow key={c.address} m={c} onPick={() => setMerchantAddr(c.address)} />)
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-2xl border border-line p-4">
        <CategoryIcon tag={m.category} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold">
            {m.name}
            {m.status === 1 && <BadgeCheck className="h-4 w-4 text-forest-500" />}
          </p>
          <p className="text-sm text-muted">{m.location}</p>
        </div>
        {!initialMerchant && (
          <button className="text-sm font-medium text-forest-600 hover:underline" onClick={() => setMerchantAddr("")}>
            Change
          </button>
        )}
      </div>

      {usablePlans.length > 1 && (
        <Field label="Pay from">
          <div className="space-y-2">
            {usablePlans.map((p) => (
              <label
                key={p.plan.id.toString()}
                className={
                  "flex cursor-pointer items-center justify-between rounded-xl border p-3 " +
                  (chosen?.plan.id === p.plan.id ? "border-forest-500 bg-forest-50" : "border-line")
                }
              >
                <span className="flex items-center gap-2">
                  <input type="radio" checked={chosen?.plan.id === p.plan.id} onChange={() => setPlanId(p.plan.id)} />
                  <span className="font-medium">{p.plan.title}</span>
                </span>
                <span className="text-sm text-muted">
                  up to <Money value={spendableFor(p, address!, tag!) ?? 0n} />
                </span>
              </label>
            ))}
          </div>
        </Field>
      )}

      <Field
        label="Amount"
        hint={
          limit !== null ? (
            <>
              You can pay up to <Money value={limit} /> here from <span className="font-medium">{chosen?.plan.title}</span>.
            </>
          ) : undefined
        }
      >
        <AmountInput value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus={!initialAmount} />
      </Field>
      <Field label="Note for the receipt" hint="For example: Term 2 fees, invoice 1043.">
        <input className="input" maxLength={64} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="Optional" />
      </Field>
      {problem && <p className="rounded-xl bg-danger-50 p-3 text-sm text-danger">{problem}</p>}
      <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
        {tag && <CategoryPill tag={tag} />}
        <Button
          size="lg"
          disabled={!!problem || !chosen || value === null || value <= 0n}
          loading={pending === "pay"}
          onClick={pay}
        >
          Pay {value && value > 0n ? <Money value={value} /> : ""}
        </Button>
      </div>
    </div>
  );
}

function MerchantRow({ m, onPick }: { m: Registry.Merchant; onPick: () => void }) {
  return (
    <button onClick={onPick} className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left transition hover:border-forest-500 hover:bg-forest-50/50">
      <CategoryIcon tag={m.category} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{m.name}</p>
        <p className="truncate text-xs text-muted">{m.location}</p>
      </div>
      <Badge tone="forest">
        <Store className="h-3 w-3" /> {categoryMeta(m.category).label}
      </Badge>
    </button>
  );
}
