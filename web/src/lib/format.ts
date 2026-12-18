/** Classic Stellar assets, and their contract wrappers, use 7 decimals. */
export const DECIMALS = 7;
const SCALE = 10n ** BigInt(DECIMALS);

/**
 * Parses a decimal amount typed by a person ("1,250.5") into the token's
 * smallest unit. Throws on anything that isn't a positive-or-zero number
 * with at most 7 decimals.
 */
export function parseAmount(input: string): bigint {
  const clean = input.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(clean) && !/^\.\d+$/.test(clean)) {
    throw new Error("Enter an amount like 25 or 25.50");
  }
  const [whole = "0", frac = ""] = clean.split(".");
  if (frac.length > DECIMALS) throw new Error(`Use at most ${DECIMALS} decimal places`);
  return BigInt(whole || "0") * SCALE + BigInt(frac.padEnd(DECIMALS, "0") || "0");
}

/** Like parseAmount but returns null instead of throwing. */
export function tryParseAmount(input: string): bigint | null {
  try {
    return parseAmount(input);
  } catch {
    return null;
  }
}

/** Formats an amount in the smallest unit: 2 decimals, more only when needed. */
export function formatAmount(value: bigint | number | string, opts: { min?: number; max?: number } = {}): string {
  const min = opts.min ?? 2;
  const max = opts.max ?? DECIMALS;
  let v = BigInt(value);
  const negative = v < 0n;
  if (negative) v = -v;
  const whole = v / SCALE;
  let frac = (v % SCALE).toString().padStart(DECIMALS, "0").slice(0, max);
  frac = frac.replace(/0+$/, "");
  if (frac.length < min) frac = frac.padEnd(min, "0");
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${wholeStr}${frac ? `.${frac}` : ""}`;
}

/** Plain decimal string with no separators, for input fields. */
export function toInputAmount(value: bigint): string {
  return formatAmount(value, { min: 0 }).replace(/,/g, "");
}

export function shortAddress(address: string, size = 4): string {
  if (!address || address.length <= size * 2 + 1) return address;
  return `${address.slice(0, size)}…${address.slice(-size)}`;
}

function toDate(seconds: bigint | number): Date {
  return new Date(Number(seconds) * 1000);
}

export function formatDate(seconds: bigint | number): string {
  return toDate(seconds).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(seconds: bigint | number): string {
  return toDate(seconds).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function relativeTime(seconds: bigint | number, now = Date.now()): string {
  const diff = Number(seconds) * 1000 - now;
  const abs = Math.abs(diff);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 365 * 86400e3],
    ["month", 30 * 86400e3],
    ["week", 7 * 86400e3],
    ["day", 86400e3],
    ["hour", 3600e3],
    ["minute", 60e3],
  ];
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return "just now";
}

export const PERIODS = [
  { label: "Weekly", secs: 7 * 86400 },
  { label: "Every two weeks", secs: 14 * 86400 },
  { label: "Monthly", secs: 30 * 86400 },
] as const;

export function periodLabel(secs: bigint | number): string {
  const s = Number(secs);
  const found = PERIODS.find((p) => p.secs === s);
  if (found) return found.label;
  const days = Math.round(s / 86400);
  return days >= 1 ? `Every ${days} days` : `Every ${Math.round(s / 3600)} hours`;
}

/** "per month", "per week" — for limits. */
export function perPeriod(secs: bigint | number): string {
  const s = Number(secs);
  if (s === 7 * 86400) return "per week";
  if (s === 14 * 86400) return "per 2 weeks";
  if (s === 30 * 86400) return "per month";
  return `per ${Math.round(s / 86400)} days`;
}
