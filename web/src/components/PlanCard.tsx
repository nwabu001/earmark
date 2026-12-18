import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Vault } from "../lib/chain";
import { tagOf } from "../lib/categories";
import { formatDate, perPeriod, shortAddress } from "../lib/format";
import { nameFor } from "../lib/names";
import { EnvelopeRing, Money } from "./money";
import { Badge } from "./ui";

export function PlanCard({ overview, viewer }: { overview: Vault.PlanOverview; viewer: string | null }) {
  const { plan, envelopes } = overview;
  const isSponsor = viewer === plan.sponsor;
  const other = isSponsor ? plan.beneficiary : plan.sponsor;
  const otherName = nameFor(other) ?? shortAddress(other);
  const closed = plan.status === 1;
  return (
    <Link
      to={`/app/plans/${plan.id}`}
      className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lift sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted">
            {isSponsor ? `For ${otherName}` : `From ${otherName}`} · Plan #{plan.id.toString()}
          </p>
          <h3 className="mt-1 truncate font-display text-xl font-semibold">{plan.title}</h3>
        </div>
        {closed ? <Badge>Closed</Badge> : <ArrowUpRight className="h-5 w-5 text-muted transition group-hover:text-forest-600" />}
      </div>
      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">Balance</p>
          <Money value={plan.balance} className="font-display text-3xl font-semibold tracking-tight" />
        </div>
        <div className="flex -space-x-2">
          {envelopes.slice(0, 5).map((e) => (
            <div key={tagOf(e.category)} className="rounded-full bg-paper p-0.5">
              <EnvelopeRing tag={e.category} spent={e.spent} limit={e.limit} size={38} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
        <span>Limits reset {perPeriod(plan.period_secs).replace("per ", "every ")}</span>
        <span>Committed until {formatDate(plan.committed_until)}</span>
      </div>
    </Link>
  );
}
