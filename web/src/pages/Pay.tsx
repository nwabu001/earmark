import { BadgeCheck, CheckCircle2, ReceiptText, XCircle } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PayForm } from "../components/PayForm";
import { RequireWallet } from "../components/Setup";
import { Money } from "../components/money";
import { Button, Card, EmptyState, Spinner } from "../components/ui";
import { getMerchant, loadPlans, read, readers } from "../lib/chain";
import { categoryMeta } from "../lib/categories";
import { useAsync } from "../lib/hooks";
import { parsePayLink } from "../lib/paylink";
import { useWallet } from "../lib/wallet";

/** Opened from a merchant's QR code or link: /pay?to=G…&amount=…&memo=… */
export function Pay() {
  const [params] = useSearchParams();
  const req = parsePayLink(params);
  const merchant = useAsync(() => (req ? getMerchant(req.to) : Promise.resolve(null)), [req?.to]);

  if (!req) {
    return (
      <EmptyState icon={<XCircle className="h-6 w-6" />} title="This payment link isn't valid" body="Ask the merchant to share their Earmark code again." />
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <Card className="mb-5 p-6 text-center">
        {merchant.loading ? (
          <Spinner className="mx-auto h-6 w-6" />
        ) : merchant.data ? (
          <>
            <p className="text-sm text-muted">Payment request from</p>
            <h1 className="mt-1 flex items-center justify-center gap-2 font-display text-3xl font-semibold">
              {merchant.data.name}
              {merchant.data.status === 1 && <BadgeCheck className="h-6 w-6 text-forest-500" />}
            </h1>
            <p className="mt-1 text-ink-soft">
              {categoryMeta(merchant.data.category).label} · {merchant.data.location}
            </p>
            {req.amount && <Money value={req.amount} className="mt-4 block font-display text-4xl font-semibold" />}
            {req.memo && <p className="mt-1 text-sm text-muted">{req.memo}</p>}
          </>
        ) : (
          <p className="text-ink-soft">This address isn't a registered Earmark merchant.</p>
        )}
      </Card>
      {merchant.data && (
        <RequireWallet title="Connect your wallet to pay" body="Use the wallet your Earmark plan was sent to.">
          <PayInner to={req.to} amount={req.amount} memo={req.memo} />
        </RequireWallet>
      )}
    </div>
  );
}

function PayInner({ to, amount, memo }: { to: string; amount?: bigint; memo?: string }) {
  const { address } = useWallet();
  const [done, setDone] = useState<{ planId: bigint; seq: number } | null>(null);
  const plans = useAsync(async () => {
    if (!address) return [];
    const [mine, funded] = await Promise.all([
      read(readers.vault.plans_by_beneficiary({ beneficiary: address })),
      read(readers.vault.plans_by_sponsor({ sponsor: address })),
    ]);
    return (await loadPlans([...mine, ...funded])).filter((p) => p.plan.status === 0);
  }, [address]);

  if (done) {
    return (
      <Card className="p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-forest-500" />
        <h2 className="mt-4 font-display text-2xl font-semibold">Payment sent</h2>
        <p className="mt-1 text-ink-soft">The merchant has the money and a receipt is on-chain.</p>
        <Link to={`/receipt/${done.planId}/${done.seq}`}>
          <Button className="mt-6" icon={<ReceiptText className="h-4 w-4" />}>
            View receipt
          </Button>
        </Link>
      </Card>
    );
  }
  if (plans.loading) return <Spinner className="mx-auto h-6 w-6" />;
  if ((plans.data ?? []).length === 0) {
    return (
      <EmptyState
        icon={<XCircle className="h-6 w-6" />}
        title="No active plans for this wallet"
        body="Payments come from an Earmark plan. Ask the person supporting you to create one for this wallet."
      />
    );
  }
  return (
    <Card className="p-6">
      <PayForm plans={plans.data!} initialMerchant={to} initialAmount={amount} initialMemo={memo} onDone={setDone} />
    </Card>
  );
}
