import { ArrowLeft, BadgeCheck, ExternalLink, Printer, ReceiptText, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Logo } from "../components/Logo";
import { receiptTitle } from "../components/ReceiptList";
import { CategoryPill, Money } from "../components/money";
import { AddressChip, Button, Card, EmptyState, Skeleton } from "../components/ui";
import { config } from "../config";
import { getMerchant, read, readers } from "../lib/chain";
import { formatDateTime } from "../lib/format";
import { useAsync } from "../lib/hooks";

/** A public, shareable receipt read straight from the vault contract. */
export function ReceiptPage() {
  const { planId, seq } = useParams();
  const data = useAsync(async () => {
    const pid = BigInt(planId ?? "0");
    const s = Number(seq ?? "-1");
    const [page, plan] = await Promise.all([
      read(readers.vault.receipts({ plan_id: pid, start: s, limit: 1 })),
      read(readers.vault.get_plan({ plan_id: pid })),
    ]);
    const r = page[0];
    if (!r) return null;
    const merchant = r.kind.tag === "Payment" ? await getMerchant(r.counterparty) : null;
    return { r, plan, merchant };
  }, [planId, seq]);

  if (data.loading) return <Skeleton className="mx-auto h-[28rem] max-w-lg" />;
  if (!data.data) {
    return <EmptyState icon={<XCircle className="h-6 w-6" />} title="Receipt not found" body="Check the link and the network." />;
  }
  const { r, plan, merchant } = data.data;
  const kindLabel = { Payment: "Payment to a verified merchant", Cash: "Pocket money withdrawal", Funding: "Top-up", Reclaim: "Returned to sponsor" }[r.kind.tag];

  return (
    <div className="mx-auto max-w-lg">
      <Link to={`/app/plans/${plan.id}`} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink print:hidden">
        <ArrowLeft className="h-4 w-4" /> Plan #{plan.id.toString()}
      </Link>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-dashed border-line-strong bg-sand/50 px-6 py-4">
          <Logo />
          <span className="flex items-center gap-1.5 text-xs font-semibold text-forest-700">
            <ReceiptText className="h-4 w-4" /> Receipt
          </span>
        </div>
        <div className="px-6 py-8 text-center">
          <p className="text-sm text-muted">{kindLabel}</p>
          <Money value={r.amount} className="mt-2 block font-display text-5xl font-semibold tracking-tight" code />
          <p className="mt-3 flex items-center justify-center gap-1.5 text-lg font-semibold">
            {receiptTitle(r, merchant)}
            {merchant?.status === 1 && <BadgeCheck className="h-5 w-5 text-forest-500" />}
          </p>
          {merchant && <p className="text-sm text-muted">{merchant.location}</p>}
          {r.kind.tag === "Payment" && (
            <div className="mt-4 flex justify-center">
              <CategoryPill tag={r.kind.values[0]} />
            </div>
          )}
        </div>
        <dl className="space-y-3 border-t border-line px-6 py-5 text-sm">
          <Row k="Plan" v={`${plan.title} (#${plan.id})`} />
          <Row k="Receipt number" v={`${plan.id}-${r.seq}`} />
          <Row k="Date" v={formatDateTime(r.timestamp)} />
          {r.memo && <Row k="Note" v={r.memo} />}
          <Row k="Signed by" v={<AddressChip address={r.actor} />} />
          <Row k="Paid to" v={<AddressChip address={r.counterparty} />} />
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sand/40 px-6 py-4 print:hidden">
          <a
            href={`${config.explorerUrl}/contract/${config.vaultId}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-forest-600 hover:underline"
          >
            Verify on Stellar Expert <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <Button size="sm" variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </Card>
      <p className="mt-4 text-center text-xs text-muted">This receipt is read live from the Earmark vault contract on Stellar.</p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}
