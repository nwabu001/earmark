import { CheckCircle2, Circle, Coins, Droplets, ShieldCheck, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { config, isConfigured, isTestnet } from "../config";
import { useAccountState } from "../lib/account";
import { addTrustline, fundWithFriendbot, submit, writers } from "../lib/chain";
import { useTx } from "../lib/useTx";
import { useWallet } from "../lib/wallet";
import { DemoButton } from "./DemoButton";
import { Money } from "./money";
import { Button, Card } from "./ui";

/** Shown instead of a page's content until a wallet is connected. */
export function RequireWallet({ children, title, body }: { children: ReactNode; title?: string; body?: string }) {
  const { address, connect, connecting } = useWallet();
  if (!isConfigured) return <NotConfigured />;
  if (address) return <>{children}</>;
  return (
    <Card className="mx-auto max-w-xl p-8 text-center sm:p-10">
      <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-forest-50 text-forest-600">
        <Wallet className="h-6 w-6" />
      </div>
      <h2 className="font-display text-2xl font-semibold">{title ?? "Connect a Stellar wallet"}</h2>
      <p className="mx-auto mt-2 max-w-sm text-ink-soft">
        {body ?? "Earmark works with Freighter, xBull, Albedo, LOBSTR, Hana and other Stellar wallets. Nothing moves without your signature."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button size="lg" onClick={connect} loading={connecting}>
          Connect wallet
        </Button>
        <DemoButton />
      </div>
    </Card>
  );
}

export function NotConfigured() {
  return (
    <Card className="mx-auto max-w-xl p-8">
      <h2 className="font-display text-2xl font-semibold">Contracts not configured</h2>
      <p className="mt-2 text-ink-soft">
        This build doesn't know which contracts to use yet. Run <code className="rounded bg-sand px-1.5 py-0.5 text-sm">./scripts/deploy-testnet.sh</code>{" "}
        from the repository root, or copy <code className="rounded bg-sand px-1.5 py-0.5 text-sm">web/.env.example</code> to{" "}
        <code className="rounded bg-sand px-1.5 py-0.5 text-sm">web/.env.local</code> and fill in the contract IDs.
      </p>
    </Card>
  );
}

/**
 * The three steps a new testnet wallet needs before it can use Earmark:
 * exist on the network, accept test dollars, and (for sponsors) get some.
 */
export function SetupSteps({ needDollars = false, compact = false }: { needDollars?: boolean; compact?: boolean }) {
  const { address, sign } = useWallet();
  const { account, refresh } = useAccountState();
  const { run, pending } = useTx();
  if (!address || account === undefined) return null;

  const exists = account?.exists ?? false;
  const trusted = account?.tusd != null;
  const funded = (account?.tusd ?? 0n) > 0n;
  const allDone = exists && trusted && (!needDollars || funded);
  if (allDone && compact) return null;

  const steps = [
    {
      done: exists,
      icon: <Droplets className="h-4 w-4" />,
      title: "Activate your wallet on testnet",
      body: "Friendbot sends free test XLM to pay network fees.",
      action: isTestnet ? (
        <Button
          size="sm"
          loading={pending === "fund"}
          onClick={async () => {
            await run("fund", () => fundWithFriendbot(address), { success: "Wallet activated with test XLM" });
            refresh();
          }}
        >
          Activate
        </Button>
      ) : null,
    },
    {
      done: trusted,
      icon: <ShieldCheck className="h-4 w-4" />,
      title: `Accept ${config.tokenCode} test dollars`,
      body: "Stellar wallets choose which assets they hold. One signature.",
      action: (
        <Button
          size="sm"
          disabled={!exists}
          loading={pending === "trust"}
          onClick={async () => {
            await run("trust", async () => ({ hash: await addTrustline(address, sign) }), {
              success: `Your wallet now accepts ${config.tokenCode}`,
            });
            refresh();
          }}
        >
          Accept
        </Button>
      ),
    },
    ...(needDollars
      ? [
          {
            done: funded,
            icon: <Coins className="h-4 w-4" />,
            title: "Get free test dollars",
            body: "Claim from the Earmark faucet to try sending a plan.",
            action: (
              <Button
                size="sm"
                disabled={!trusted || !config.faucetId}
                loading={pending === "faucet"}
                onClick={async () => {
                  await run("faucet", async () => submit(await writers(address, sign).faucet.claim({ to: address })), {
                    success: "Test dollars added to your wallet",
                    contract: "faucet",
                  });
                  refresh();
                }}
              >
                Claim
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Get your wallet ready</h3>
          <p className="text-sm text-muted">A one-time setup on Stellar testnet.</p>
        </div>
        {account?.tusd != null && (
          <div className="text-right">
            <p className="text-xs text-muted">Balance</p>
            <Money value={account.tusd} className="font-semibold" code />
          </div>
        )}
      </div>
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl border border-line bg-sand/40 p-3">
            {s.done ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-forest-500" />
            ) : (
              <Circle className="h-5 w-5 shrink-0 text-line-strong" />
            )}
            <div className="min-w-0 flex-1">
              <p className={s.done ? "text-sm font-medium text-muted line-through" : "text-sm font-medium"}>{s.title}</p>
              {!s.done && <p className="text-xs text-muted">{s.body}</p>}
            </div>
            {!s.done && s.action}
          </li>
        ))}
      </ol>
    </Card>
  );
}
