import { ChevronDown, Copy, ExternalLink, LogOut, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { explorer } from "../config";
import { useAccountState } from "../lib/account";
import { shortAddress } from "../lib/format";
import { useWallet } from "../lib/wallet";
import { Money } from "./money";
import { Button } from "./ui";

export function WalletButton() {
  const { address, connect, connecting, disconnect } = useWallet();
  const { account } = useAccountState();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!address) {
    return (
      <Button size="sm" onClick={connect} loading={connecting} icon={<Wallet className="h-4 w-4" />}>
        Connect wallet
      </Button>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-2 rounded-xl border border-line-strong bg-paper pr-2.5 pl-1.5 text-sm transition hover:border-ink/30"
      >
        <span className="grid h-6 w-6 place-items-center rounded-lg bg-forest-50 text-forest-600">
          <Wallet className="h-3.5 w-3.5" />
        </span>
        {account?.tusd != null && <Money value={account.tusd} className="hidden font-semibold sm:inline" />}
        <span className="font-mono text-xs text-ink-soft">{shortAddress(address)}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 animate-fade-up rounded-2xl border border-line bg-paper p-2 shadow-lift">
          <div className="px-3 py-2">
            <p className="text-xs text-muted">Connected wallet</p>
            <p className="mt-0.5 font-mono text-xs break-all text-ink">{address}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          <MenuItem
            icon={<Copy className="h-4 w-4" />}
            onClick={() => {
              navigator.clipboard.writeText(address);
              setOpen(false);
            }}
          >
            Copy address
          </MenuItem>
          <a href={explorer.account(address)} target="_blank" rel="noreferrer">
            <MenuItem icon={<ExternalLink className="h-4 w-4" />}>View on Stellar Expert</MenuItem>
          </a>
          <MenuItem
            icon={<LogOut className="h-4 w-4" />}
            onClick={() => {
              setOpen(false);
              disconnect();
            }}
          >
            Disconnect
          </MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink-soft hover:bg-sand hover:text-ink">
      {icon}
      {children}
    </button>
  );
}
