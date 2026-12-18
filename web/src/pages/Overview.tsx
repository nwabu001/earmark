import { ArrowRight, HandCoins, Plus, Store, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { PlanCard } from "../components/PlanCard";
import { RequireWallet, SetupSteps } from "../components/Setup";
import { Money } from "../components/money";
import { Badge, Button, Card, PageHeader, Skeleton } from "../components/ui";
import { useAccountState } from "../lib/account";
import { getMerchant, loadPlans, read, readers } from "../lib/chain";
import { useAsync } from "../lib/hooks";
import { useWallet } from "../lib/wallet";

export function Overview() {
  return (
    <RequireWallet>
      <OverviewInner />
    </RequireWallet>
  );
}

function OverviewInner() {
  const { address } = useWallet();
  const { account } = useAccountState();
  const data = useAsync(async () => {
    if (!address) return null;
    const [sponsorIds, familyIds, merchant] = await Promise.all([
      read(readers.vault.plans_by_sponsor({ sponsor: address })),
      read(readers.vault.plans_by_beneficiary({ beneficiary: address })),
      getMerchant(address),
    ]);
    const [funding, receiving] = await Promise.all([loadPlans(sponsorIds), loadPlans(familyIds)]);
    return { funding, receiving, merchant };
  }, [address]);

  const funding = data.data?.funding ?? [];
  const receiving = data.data?.receiving ?? [];
  const merchant = data.data?.merchant;
  const committed = funding.filter((p) => p.plan.status === 0).reduce((s, p) => s + p.plan.balance, 0n);
  const available = receiving.filter((p) => p.plan.status === 0).reduce((s, p) => s + p.plan.balance, 0n);

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Welcome back"
        body="Everything this wallet sends, spends and receives through Earmark."
        actions={
          <Link to="/app/plans/new">
            <Button icon={<Plus className="h-4 w-4" />}>New plan</Button>
          </Link>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <SummaryCard
          icon={<Wallet className="h-5 w-5" />}
          label="In your wallet"
          value={account?.tusd != null ? <Money value={account.tusd} /> : "—"}
          sub={account?.tusd == null ? "Accept test dollars to start" : "Test dollars, free to send"}
        />
        <SummaryCard
          icon={<HandCoins className="h-5 w-5" />}
          label="Committed to plans you fund"
          value={<Money value={committed} />}
          sub={`${funding.length} plan${funding.length === 1 ? "" : "s"}`}
          to="/app/send"
        />
        <SummaryCard
          icon={<Store className="h-5 w-5" />}
          label="Available to you"
          value={<Money value={available} />}
          sub={`${receiving.length} plan${receiving.length === 1 ? "" : "s"} in your name`}
          to="/app/family"
        />
      </div>

      <div className="mt-6">
        <SetupSteps needDollars compact />
      </div>

      <Section title="Plans you fund" to="/app/send" loading={data.loading} empty={funding.length === 0}>
        <EmptyHint
          title="You haven't sent a plan yet"
          body="Set aside money for someone, split into envelopes like school fees and medicine."
          cta="Create a plan"
          to="/app/plans/new"
        />
        {funding.slice(0, 4).map((p) => (
          <PlanCard key={p.plan.id.toString()} overview={p} viewer={address} />
        ))}
      </Section>

      <Section title="Plans in your name" to="/app/family" loading={data.loading} empty={receiving.length === 0}>
        <EmptyHint
          title="No one has sent you a plan yet"
          body="When someone creates a plan for this wallet, it shows up here and you can pay merchants from it."
        />
        {receiving.slice(0, 4).map((p) => (
          <PlanCard key={p.plan.id.toString()} overview={p} viewer={address} />
        ))}
      </Section>

      <Card className="mt-10 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-700">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <p className="flex items-center gap-2 font-semibold">
              Your business
              {merchant &&
                (merchant.status === 1 ? (
                  <Badge tone="forest">Verified</Badge>
                ) : merchant.status === 0 ? (
                  <Badge tone="amber">Awaiting approval</Badge>
                ) : (
                  <Badge tone="danger">Suspended</Badge>
                ))}
            </p>
            <p className="text-sm text-ink-soft">
              {merchant ? `${merchant.name} · ${merchant.location}` : "Schools, clinics and shops can get paid from Earmark plans."}
            </p>
          </div>
        </div>
        <Link to="/app/merchant">
          <Button variant="secondary" icon={<ArrowRight className="h-4 w-4" />}>
            {merchant ? "Open merchant desk" : "Register a business"}
          </Button>
        </Link>
      </Card>
    </>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  sub,
  to,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub: string;
  to?: string;
}) {
  const body = (
    <Card className="h-full p-6 transition hover:shadow-lift">
      <div className="flex items-center gap-3 text-ink-soft">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-forest-50 text-forest-600">{icon}</span>
        <span className="text-sm font-medium">{label}</span>
      </div>
      <p className="num mt-4 font-display text-3xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-sm text-muted">{sub}</p>
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function Section({
  title,
  to,
  loading,
  empty,
  children,
}: {
  title: string;
  to: string;
  loading: boolean;
  empty: boolean;
  children: [React.ReactNode, React.ReactNode];
}) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold">{title}</h2>
        {!empty && (
          <Link to={to} className="text-sm font-medium text-forest-600 hover:underline">
            See all
          </Link>
        )}
      </div>
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : empty ? (
        children[0]
      ) : (
        <div className="grid gap-5 md:grid-cols-2">{children[1]}</div>
      )}
    </section>
  );
}

function EmptyHint({ title, body, cta, to }: { title: string; body: string; cta?: string; to?: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line-strong bg-paper/60 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-ink-soft">{body}</p>
      </div>
      {cta && to && (
        <Link to={to}>
          <Button size="sm">{cta}</Button>
        </Link>
      )}
    </div>
  );
}
