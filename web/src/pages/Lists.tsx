import { HandCoins, Plus, ScanLine, Store } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PlanCard } from "../components/PlanCard";
import { RequireWallet, SetupSteps } from "../components/Setup";
import { Button, Card, EmptyState, PageHeader, Skeleton } from "../components/ui";
import { loadPlans, read, readers } from "../lib/chain";
import { useAsync } from "../lib/hooks";
import { parsePayLink } from "../lib/paylink";
import { useWallet } from "../lib/wallet";

/** Plans the connected wallet funds. */
export function SendList() {
  return (
    <RequireWallet title="Connect the wallet you send from">
      <SendInner />
    </RequireWallet>
  );
}

function SendInner() {
  const { address } = useWallet();
  const plans = useAsync(
    async () => (address ? loadPlans(await read(readers.vault.plans_by_sponsor({ sponsor: address }))) : []),
    [address],
  );
  return (
    <>
      <PageHeader
        eyebrow="Send"
        title="Plans you fund"
        body="Each plan holds money for one person, split into envelopes they can only spend on what you agreed."
        actions={
          <Link to="/app/plans/new">
            <Button icon={<Plus className="h-4 w-4" />}>New plan</Button>
          </Link>
        }
      />
      <div className="mb-6">
        <SetupSteps needDollars compact />
      </div>
      {plans.loading ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
      ) : (plans.data ?? []).length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-6 w-6" />}
          title="No plans yet"
          body="Create your first plan for a family member, a student you sponsor or an aid programme."
          action={
            <Link to="/app/plans/new">
              <Button>Create a plan</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {plans.data!.map((p) => (
            <PlanCard key={p.plan.id.toString()} overview={p} viewer={address} />
          ))}
        </div>
      )}
    </>
  );
}

/** Plans in the connected wallet's name. */
export function FamilyList() {
  return (
    <RequireWallet title="Connect the wallet your plan was sent to">
      <FamilyInner />
    </RequireWallet>
  );
}

function FamilyInner() {
  const { address } = useWallet();
  const navigate = useNavigate();
  const [link, setLink] = useState("");
  const plans = useAsync(
    async () => (address ? loadPlans(await read(readers.vault.plans_by_beneficiary({ beneficiary: address }))) : []),
    [address],
  );
  const parsed = (() => {
    try {
      return parsePayLink(new URL(link.trim()).search);
    } catch {
      return null;
    }
  })();

  return (
    <>
      <PageHeader
        eyebrow="Spend"
        title="Your plans"
        body="Money set aside for you. Pay verified schools, clinics and shops straight from your envelopes."
      />
      <Card className="mb-8 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest-50 text-forest-600">
            <ScanLine className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold">Got a payment link?</p>
            <p className="text-sm text-muted">Scan the merchant's code with your camera, or paste their link here.</p>
          </div>
        </div>
        <div className="flex flex-1 gap-2">
          <input className="input" placeholder="https://…/pay?to=G…" value={link} onChange={(e) => setLink(e.target.value)} />
          <Button
            disabled={!parsed}
            onClick={() => {
              const u = new URL(link.trim());
              navigate(`/pay${u.search}`);
            }}
          >
            Open
          </Button>
        </div>
      </Card>
      {plans.loading ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
      ) : (plans.data ?? []).length === 0 ? (
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title="No plans in your name yet"
          body={
            <>
              Share your wallet address with the person supporting you. When they create a plan for it, it shows up here.
              <span className="mt-3 block font-mono text-xs break-all text-ink">{address}</span>
            </>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {plans.data!.map((p) => (
            <PlanCard key={p.plan.id.toString()} overview={p} viewer={address} />
          ))}
        </div>
      )}
    </>
  );
}
