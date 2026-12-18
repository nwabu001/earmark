import { BadgeCheck, Clock, Download, Printer, QrCode, Store } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { ReceiptList } from "../components/ReceiptList";
import { RequireWallet, SetupSteps } from "../components/Setup";
import { AmountInput, CategoryIcon, Money } from "../components/money";
import { Badge, Button, Card, CopyButton, Field, PageHeader, Skeleton, Stat } from "../components/ui";
import { useAccountState } from "../lib/account";
import { forgetMerchant, getMerchant, listMerchantReceipts, read, readers, submit, writers, type Registry } from "../lib/chain";
import { CATEGORIES, MERCHANT_CATEGORIES, categoryMeta, toCategory, type MerchantCategoryTag } from "../lib/categories";
import { formatDate } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { buildPayLink } from "../lib/paylink";
import { useTx } from "../lib/useTx";
import { useWallet } from "../lib/wallet";

export function MerchantDesk() {
  return (
    <RequireWallet title="Connect your business wallet" body="This is the wallet your customers' plans will pay into.">
      <DeskInner />
    </RequireWallet>
  );
}

function DeskInner() {
  const { address } = useWallet();
  const data = useAsync(async () => {
    if (!address) return null;
    forgetMerchant(address);
    const [merchant, open] = await Promise.all([getMerchant(address), read(readers.registry.open_enrollment())]);
    return { merchant, open };
  }, [address]);

  if (data.loading && !data.data) return <Skeleton className="h-96" />;
  const merchant = data.data?.merchant;
  if (!merchant) return <Apply openEnrollment={data.data?.open ?? false} onDone={data.reload} />;
  return <Desk merchant={merchant} />;
}

function Apply({ openEnrollment, onDone }: { openEnrollment: boolean; onDone: () => void }) {
  const { address, sign } = useWallet();
  const { run, pending } = useTx();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState<MerchantCategoryTag>("Education");
  const ok = name.trim().length >= 2 && name.length <= 48 && location.trim().length >= 2 && location.length <= 64;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Get paid"
        title="Register your business"
        body="Schools, clinics, pharmacies, landlords and shops can accept payments from Earmark plans. No card fees, settled in seconds."
      />
      <div className="space-y-5">
        <SetupSteps compact />
        <Card className="space-y-6 p-6 sm:p-8">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Business name" hint="As customers know it.">
              <input className="input" maxLength={48} placeholder="Greenfield Academy" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Location" hint="Area and city.">
              <input className="input" maxLength={64} placeholder="Yaba, Lagos" value={location} onChange={(e) => setLocation(e.target.value)} />
            </Field>
          </div>
          <div>
            <p className="label">What do you sell?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {MERCHANT_CATEGORIES.map((t) => {
                const meta = CATEGORIES[t];
                return (
                  <button
                    key={t}
                    onClick={() => setCategory(t)}
                    className={
                      "flex items-center gap-3 rounded-xl border p-3 text-left transition " +
                      (category === t ? "border-forest-500 bg-forest-50 ring-4 ring-forest-100" : "border-line hover:border-ink/30")
                    }
                  >
                    <CategoryIcon tag={t} />
                    <span>
                      <span className="block text-sm font-semibold">{meta.label}</span>
                      <span className="block text-xs text-muted">{meta.example}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-sm text-muted">Plans can only pay you from their {CATEGORIES[category].label} envelope.</p>
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-soft">
              {openEnrollment
                ? "Enrollment is open on this network: you'll be verified straight away."
                : "The registry operator reviews each application before plans can pay you."}
            </p>
            <Button
              size="lg"
              disabled={!ok}
              loading={pending === "apply"}
              onClick={async () => {
                const r = await run(
                  "apply",
                  async () =>
                    submit(
                      await writers(address!, sign).registry.apply({
                        merchant: address!,
                        name: name.trim(),
                        category: toCategory(category),
                        location: location.trim(),
                      }),
                    ),
                  { success: openEnrollment ? "You're verified on Earmark" : "Application sent", contract: "registry" },
                );
                if (r !== false) onDone();
              }}
            >
              Register
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Desk({ merchant }: { merchant: Registry.Merchant }) {
  const { account } = useAccountState();
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const receipts = useAsync(() => listMerchantReceipts(merchant.address), [merchant.address]);
  const { reload } = receipts;

  useEffect(() => {
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [reload]);

  const list = receipts.data ?? [];
  const total = list.reduce((s, r) => s + r.amount, 0n);
  const link = buildPayLink(window.location.origin, { to: merchant.address, amount, memo });
  const meta = categoryMeta(merchant.category);

  return (
    <>
      <PageHeader
        eyebrow="Merchant desk"
        title={
          <span className="flex items-center gap-3">
            {merchant.name}
            {merchant.status === 1 && <BadgeCheck className="h-7 w-7 text-forest-500" />}
          </span>
        }
        body={`${meta.label} · ${merchant.location} · registered ${formatDate(merchant.registered_at)}`}
        actions={
          merchant.status === 1 ? (
            <Badge tone="forest">Verified</Badge>
          ) : merchant.status === 0 ? (
            <Badge tone="amber">
              <Clock className="h-3 w-3" /> Awaiting approval
            </Badge>
          ) : (
            <Badge tone="danger">Suspended</Badge>
          )
        }
      />
      {account?.tusd == null && (
        <div className="mb-6">
          <SetupSteps />
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-forest-600" />
            <h2 className="font-semibold">Your payment code</h2>
          </div>
          <p className="mt-1 text-sm text-muted">Customers scan it with their phone camera to pay from their plan.</p>
          <div id="earmark-qr" className="mt-5 rounded-2xl border border-line bg-paper p-5 text-center">
            <QRCodeSVG
              value={link}
              size={220}
              level="M"
              marginSize={0}
              fgColor="#0B1215"
              imageSettings={{ src: "/favicon.svg", height: 40, width: 40, excavate: true }}
              className="mx-auto"
            />
            <p className="mt-4 font-semibold">{merchant.name}</p>
            <p className="text-xs text-muted">Pay with Earmark</p>
          </div>
          <div className="mt-5 space-y-4">
            <Field label="Amount to request" hint="Leave empty to let the customer type it.">
              <AmountInput value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Note">
              <input className="input" maxLength={64} placeholder="Term 2 fees" value={memo} onChange={(e) => setMemo(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={link} label="Copy payment link" className="border border-line-strong px-3 py-2 text-sm" />
              <Button size="sm" variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
                Print
              </Button>
              <a href={link} target="_blank" rel="noreferrer">
                <Button size="sm" variant="ghost" icon={<Download className="h-4 w-4" />}>
                  Open link
                </Button>
              </a>
            </div>
          </div>
        </Card>
        <div className="space-y-5">
          <Card className="grid grid-cols-2 gap-6 p-6 sm:grid-cols-3">
            <Stat label="Received from plans" value={<Money value={total} />} />
            <Stat label="Payments" value={list.length} />
            <Stat label="Wallet balance" value={account?.tusd != null ? <Money value={account.tusd} /> : "—"} />
          </Card>
          <Card className="p-4 sm:p-6">
            <div className="mb-2 flex items-center justify-between px-2 sm:px-0">
              <h2 className="font-semibold">Incoming payments</h2>
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint" /> Live
              </span>
            </div>
            {receipts.loading && !receipts.data ? (
              <Skeleton className="h-40" />
            ) : (
              <ReceiptList receipts={list} showPlan empty="Payments from Earmark plans will appear here within seconds." />
            )}
          </Card>
          <Card className="flex items-start gap-3 p-5 text-sm text-ink-soft">
            <Store className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" />
            Money arrives in this wallet as {meta.label.toLowerCase()} payments. On mainnet you'd cash out through a Stellar anchor
            or exchange to your local bank.
          </Card>
        </div>
      </div>
    </>
  );
}
