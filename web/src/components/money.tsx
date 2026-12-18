import { clsx } from "clsx";
import { forwardRef, type InputHTMLAttributes } from "react";
import { config } from "../config";
import { categoryMeta, type CategoryTag } from "../lib/categories";
import { formatAmount } from "../lib/format";

/** An amount of test dollars, shown as $1,250.00. */
export function Money({ value, className, code }: { value: bigint | number; className?: string; code?: boolean }) {
  return (
    <span className={clsx("num", className)}>
      ${formatAmount(value)}
      {code && <span className="ml-1 text-[0.7em] font-medium text-muted">{config.tokenCode}</span>}
    </span>
  );
}

export const AmountInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function AmountInput(
  { className, ...rest },
  ref,
) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink-soft">$</span>
      <input
        ref={ref}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        className={clsx("input num pr-16 pl-7", className)}
        {...rest}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-muted">
        {config.tokenCode}
      </span>
    </div>
  );
});

export function CategoryIcon({ tag, size = "md" }: { tag: CategoryTag | { tag: string }; size?: "sm" | "md" | "lg" }) {
  const meta = categoryMeta(tag);
  const Icon = meta.icon;
  const box = size === "sm" ? "h-7 w-7 rounded-lg" : size === "lg" ? "h-12 w-12 rounded-2xl" : "h-9 w-9 rounded-xl";
  const icon = size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-6 w-6" : "h-4.5 w-4.5";
  return (
    <span className={clsx("grid shrink-0 place-items-center", box)} style={{ background: meta.tint, color: meta.color }}>
      <Icon className={icon} strokeWidth={2.2} />
    </span>
  );
}

export function CategoryPill({ tag }: { tag: CategoryTag | { tag: string } }) {
  const meta = categoryMeta(tag);
  const Icon = meta.icon;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ background: meta.tint, color: meta.color }}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.4} />
      {meta.label}
    </span>
  );
}

/** Donut showing how much of an envelope is left this period. */
export function EnvelopeRing({
  tag,
  spent,
  limit,
  size = 84,
}: {
  tag: CategoryTag | { tag: string };
  spent: bigint;
  limit: bigint;
  size?: number;
}) {
  const meta = categoryMeta(tag);
  const Icon = meta.icon;
  const stroke = size * 0.1;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const usedFrac = limit > 0n ? Math.min(1, Number((spent * 10_000n) / limit) / 10_000) : 0;
  const leftFrac = 1 - usedFrac;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={meta.tint} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={meta.color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - leftFrac)}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(.2,.7,.2,1)" }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center" style={{ color: meta.color }}>
        <Icon style={{ width: size * 0.3, height: size * 0.3 }} strokeWidth={2.2} />
      </span>
    </div>
  );
}

export function ProgressBar({ value, max, color }: { value: bigint; max: bigint; color: string }) {
  const pct = max > 0n ? Math.min(100, Number((value * 10_000n) / max) / 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/70">
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
