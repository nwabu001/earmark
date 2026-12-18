import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronRight, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { Registry, Vault } from "../lib/chain";
import { getMerchant } from "../lib/chain";
import { relativeTime, shortAddress } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { nameFor } from "../lib/names";
import { CategoryIcon, Money } from "./money";

export function receiptTitle(r: Vault.Receipt, merchant?: Registry.Merchant | null): string {
  switch (r.kind.tag) {
    case "Payment":
      return merchant?.name ?? `Merchant ${shortAddress(r.counterparty)}`;
    case "Cash":
      return "Pocket money withdrawn";
    case "Funding":
      return `Top-up from ${nameFor(r.actor) ?? shortAddress(r.actor)}`;
    case "Reclaim":
      return "Returned to sponsor";
  }
}

function KindIcon({ r }: { r: Vault.Receipt }) {
  if (r.kind.tag === "Payment") return <CategoryIcon tag={r.kind.values[0]} />;
  const cls = "grid h-9 w-9 shrink-0 place-items-center rounded-xl";
  if (r.kind.tag === "Cash")
    return (
      <span className={cls} style={{ background: "#E6F6F4", color: "#0F766E" }}>
        <Banknote className="h-4 w-4" />
      </span>
    );
  if (r.kind.tag === "Funding")
    return (
      <span className={`${cls} bg-forest-50 text-forest-600`}>
        <ArrowDownLeft className="h-4 w-4" />
      </span>
    );
  return (
    <span className={`${cls} bg-amber-50 text-amber-700`}>
      <Undo2 className="h-4 w-4" />
    </span>
  );
}

export function ReceiptRow({ r, showPlan }: { r: Vault.Receipt; showPlan?: boolean }) {
  const merchant = useAsync(
    () => (r.kind.tag === "Payment" ? getMerchant(r.counterparty) : Promise.resolve(null)),
    [r.counterparty, r.kind.tag],
  );
  const incoming = r.kind.tag === "Funding";
  return (
    <Link
      to={`/receipt/${r.plan_id}/${r.seq}`}
      className="group flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-sand/70 sm:px-3"
    >
      <KindIcon r={r} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{receiptTitle(r, merchant.data)}</p>
        <p className="truncate text-xs text-muted">
          {r.memo || (r.kind.tag === "Payment" ? "Payment" : "")}
          {r.memo || r.kind.tag === "Payment" ? " · " : ""}
          {relativeTime(r.timestamp)}
          {showPlan ? ` · Plan #${r.plan_id}` : ""}
        </p>
      </div>
      <span className={"num text-sm font-semibold " + (incoming ? "text-forest-600" : "text-ink")}>
        {incoming ? "+" : "−"}
        <Money value={r.amount} />
      </span>
      <ChevronRight className="h-4 w-4 text-line-strong transition group-hover:text-muted" />
    </Link>
  );
}

export function ReceiptList({ receipts, showPlan, empty }: { receipts: Vault.Receipt[]; showPlan?: boolean; empty?: string }) {
  if (receipts.length === 0) {
    return (
      <div className="flex flex-col items-center py-10 text-center text-sm text-muted">
        <ArrowUpRight className="mb-2 h-5 w-5" />
        {empty ?? "No activity yet."}
      </div>
    );
  }
  return (
    <div className="divide-y divide-line">
      {receipts.map((r) => (
        <ReceiptRow key={`${r.plan_id}-${r.seq}`} r={r} showPlan={showPlan} />
      ))}
    </div>
  );
}
