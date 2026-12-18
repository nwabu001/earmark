import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  HandCoins,
  Link2,
  Lock,
  Pencil,
  ShieldCheck,
  Store,
  Undo2,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PayForm } from "../components/PayForm";
import { ReceiptList } from "../components/ReceiptList";
import { RequireWallet } from "../components/Setup";
import { AmountInput, CategoryIcon, EnvelopeRing, Money, ProgressBar } from "../components/money";
import { AddressChip, Badge, Button, Card, CopyButton, EmptyState, Field, Modal, Skeleton, Stat } from "../components/ui";
import { useAccountState } from "../lib/account";
import { listReceipts, read, readers, submit, writers, type Vault } from "../lib/chain";
import { categoryMeta, tagOf, toCategory, type CategoryTag } from "../lib/categories";
import { formatDate, formatDateTime, parseAmount, perPeriod, relativeTime, toInputAmount, tryParseAmount } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { nameFor } from "../lib/names";
import { useTx } from "../lib/useTx";
import { useWallet } from "../lib/wallet";

type Dialog = null | "pay" | "fund" | "cash" | "limits" | "extend" | "reclaim" | "close";

export function PlanDetail() {
  return (
    <RequireWallet>
      <PlanDetailInner />
    </RequireWallet>
  );
}

function PlanDetailInner() {
  const { id } = useParams();
  const planId = useMemo(() => {
    try {
      return BigInt(id ?? "");
    } catch {
      return null;
    }
  }, [id]);
  const { address } = useWallet();
  const [dialog, setDialog] = useState<Dialog>(null);

  const data = useAsync(async () => {
    if (planId === null) return null;
    const overview = await read(readers.vault.plan_overview({ plan_id: planId }));
    const receipts = await listReceipts(planId, overview.plan.receipt_count);
    return { overview, receipts };
  }, [planId?.toString()]);

  if (data.loading && !data.data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!data.data) {
    return (
      <EmptyState
        icon={<XCircle className="h-6 w-6" />}
        title="Plan not found"
        body="Check the link, or make sure you're on the right network."
        action={
          <Link to="/app">
            <Button variant="secondary">Back to overview</Button>
          </Link>
        }
      />
    );
  }

  const { overview, receipts } = data.data;
  const { plan, envelopes } = overview;
  const isSponsor = address === plan.sponsor;
  const isBeneficiary = address === plan.beneficiary;
  const active = plan.status === 0;
  const now = BigInt(Math.floor(Date.now() / 1000));
  const locked = plan.committed_until > now;
  const cash = envelopes.find((e) => tagOf(e.category) === "Cash");
  const done = () => {
    setDialog(null);
    data.reload();
  };
  const planLink = `${window.location.origin}/app/plans/${plan.id}`;

  return (
    <>
      <Link
        to={isSponsor ? "/app/send" : "/app/family"}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> {isSponsor ? "Plans you fund" : "Your plans"}
      </Link>

      <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone={active ? "forest" : "gray"}>{active ? "Active" : "Closed"}</Badge>
            <Badge>Plan #{plan.id.toString()}</Badge>
            {isSponsor && <Badge tone="ink">You fund this</Badge>}
            {isBeneficiary && <Badge tone="amber">In your name</Badge>}
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{plan.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
            <AddressChip address={plan.sponsor} label={isSponsor ? "You" : (nameFor(plan.sponsor) ?? "Sponsor")} />
            <span>→</span>
            <AddressChip address={plan.beneficiary} label={isBeneficiary ? "You" : (nameFor(plan.beneficiary) ?? "Family")} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {active && isBeneficiary && (
            <Button icon={<Store className="h-4 w-4" />} onClick={() => setDialog("pay")}>
              Pay a merchant
            </Button>
          )}
          {active && isBeneficiary && cash && (
            <Button variant="secondary" icon={<Banknote className="h-4 w-4" />} onClick={() => setDialog("cash")}>
              Withdraw pocket money
            </Button>
          )}
          {active && (
            <Button variant={isBeneficiary ? "secondary" : "primary"} icon={<HandCoins className="h-4 w-4" />} onClick={() => setDialog("fund")}>
              Top up
            </Button>
          )}
          {active && isSponsor && (
            <Button variant="secondary" icon={<Store className="h-4 w-4" />} onClick={() => setDialog("pay")}>
              Pay a bill directly
            </Button>
          )}
          <CopyButton value={planLink} label="Copy plan link" className="h-11 border border-line-strong bg-paper px-3.5 text-sm" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="grid grid-cols-2 gap-6 p-6 sm:grid-cols-4">
            <Stat label="Balance" value={<Money value={plan.balance} />} />
            <Stat label="Paid to merchants" value={<Money value={plan.total_spent} />} />
            <Stat label="Funded" value={<Money value={plan.total_funded} />} />
            <Stat
              label="Limits reset"
              value={formatDate(overview.period_end)}
              sub={relativeTime(overview.period_end)}
            />
          </Card>

          <Card className="p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Envelopes this period</h2>
                <p className="text-sm text-muted">
                  {formatDate(overview.period_start)} to {formatDate(overview.period_end)}
                </p>
              </div>
              {active && isSponsor && (
                <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setDialog("limits")}>
                  Edit limits
                </Button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {envelopes.map((e) => {
                const meta = categoryMeta(e.category);
                return (
                  <div key={meta.tag} className="flex items-center gap-4 rounded-2xl border border-line p-4">
                    <EnvelopeRing tag={e.category} spent={e.spent} limit={e.limit} size={64} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{meta.label}</p>
                      <p className="num text-sm">
                        <Money value={e.remaining} className="font-semibold" />{" "}
                        <span className="text-muted">
                          left of <Money value={e.limit} />
                        </span>
                      </p>
                      <div className="mt-2">
                        <ProgressBar value={e.spent} max={e.limit} color={meta.color} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-muted">
              Limits apply to the family's own payments {perPeriod(plan.period_secs)}. Bills the sponsor pays directly don't use
              them up.
            </p>
          </Card>

          <Card className="p-4 sm:p-6">
            <div className="mb-2 flex items-center justify-between px-2 sm:px-0">
              <h2 className="font-semibold">Receipts</h2>
              <span className="text-sm text-muted">{plan.receipt_count} on-chain</span>
            </div>
            <ReceiptList receipts={receipts} empty="Payments, top-ups and withdrawals will appear here." />
          </Card>
        </div>

        <aside className="space-y-5">
          <Card className="p-6">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-forest-600" />
              <h3 className="font-semibold">Commitment</h3>
            </div>
            <p className="mt-2 text-sm text-ink-soft">
              {plan.committed_until === 0n
                ? "No lock. The sponsor can take back unspent money at any time."
                : locked
                  ? `The sponsor can't take money back before ${formatDate(plan.committed_until)}.`
                  : `The lock ended on ${formatDate(plan.committed_until)}. The sponsor can take back unspent money.`}
            </p>
            {active && isSponsor && (
              <div className="mt-4 flex flex-col gap-2">
                <Button size="sm" variant="secondary" icon={<CalendarClock className="h-4 w-4" />} onClick={() => setDialog("extend")}>
                  Extend the commitment
                </Button>
                <Button size="sm" variant="secondary" disabled={locked} icon={<Undo2 className="h-4 w-4" />} onClick={() => setDialog("reclaim")}>
                  Take back money
                </Button>
                <Button size="sm" variant="danger" disabled={locked} icon={<XCircle className="h-4 w-4" />} onClick={() => setDialog("close")}>
                  Close plan
                </Button>
              </div>
            )}
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-forest-600" />
              <h3 className="font-semibold">How this plan is protected</h3>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-soft">
              <li>Money can only go to merchants verified in the Earmark registry, in the categories above.</li>
              {cash && <li>Pocket money of up to <Money value={cash.limit} /> {perPeriod(plan.period_secs)} can go to the family's own wallet.</li>}
              <li>Every movement leaves a public receipt on Stellar.</li>
            </ul>
            <p className="mt-4 text-xs text-muted">Created {formatDateTime(plan.created_at)}</p>
          </Card>

          {isBeneficiary && (
            <Card className="p-6">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-forest-600" />
                <h3 className="font-semibold">Paying in person</h3>
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                Scan the merchant's Earmark code with your phone camera, or open the payment link they send you. You'll confirm
                in your wallet.
              </p>
            </Card>
          )}
        </aside>
      </div>

      <Modal
        open={dialog === "pay"}
        onClose={() => setDialog(null)}
        title={isSponsor ? "Pay a bill directly" : "Pay a merchant"}
        description={
          isSponsor
            ? "Pay a verified merchant straight from this plan, for example a full term's fees. It doesn't use up the family's limits."
            : "Only verified merchants in your plan's categories can be paid."
        }
      >
        <PayForm plans={[overview]} onDone={done} />
      </Modal>
      <FundDialog open={dialog === "fund"} onClose={() => setDialog(null)} plan={plan} onDone={done} />
      {cash && <CashDialog open={dialog === "cash"} onClose={() => setDialog(null)} plan={plan} cash={cash} onDone={done} />}
      <LimitsDialog open={dialog === "limits"} onClose={() => setDialog(null)} overview={overview} onDone={done} />
      <ExtendDialog open={dialog === "extend"} onClose={() => setDialog(null)} plan={plan} onDone={done} />
      <ReclaimDialog open={dialog === "reclaim" || dialog === "close"} closing={dialog === "close"} onClose={() => setDialog(null)} plan={plan} onDone={done} />
    </>
  );
}

type DialogProps = { open: boolean; onClose: () => void; plan: Vault.Plan; onDone: () => void };

function FundDialog({ open, onClose, plan, onDone }: DialogProps) {
  const { address, sign } = useWallet();
  const { account, refresh } = useAccountState();
  const { run, pending } = useTx();
  const [amount, setAmount] = useState("");
  const value = tryParseAmount(amount);
  const balance = account?.tusd ?? 0n;
  const error = value !== null && value > balance ? "That's more than your wallet holds." : null;
  return (
    <Modal open={open} onClose={onClose} title="Top up this plan" description="The money follows the plan's rules once it's in.">
      <div className="space-y-5">
        <Field label="Amount" error={error} hint={<>Your wallet holds <Money value={balance} />.</>}>
          <AmountInput value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Button
          className="w-full"
          size="lg"
          disabled={!value || value <= 0n || !!error}
          loading={pending === "fund"}
          onClick={async () => {
            const r = await run(
              "fund",
              async () => submit(await writers(address!, sign).vault.fund({ plan_id: plan.id, from: address!, amount: parseAmount(amount) })),
              { success: "Plan topped up", contract: "vault" },
            );
            if (r !== false) {
              setAmount("");
              refresh();
              onDone();
            }
          }}
        >
          Add {value ? <Money value={value} /> : "money"}
        </Button>
      </div>
    </Modal>
  );
}

function CashDialog({ open, onClose, plan, cash, onDone }: DialogProps & { cash: Vault.EnvelopeStatus }) {
  const { address, sign } = useWallet();
  const { account, refresh } = useAccountState();
  const { run, pending } = useTx();
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const value = tryParseAmount(amount);
  const max = cash.remaining < plan.balance ? cash.remaining : plan.balance;
  const error = value !== null && value > max ? "That's more than is left this period." : null;
  const needsTrust = account?.tusd == null;
  return (
    <Modal open={open} onClose={onClose} title="Withdraw pocket money" description="Money from the Cash envelope goes to your own wallet to spend freely.">
      <div className="space-y-5">
        {needsTrust && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
            Your wallet needs to accept test dollars first. Use the setup steps on the Overview page.
          </p>
        )}
        <Field label="Amount" error={error} hint={<>Up to <Money value={max} /> available now.</>}>
          <AmountInput value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Note">
          <input className="input" maxLength={64} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="Optional" />
        </Field>
        <Button
          className="w-full"
          size="lg"
          disabled={!value || value <= 0n || !!error || needsTrust}
          loading={pending === "cash"}
          onClick={async () => {
            const r = await run(
              "cash",
              async () => submit(await writers(address!, sign).vault.withdraw_cash({ plan_id: plan.id, amount: parseAmount(amount), memo: memo.trim() })),
              { success: "Pocket money sent to your wallet", contract: "vault" },
            );
            if (r !== false) {
              setAmount("");
              refresh();
              onDone();
            }
          }}
        >
          Withdraw
        </Button>
      </div>
    </Modal>
  );
}

function LimitsDialog({ open, onClose, overview, onDone }: { open: boolean; onClose: () => void; overview: Vault.PlanOverview; onDone: () => void }) {
  const { address, sign } = useWallet();
  const { run, pending } = useTx();
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(overview.envelopes.map((e) => [tagOf(e.category), toInputAmount(e.limit)])),
  );
  const valid = Object.values(limits).every((v) => (tryParseAmount(v) ?? 0n) > 0n);
  return (
    <Modal open={open} onClose={onClose} title="Edit limits" description={`The most that can be spent ${perPeriod(overview.plan.period_secs)} from each envelope.`}>
      <div className="space-y-3">
        {overview.envelopes.map((e) => {
          const tag = tagOf(e.category);
          return (
            <div key={tag} className="flex items-center gap-3">
              <CategoryIcon tag={tag} />
              <span className="flex-1 font-medium">{categoryMeta(tag).label}</span>
              <div className="w-40">
                <AmountInput value={limits[tag]} onChange={(ev) => setLimits((l) => ({ ...l, [tag]: ev.target.value }))} />
              </div>
            </div>
          );
        })}
        <p className="pt-1 text-xs text-muted">Spending already made this period still counts against the new limits.</p>
        <Button
          className="mt-2 w-full"
          size="lg"
          disabled={!valid}
          loading={pending === "limits"}
          onClick={async () => {
            const envelopes = Object.entries(limits).map(([tag, v]) => ({ category: toCategory(tag as CategoryTag), limit: parseAmount(v) }));
            const r = await run(
              "limits",
              async () => submit(await writers(address!, sign).vault.update_envelopes({ plan_id: overview.plan.id, envelopes })),
              { success: "Limits updated", contract: "vault" },
            );
            if (r !== false) onDone();
          }}
        >
          Save limits
        </Button>
      </div>
    </Modal>
  );
}

function ExtendDialog({ open, onClose, plan, onDone }: DialogProps) {
  const { address, sign } = useWallet();
  const { run, pending } = useTx();
  const base = Math.max(Number(plan.committed_until), Math.floor(Date.now() / 1000));
  const options = [3, 6, 12].map((m) => {
    const d = new Date(base * 1000);
    d.setMonth(d.getMonth() + m);
    return { label: `${m} more months`, until: BigInt(Math.floor(d.getTime() / 1000)) };
  });
  const [choice, setChoice] = useState(0);
  return (
    <Modal open={open} onClose={onClose} title="Extend the commitment" description="You can push the date later, never earlier.">
      <div className="space-y-2">
        {options.map((o, i) => (
          <label key={o.label} className={"flex cursor-pointer items-center justify-between rounded-xl border p-3 " + (choice === i ? "border-forest-500 bg-forest-50" : "border-line")}>
            <span className="flex items-center gap-2">
              <input type="radio" checked={choice === i} onChange={() => setChoice(i)} />
              {o.label}
            </span>
            <span className="text-sm text-muted">until {formatDate(o.until)}</span>
          </label>
        ))}
      </div>
      <Button
        className="mt-5 w-full"
        size="lg"
        loading={pending === "extend"}
        onClick={async () => {
          const r = await run(
            "extend",
            async () => submit(await writers(address!, sign).vault.extend_commitment({ plan_id: plan.id, committed_until: options[choice].until })),
            { success: "Commitment extended", contract: "vault" },
          );
          if (r !== false) onDone();
        }}
      >
        Commit until {formatDate(options[choice].until)}
      </Button>
    </Modal>
  );
}

function ReclaimDialog({ open, onClose, plan, onDone, closing }: DialogProps & { closing: boolean }) {
  const { address, sign } = useWallet();
  const { refresh } = useAccountState();
  const { run, pending } = useTx();
  const [amount, setAmount] = useState("");
  const value = tryParseAmount(amount);
  const error = value !== null && value > plan.balance ? "That's more than the plan holds." : null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={closing ? "Close this plan?" : "Take back money"}
      description={
        closing ? (
          <>
            The plan stops for good and its <Money value={plan.balance} /> balance comes back to your wallet. Your family will no
            longer be able to pay from it.
          </>
        ) : (
          "Unspent money comes back to your wallet. The plan keeps running with what's left."
        )
      }
    >
      {!closing && (
        <Field label="Amount" error={error} hint={<>The plan holds <Money value={plan.balance} />.</>}>
          <AmountInput value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
      )}
      <Button
        className="mt-5 w-full"
        size="lg"
        variant={closing ? "danger" : "primary"}
        disabled={!closing && (!value || value <= 0n || !!error)}
        loading={pending === "reclaim"}
        onClick={async () => {
          const w = writers(address!, sign).vault;
          const r = await run(
            "reclaim",
            async () => submit(closing ? await w.close_plan({ plan_id: plan.id }) : await w.reclaim({ plan_id: plan.id, amount: parseAmount(amount) })),
            { success: closing ? "Plan closed and balance returned" : "Money returned to your wallet", contract: "vault" },
          );
          if (r !== false) {
            setAmount("");
            refresh();
            onDone();
          }
        }}
      >
        {closing ? "Close plan" : "Take back"}
      </Button>
    </Modal>
  );
}
