import { PauseCircle, PlayCircle, ShieldAlert } from "lucide-react";
import { RequireWallet } from "../components/Setup";
import { CategoryIcon } from "../components/money";
import { AddressChip, Badge, Button, Card, EmptyState, PageHeader, Skeleton } from "../components/ui";
import { forgetMerchant, listAllMerchants, read, readers, submit, writers } from "../lib/chain";
import { categoryMeta } from "../lib/categories";
import { useAsync } from "../lib/hooks";
import { useTx } from "../lib/useTx";
import { useWallet } from "../lib/wallet";

/** Registry approvals and the vault's emergency pause, for the operator wallet only. */
export function Operator() {
  return (
    <RequireWallet title="Connect the operator wallet">
      <OperatorInner />
    </RequireWallet>
  );
}

function OperatorInner() {
  const { address, sign } = useWallet();
  const { run, pending } = useTx();
  const data = useAsync(async () => {
    const [registryAdmin, cfg, open, merchants] = await Promise.all([
      read(readers.registry.admin()),
      read(readers.vault.config()),
      read(readers.registry.open_enrollment()),
      listAllMerchants(),
    ]);
    return { registryAdmin, cfg, open, merchants };
  }, []);

  if (data.loading) return <Skeleton className="h-96" />;
  if (!data.data) return null;
  const { registryAdmin, cfg, open, merchants } = data.data;
  const isRegistryAdmin = address === registryAdmin;
  const isVaultAdmin = address === cfg.admin;
  if (!isRegistryAdmin && !isVaultAdmin) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="Operators only"
        body="This page is for the wallet that runs the merchant registry and the vault. Connect that wallet to approve merchants."
      />
    );
  }

  const w = writers(address!, sign);
  const act = async (key: string, fn: () => Promise<unknown>, success: string, contract: "vault" | "registry") => {
    const r = await run(key, fn as () => Promise<{ hash?: string }>, { success, contract });
    if (r !== false) data.reload();
  };

  return (
    <>
      <PageHeader eyebrow="Operator" title="Registry and safety controls" body="Approve merchants and, in an emergency, pause new activity." />
      <div className="grid gap-5 lg:grid-cols-2">
        {isVaultAdmin && (
          <Card className="p-6">
            <h2 className="font-semibold">Vault</h2>
            <p className="mt-1 text-sm text-ink-soft">
              {cfg.paused
                ? "Paused: no new plans, top-ups or payments. Sponsors can still take back money after their commitment."
                : `Running. ${cfg.plan_count} plans created so far.`}
            </p>
            <Button
              className="mt-4"
              variant={cfg.paused ? "primary" : "danger"}
              icon={cfg.paused ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
              loading={pending === "pause"}
              onClick={() => act("pause", async () => submit(await w.vault.set_paused({ paused: !cfg.paused })), cfg.paused ? "Vault resumed" : "Vault paused", "vault")}
            >
              {cfg.paused ? "Resume vault" : "Pause vault"}
            </Button>
          </Card>
        )}
        {isRegistryAdmin && (
          <Card className="p-6">
            <h2 className="font-semibold">Enrollment</h2>
            <p className="mt-1 text-sm text-ink-soft">
              {open ? "Open: new merchants are verified as soon as they register." : "Reviewed: you approve each merchant below."}
            </p>
            <Button
              className="mt-4"
              variant="secondary"
              loading={pending === "open"}
              onClick={() => act("open", async () => submit(await w.registry.set_open_enrollment({ open: !open })), "Enrollment updated", "registry")}
            >
              {open ? "Switch to reviewed enrollment" : "Open enrollment"}
            </Button>
          </Card>
        )}
      </div>
      {isRegistryAdmin && (
        <Card className="mt-5 p-4 sm:p-6">
          <h2 className="mb-3 px-2 font-semibold sm:px-0">Merchants ({merchants.length})</h2>
          <div className="divide-y divide-line">
            {merchants.map((m) => (
              <div key={m.address} className="flex flex-col gap-3 px-2 py-3 sm:flex-row sm:items-center sm:px-0">
                <div className="flex flex-1 items-center gap-3">
                  <CategoryIcon tag={m.category} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{m.name}</p>
                    <p className="truncate text-xs text-muted">
                      {categoryMeta(m.category).label} · {m.location}
                    </p>
                  </div>
                </div>
                <AddressChip address={m.address} />
                {m.status === 1 ? <Badge tone="forest">Verified</Badge> : m.status === 0 ? <Badge tone="amber">Pending</Badge> : <Badge tone="danger">Suspended</Badge>}
                <div className="flex gap-2">
                  {m.status !== 1 && (
                    <Button
                      size="sm"
                      loading={pending === `a-${m.address}`}
                      onClick={() => {
                        forgetMerchant(m.address);
                        act(`a-${m.address}`, async () => submit(await w.registry.approve({ merchant: m.address })), `${m.name} approved`, "registry");
                      }}
                    >
                      Approve
                    </Button>
                  )}
                  {m.status !== 2 && (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={pending === `s-${m.address}`}
                      onClick={() => {
                        forgetMerchant(m.address);
                        act(`s-${m.address}`, async () => submit(await w.registry.suspend({ merchant: m.address })), `${m.name} suspended`, "registry");
                      }}
                    >
                      Suspend
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
