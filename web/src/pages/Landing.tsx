import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Eye,
  HandCoins,
  HeartHandshake,
  Lock,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Footer } from "../components/AppShell";
import { DemoButton } from "../components/DemoButton";
import { Logo } from "../components/Logo";
import { CategoryIcon, EnvelopeRing } from "../components/money";
import { Button } from "../components/ui";
import { isConfigured } from "../config";
import { read, readers } from "../lib/chain";
import { useAsync } from "../lib/hooks";

export function Landing() {
  const stats = useAsync(async () => {
    if (!isConfigured) return null;
    const [cfg, merchants] = await Promise.all([read(readers.vault.config()), read(readers.registry.merchant_count())]);
    return { plans: Number(cfg.plan_count), merchants };
  }, []);

  return (
    <div className="min-h-screen">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-18 max-w-6xl items-center gap-8 px-4 sm:px-6">
          <Link to="/">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-ink-soft md:flex">
            <a href="#how" className="hover:text-ink">
              How it works
            </a>
            <a href="#who" className="hover:text-ink">
              Who it's for
            </a>
            <a href="#trust" className="hover:text-ink">
              Safety
            </a>
            <Link to="/directory" className="hover:text-ink">
              Merchants
            </Link>
          </nav>
          <div className="ml-auto">
            <Link to="/app">
              <Button size="sm" variant="dark">
                Open app
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="grain relative overflow-hidden pt-32 pb-20 sm:pt-40 sm:pb-28">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="animate-fade-up">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-forest-200 bg-paper/70 px-3 py-1 text-xs font-semibold text-forest-700">
              <Sparkles className="h-3.5 w-3.5" /> Purpose-bound payments on Stellar
            </p>
            <h1 className="font-display text-5xl leading-[1.02] font-semibold tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Money that arrives with a&nbsp;<span className="text-forest-600 italic">purpose</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
              Send money home in envelopes, for school fees, medicine, food and rent, that can only be spent at verified
              merchants. Your family pays with a scan. You see every receipt.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/app/plans/new">
                <Button size="lg" icon={<HandCoins className="h-5 w-5" />}>
                  Send a plan
                </Button>
              </Link>
              <Link to="/app/merchant">
                <Button size="lg" variant="secondary" icon={<Store className="h-5 w-5" />}>
                  I run a business
                </Button>
              </Link>
              <DemoButton to="/app" />
            </div>
            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-forest-500" /> Non-custodial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-forest-500" /> Verified merchants only
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ReceiptText className="h-4 w-4 text-forest-500" /> Public, permanent receipts
              </span>
            </div>
          </div>
          <HeroCard />
        </div>
      </section>

      {/* Live numbers */}
      <section className="border-y border-line bg-paper">
        <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-line px-4 sm:grid-cols-4 sm:px-6">
          {[
            { k: stats.data ? stats.data.plans.toLocaleString() : "—", v: "Plans on-chain" },
            { k: stats.data ? stats.data.merchants.toLocaleString() : "—", v: "Merchants registered" },
            { k: "~5s", v: "To settle a payment" },
            { k: "< $0.01", v: "Network fee per payment" },
          ].map((s) => (
            <div key={s.v} className="px-4 py-7 text-center sm:px-6">
              <p className="num font-display text-3xl font-semibold tracking-tight">{s.k}</p>
              <p className="mt-1 text-sm text-muted">{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Problem */}
      <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <div className="max-w-3xl">
          <p className="eyebrow mb-3">The problem</p>
          <h2 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            Sending money is solved. Knowing it did its job isn't.
          </h2>
          <p className="mt-5 text-lg text-ink-soft">
            Families abroad send money home for school fees and medicine. Aid groups hand out cash for food and shelter. Both
            have the same blind spot: once the money lands, nobody can tell whether it reached the school, the clinic or the
            market stall it was meant for.
          </p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: <Eye className="h-5 w-5" />,
              t: "Senders fly blind",
              b: "Fees go unpaid while the money was spent on something else, and the sender only finds out when the school calls.",
            },
            {
              icon: <Users className="h-5 w-5" />,
              t: "Families carry pressure",
              b: "Relatives get asked to share money that was meant for a child's tuition. A clear rule makes it easier to say no.",
            },
            {
              icon: <Building2 className="h-5 w-5" />,
              t: "Aid runs on paper vouchers",
              b: "Restricted cash and voucher programmes still reconcile spreadsheets by hand, weeks after the fact.",
            },
          ].map((c) => (
            <div key={c.t} className="card p-6">
              <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-700">{c.icon}</div>
              <h3 className="text-lg font-semibold">{c.t}</h3>
              <p className="mt-2 text-ink-soft">{c.b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="bg-ink py-24 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="mb-3 text-xs font-semibold tracking-[0.14em] text-mint uppercase">How it works</p>
          <h2 className="max-w-2xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            Three steps. Rules enforced by a smart contract, not by trust.
          </h2>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {[
              {
                n: "01",
                icon: <HandCoins className="h-5 w-5" />,
                t: "Fill the envelopes",
                b: "Choose who the money is for, how much can go to each purpose every month, and how long you commit it. Fund it once or top up any time.",
              },
              {
                n: "02",
                icon: <QrCode className="h-5 w-5" />,
                t: "Family pays by scan",
                b: "At the school or pharmacy, your family scans the merchant's code. The contract checks the merchant is verified and the envelope has room.",
              },
              {
                n: "03",
                icon: <ReceiptText className="h-5 w-5" />,
                t: "Everyone sees the receipt",
                b: "Each payment leaves a permanent receipt with the merchant, the purpose and the amount, viewable by sponsor, family and auditors.",
              },
            ].map((s) => (
              <div key={s.n} className="rounded-2xl border border-white/10 bg-white/[0.04] p-7">
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint/15 text-mint">{s.icon}</span>
                  <span className="font-display text-3xl text-white/25">{s.n}</span>
                </div>
                <h3 className="mt-6 text-xl font-semibold">{s.t}</h3>
                <p className="mt-2 text-white/70">{s.b}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.04] p-6 text-white/80">
            <p>
              <span className="font-semibold text-white">Pocket money stays free.</span> Add a Cash envelope and your family
              can withdraw a set amount each month to spend however they like. Earmark helps with the big things without
              taking away their dignity.
            </p>
          </div>
        </div>
      </section>

      {/* Who */}
      <section id="who" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <p className="eyebrow mb-3">Who it's for</p>
        <h2 className="max-w-2xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">One contract, three kinds of sender.</h2>
        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {[
            {
              icon: <HeartHandshake className="h-5 w-5" />,
              t: "Families abroad",
              b: "A nurse in London pays her brother's university fees and her mother's prescriptions in Lagos, and sees each payment land.",
              tags: ["Education", "Health", "Cash"] as const,
            },
            {
              icon: <Building2 className="h-5 w-5" />,
              t: "Aid organisations",
              b: "An NGO runs restricted cash assistance for food and shelter, with a live, public audit trail instead of paper vouchers.",
              tags: ["Groceries", "Housing", "Utilities"] as const,
            },
            {
              icon: <Store className="h-5 w-5" />,
              t: "Schools, clinics and shops",
              b: "Merchants register in a minute, show a QR code, and get paid in a stablecoin on Stellar with no card fees.",
              tags: ["Education", "Health", "Groceries"] as const,
            },
          ].map((c) => (
            <div key={c.t} className="card flex flex-col p-7">
              <div className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-forest-50 text-forest-600">{c.icon}</div>
              <h3 className="text-xl font-semibold">{c.t}</h3>
              <p className="mt-2 flex-1 text-ink-soft">{c.b}</p>
              <div className="mt-6 flex gap-2">
                {c.tags.map((t) => (
                  <CategoryIcon key={t} tag={t} size="sm" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section id="trust" className="border-y border-line bg-paper py-24">
        <div className="mx-auto grid max-w-6xl gap-14 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="eyebrow mb-3">Safety by design</p>
            <h2 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Fair to the sender. Fair to the family.</h2>
            <p className="mt-5 text-lg text-ink-soft">
              Earmark never holds anyone's keys. The money sits in an open-source Soroban contract whose rules both sides can
              read before they sign.
            </p>
          </div>
          <ul className="space-y-4">
            {[
              ["Commitment lock", "The sponsor picks a date before which they can't pull the money back, so a family can plan a school year around it."],
              ["Verified merchants only", "Payments go only to merchants approved in the on-chain registry, and the category comes from the registry, never from the payer."],
              ["Spending limits per period", "Each envelope resets weekly or monthly, so a whole year's fees can't vanish in one day."],
              ["Always a way home", "If the contract is ever paused, sponsors can still take back unspent money once their commitment ends."],
            ].map(([t, b]) => (
              <li key={t} className="flex gap-4 rounded-2xl border border-line p-5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-forest-500" />
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="mt-1 text-ink-soft">{b}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <h2 className="text-center font-display text-4xl font-semibold tracking-tight">Questions</h2>
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-paper">
          {[
            ["Which money does Earmark use?", "On testnet it uses TUSD, a test dollar you can claim free inside the app. On mainnet the same contract works with any Stellar asset, such as USDC, which merchants can cash out through Stellar anchors."],
            ["What does the family need?", "Any Stellar wallet, such as Freighter, LOBSTR or xBull. They don't need to hold any money of their own; the plan pays the merchant directly."],
            ["Can a merchant cheat the category?", "No. The contract reads the merchant's category from the registry at the moment of payment. A pharmacy can't take money from a school-fees envelope."],
            ["Who approves merchants?", "The registry operator, for example the NGO running a programme. On this testnet demo, enrollment is open so judges can try the full flow."],
            ["Can I see a payment as proof?", "Yes. Every payment has a public receipt page and a transaction on Stellar Expert that anyone can check."],
          ].map(([q, a]) => (
            <details key={q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between gap-4 font-semibold">
                {q}
                <span className="text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-24 sm:px-6">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-forest-600 to-forest-900 px-8 py-16 text-center text-white sm:px-16">
          <h2 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Put your next transfer to work.</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-white/75">
            Create a plan in under a minute on Stellar testnet. Free test dollars included.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/app/plans/new">
              <Button size="lg" className="bg-white text-forest-700 hover:bg-white/90" icon={<ArrowRight className="h-5 w-5" />}>
                Create a plan
              </Button>
            </Link>
            <Link to="/directory">
              <Button size="lg" variant="ghost" className="text-white hover:bg-white/10 hover:text-white">
                Browse merchants
              </Button>
            </Link>
          </div>
        </div>
      </section>
      <Footer />
    </div>
  );
}

/** An illustration of a plan, drawn with the app's own components. */
function HeroCard() {
  return (
    <div className="relative mx-auto w-full max-w-md animate-fade-up [animation-delay:120ms]">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-forest-200/60 via-transparent to-amber/20 blur-2xl" />
      <div className="card rounded-3xl p-6 shadow-lift">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-muted">Plan for Ada · Monthly</p>
            <p className="mt-1 font-display text-2xl font-semibold">School &amp; health</p>
          </div>
          <span className="rounded-full bg-forest-50 px-2.5 py-1 text-xs font-semibold text-forest-700">Active</span>
        </div>
        <p className="mt-5 text-xs text-muted">Left this month</p>
        <p className="num font-display text-4xl font-semibold tracking-tight">$412.00</p>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {(
            [
              ["Education", 120n, 300n, "$180 left"],
              ["Health", 35n, 100n, "$65 left"],
              ["Cash", 33n, 200n, "$167 left"],
            ] as const
          ).map(([tag, spent, limit, left]) => (
            <div key={tag} className="flex flex-col items-center rounded-2xl bg-sand/70 p-3">
              <EnvelopeRing tag={tag} spent={spent} limit={limit} size={64} />
              <p className="mt-2 text-xs font-semibold">{tag === "Cash" ? "Pocket" : tag}</p>
              <p className="num text-[11px] text-muted">{left}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-2">
          {[
            ["Education", "Greenfield Academy", "Term 2 fees", "$120.00"],
            ["Health", "CarePoint Pharmacy", "Inhaler", "$35.00"],
          ].map(([tag, who, memo, amt]) => (
            <div key={who} className="flex items-center gap-3 rounded-xl border border-line p-3">
              <CategoryIcon tag={tag as "Education"} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-sm font-semibold">
                  {who} <BadgeCheck className="h-3.5 w-3.5 text-forest-500" />
                </p>
                <p className="text-xs text-muted">{memo}</p>
              </div>
              <p className="num text-sm font-semibold">{amt}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
