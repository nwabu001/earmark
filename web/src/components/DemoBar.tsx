import { clsx } from "clsx";
import { DEMO_NAMES, type DemoRole } from "../lib/demo";
import { useWallet } from "../lib/wallet";

const ROLES: { role: DemoRole; label: string }[] = [
  { role: "sponsor", label: `${DEMO_NAMES.sponsor}, sending` },
  { role: "family", label: `${DEMO_NAMES.family}, receiving` },
];

/** Shown while the demo wallets are in use, to switch between the two sides. */
export function DemoBar() {
  const { demo, switchDemo, disconnect } = useWallet();
  if (!demo) return null;
  return (
    <div className="border-b border-amber-100 bg-amber-50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm sm:px-6">
        <span className="text-amber-700">
          <b>Demo</b> on Stellar testnet. You are:
        </span>
        <div className="flex rounded-xl border border-line bg-paper p-0.5" role="group" aria-label="Demo wallet">
          {ROLES.map(({ role, label }) => (
            <button
              key={role}
              aria-pressed={demo.role === role}
              onClick={() => switchDemo(role)}
              className={clsx(
                "rounded-lg px-3 py-1 font-medium transition",
                demo.role === role ? "bg-forest-600 text-white" : "text-ink-soft hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <button onClick={disconnect} className="ml-auto font-medium text-ink-soft hover:text-ink hover:underline">
          Leave demo
        </button>
      </div>
    </div>
  );
}
