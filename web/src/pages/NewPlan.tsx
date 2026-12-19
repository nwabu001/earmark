import { ArrowLeft, ArrowRight, Check, Lock, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RequireWallet, SetupSteps } from "../components/Setup";
import { AmountInput, CategoryIcon, Money } from "../components/money";
import { Button, Card, Field, PageHeader } from "../components/ui";
import { useAccountState } from "../lib/account";
import { isAccountId, submit, writers } from "../lib/chain";
import { CATEGORIES, CATEGORY_ORDER, toCategory, type CategoryTag } from "../lib/categories";
import { DEMO_NAMES } from "../lib/demo";
import { formatAmount, formatDate, parseAmount, perPeriod, PERIODS, tryParseAmount } from "../lib/format";
import { saveName } from "../lib/names";
import { useTx } from "../lib/useTx";
import { useWallet } from "../lib/wallet";

type EnvelopeDraft = { tag: CategoryTag; limit: string };

const TEMPLATES: { name: string; blurb: string; envelopes: EnvelopeDraft[] }[] = [
  {
    name: "School & health",
    blurb: "Fees, books and medicine, plus a little pocket money",
    envelopes: [
      { tag: "Education", limit: "300" },
      { tag: "Health", limit: "100" },
      { tag: "Cash", limit: "50" },
    ],
  },
  {
    name: "Household support",
    blurb: "Food, rent and bills for parents back home",
    envelopes: [
      { tag: "Groceries", limit: "200" },
      { tag: "Housing", limit: "300" },
      { tag: "Utilities", limit: "60" },
      { tag: "Cash", limit: "80" },
    ],
  },
  {
    name: "Aid basket",
    blurb: "Restricted cash assistance for an aid programme",
    envelopes: [
      { tag: "Groceries", limit: "150" },
      { tag: "Health", limit: "50" },
      { tag: "Utilities", limit: "30" },
    ],
  },
  {
    name: "Small business",
    blurb: "Stock and transport for a family business",
    envelopes: [
      { tag: "Business", limit: "400" },
      { tag: "Transport", limit: "60" },
    ],
  },
];

const LOCKS = [
  { label: "No lock", months: 0 },
  { label: "3 months", months: 3 },
  { label: "6 months", months: 6 },
  { label: "1 year", months: 12 },
];

export function NewPlan() {
  return (
    <RequireWallet title="Connect the wallet you'll send from">
      <Wizard />
    </RequireWallet>
  );
}

function Wizard() {
  const { address, sign, demo } = useWallet();
  const { account, refresh } = useAccountState();
  const { run, pending } = useTx();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [beneficiary, setBeneficiary] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [envelopes, setEnvelopes] = useState<EnvelopeDraft[]>(TEMPLATES[0].envelopes);
  const [period, setPeriod] = useState<number>(PERIODS[2].secs);
  const [deposit, setDeposit] = useState("");
  const [lockMonths, setLockMonths] = useState(6);

  const beneficiaryError =
    beneficiary && !isAccountId(beneficiary)
      ? "That isn't a Stellar account address. It starts with G and has 56 characters."
      : beneficiary.trim() === address
        ? "You can't send a plan to your own wallet."
        : null;
  const titleError = title.length > 48 ? "Keep it under 48 characters." : null;
  const step0Ok = isAccountId(beneficiary) && beneficiary.trim() !== address && title.trim().length > 0 && !titleError;

  const envelopeErrors = envelopes.map((e) => {
    const v = tryParseAmount(e.limit);
    return v === null || v <= 0n ? "Enter a limit" : null;
  });
  const step1Ok = envelopes.length > 0 && envelopes.every((_, i) => !envelopeErrors[i]);
  const monthlyTotal = envelopes.reduce((s, e) => s + (tryParseAmount(e.limit) ?? 0n), 0n);

  const depositValue = tryParseAmount(deposit || "0");
  const balance = account?.tusd ?? 0n;
  const depositError =
    depositValue === null ? "Enter an amount like 250" : depositValue > balance ? "That's more than your wallet holds." : null;
  const committedUntil = useMemo(() => {
    if (lockMonths === 0) return 0n;
    const d = new Date();
    d.setMonth(d.getMonth() + lockMonths);
    return BigInt(Math.floor(d.getTime() / 1000));
  }, [lockMonths]);

  const used = new Set(envelopes.map((e) => e.tag));
  const available = CATEGORY_ORDER.filter((t) => !used.has(t));

  async function create() {
    if (!address) return;
    const out = await run(
      "create",
      async () => {
        const tx = await writers(address, sign).vault.create_plan({
          sponsor: address,
          beneficiary: beneficiary.trim(),
          title: title.trim(),
          envelopes: envelopes.map((e) => ({ category: toCategory(e.tag), limit: parseAmount(e.limit) })),
          period_secs: BigInt(period),
          committed_until: committedUntil,
          deposit: depositValue ?? 0n,
        });
        return submit(tx);
      },
      { success: "Plan created", body: "Share the plan link with your family so they can start paying merchants.", contract: "vault" },
    );
    if (out !== false && out !== undefined) {
      if (name.trim()) saveName(beneficiary.trim(), name);
      refresh();
      navigate(`/app/plans/${out.toString()}`);
    }
  }

  const steps = ["Who it's for", "Envelopes", "Fund & commit"];

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/app/send" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to plans
      </Link>
      <PageHeader eyebrow="New plan" title="Send money with a purpose" />

      <ol className="mb-8 flex items-center gap-2">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              className={
                "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold " +
                (i < step ? "bg-forest-600 text-white" : i === step ? "bg-ink text-white" : "bg-line text-muted")
              }
            >
              {i < step ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <span className={"hidden text-sm font-medium sm:inline " + (i === step ? "text-ink" : "text-muted")}>{s}</span>
            {i < steps.length - 1 && <span className="mx-1 h-px flex-1 bg-line-strong" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card className="space-y-6 p-6 sm:p-8">
          <Field
            label="Their Stellar wallet address"
            htmlFor="beneficiary"
            error={beneficiaryError}
            hint="Ask them to copy it from Freighter, LOBSTR or any Stellar wallet."
          >
            <input
              id="beneficiary"
              className="input font-mono text-sm"
              placeholder="G…"
              value={beneficiary}
              onChange={(e) => setBeneficiary(e.target.value.trim())}
              spellCheck={false}
            />
            {demo?.role === "sponsor" && beneficiary !== demo.family && (
              <button
                type="button"
                onClick={() => {
                  setBeneficiary(demo.family);
                  setName(DEMO_NAMES.family);
                }}
                className="mt-2 rounded-full bg-forest-50 px-3 py-1 text-xs font-medium text-forest-700 hover:bg-forest-100"
              >
                Use {DEMO_NAMES.family}'s demo wallet
              </button>
            )}
          </Field>
          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Their name" htmlFor="name" hint="Only saved on this device, to label the plan for you.">
              <input id="name" className="input" placeholder="Ada" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Plan name" htmlFor="title" error={titleError} hint="Both of you will see this.">
              <input
                id="title"
                className="input"
                placeholder="Ada's school year"
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button disabled={!step0Ok} onClick={() => setStep(1)} icon={<ArrowRight className="h-4 w-4" />}>
              Continue
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {TEMPLATES.map((t) => {
              const active = JSON.stringify(t.envelopes) === JSON.stringify(envelopes);
              return (
                <button
                  key={t.name}
                  onClick={() => setEnvelopes(t.envelopes)}
                  className={
                    "rounded-2xl border p-4 text-left transition " +
                    (active ? "border-forest-500 bg-forest-50 ring-4 ring-forest-100" : "border-line bg-paper hover:border-ink/30")
                  }
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{t.name}</p>
                    <div className="flex -space-x-1.5">
                      {t.envelopes.map((e) => (
                        <CategoryIcon key={e.tag} tag={e.tag} size="sm" />
                      ))}
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">{t.blurb}</p>
                </button>
              );
            })}
          </div>

          <Card className="p-6 sm:p-8">
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-semibold">Envelopes and limits</h3>
                <p className="text-sm text-muted">The most that can be spent from each envelope {perPeriod(period)}.</p>
              </div>
              <select className="input w-auto" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
                {PERIODS.map((p) => (
                  <option key={p.secs} value={p.secs}>
                    Resets {p.label.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <ul className="space-y-3">
              {envelopes.map((e, i) => {
                const meta = CATEGORIES[e.tag];
                return (
                  <li key={e.tag} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                    <CategoryIcon tag={e.tag} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{meta.label}</p>
                      <p className="truncate text-xs text-muted">{meta.blurb}</p>
                    </div>
                    <div className="w-36">
                      <AmountInput
                        aria-label={`${meta.label} limit`}
                        value={e.limit}
                        className={envelopeErrors[i] ? "border-danger" : ""}
                        onChange={(ev) =>
                          setEnvelopes((list) => list.map((x, j) => (j === i ? { ...x, limit: ev.target.value } : x)))
                        }
                      />
                    </div>
                    <button
                      className="rounded-lg p-2 text-muted hover:bg-danger-50 hover:text-danger disabled:opacity-30"
                      onClick={() => setEnvelopes((list) => list.filter((_, j) => j !== i))}
                      disabled={envelopes.length === 1}
                      aria-label={`Remove ${meta.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {available.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {available.map((t) => (
                  <button
                    key={t}
                    onClick={() => setEnvelopes((list) => [...list, { tag: t, limit: "50" }])}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 py-1.5 text-sm text-ink-soft hover:border-forest-500 hover:text-forest-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> {CATEGORIES[t].label}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-6 flex items-center justify-between rounded-2xl bg-sand px-4 py-3 text-sm">
              <span className="text-ink-soft">Most that can be spent {perPeriod(period)}</span>
              <Money value={monthlyTotal} className="font-semibold" />
            </div>
          </Card>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)} icon={<ArrowLeft className="h-4 w-4" />}>
              Back
            </Button>
            <Button disabled={!step1Ok} onClick={() => setStep(2)} icon={<ArrowRight className="h-4 w-4" />}>
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <SetupSteps needDollars compact />
          <Card className="space-y-7 p-6 sm:p-8">
            <Field
              label="Put money in now"
              error={depositError}
              hint={
                <>
                  Your wallet holds <Money value={balance} />. You or anyone else can top the plan up later.
                </>
              }
            >
              <AmountInput value={deposit} onChange={(e) => setDeposit(e.target.value)} />
              <div className="mt-2 flex flex-wrap gap-2">
                {[monthlyTotal, monthlyTotal * 3n].filter((v) => v > 0n).map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setDeposit(formatAmount(v).replace(/,/g, ""))}
                    className="rounded-full bg-sand px-3 py-1 text-xs font-medium text-ink-soft hover:bg-line"
                  >
                    {i === 0 ? "One period" : "Three periods"} · <Money value={v} />
                  </button>
                ))}
              </div>
            </Field>

            <div>
              <p className="label flex items-center gap-1.5">
                <Lock className="h-4 w-4" /> Commit the money until
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {LOCKS.map((l) => (
                  <button
                    key={l.label}
                    onClick={() => setLockMonths(l.months)}
                    className={
                      "rounded-xl border px-3 py-2.5 text-sm font-medium transition " +
                      (lockMonths === l.months ? "border-forest-500 bg-forest-50 text-forest-700" : "border-line hover:border-ink/30")
                    }
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted">
                {lockMonths === 0
                  ? "You can take back unspent money at any time."
                  : `You can't take money back before ${formatDate(committedUntil)}. Your family can count on it until then.`}
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-sand/50 p-5">
              <p className="text-sm font-semibold">Summary</p>
              <dl className="mt-3 space-y-2 text-sm">
                <Row k="Plan" v={title} />
                <Row k="For" v={name ? `${name} (${beneficiary.slice(0, 4)}…${beneficiary.slice(-4)})` : `${beneficiary.slice(0, 4)}…${beneficiary.slice(-4)}`} />
                <Row k="Envelopes" v={envelopes.map((e) => CATEGORIES[e.tag].label).join(", ")} />
                <Row k="Limits reset" v={PERIODS.find((p) => p.secs === period)?.label ?? ""} />
                <Row k="First deposit" v={<Money value={depositValue ?? 0n} />} />
              </dl>
            </div>
          </Card>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(1)} icon={<ArrowLeft className="h-4 w-4" />}>
              Back
            </Button>
            <Button size="lg" disabled={!!depositError} loading={pending === "create"} onClick={create}>
              Create plan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}
