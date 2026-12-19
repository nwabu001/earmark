import { clsx } from "clsx";
import { Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { config, isTestnet } from "../config";
import { DemoBar } from "./DemoBar";
import { Logo } from "./Logo";
import { WalletButton } from "./WalletButton";

const NAV = [
  { to: "/app", label: "Overview", end: true },
  { to: "/app/send", label: "Send" },
  { to: "/app/family", label: "Spend" },
  { to: "/app/merchant", label: "Get paid" },
  { to: "/directory", label: "Merchants" },
];

export function AppShell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-sand/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link to="/" aria-label="Earmark home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  clsx(
                    "rounded-xl px-3 py-1.5 text-sm font-medium transition",
                    isActive ? "bg-paper text-ink shadow-card" : "text-ink-soft hover:text-ink",
                  )
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {isTestnet && (
              <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber/30 ring-inset sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-amber" /> Testnet
              </span>
            )}
            <WalletButton />
            <button className="rounded-lg p-2 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-line bg-paper px-4 py-2 md:hidden">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  clsx("block rounded-xl px-3 py-2.5 text-[15px] font-medium", isActive ? "bg-sand text-ink" : "text-ink-soft")
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <DemoBar />
      <main key={location.pathname} className="mx-auto w-full max-w-6xl flex-1 animate-fade-up px-4 py-8 sm:px-6 sm:py-12">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export function Footer({ children }: { children?: ReactNode }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <Logo className="scale-90 opacity-80" />
          <span>Money that arrives with a purpose.</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {children}
          <Link to="/directory" className="hover:text-ink">
            Merchants
          </Link>
          <Link to="/app/operator" className="hover:text-ink">
            Operator
          </Link>
          <a href={`${config.explorerUrl}/contract/${config.vaultId}`} target="_blank" rel="noreferrer" className="hover:text-ink">
            Vault contract
          </a>
          {isTestnet && <span>Stellar testnet. Test money only.</span>}
        </div>
      </div>
    </footer>
  );
}
