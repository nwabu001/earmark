import { clsx } from "clsx";

/** The Earmark mark: a page with its corner folded down and a tick on it. */
export function LogoMark({ className, title = "Earmark" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={title}>
      <defs>
        <linearGradient id="em-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#12806A" />
          <stop offset="1" stopColor="#0B4A3E" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#em-g)" />
      <path d="M21 13h17.5L48 22.5V49a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3Z" fill="#fff" />
      <path d="M38.5 13v6.5a3 3 0 0 0 3 3H48Z" fill="#E9A23B" />
      <path
        d="m24.5 35 5.5 5.5L41 29"
        fill="none"
        stroke="#0E5E4E"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="h-8 w-8 shrink-0" />
      <span
        className={clsx(
          "font-display text-[1.45rem] font-semibold tracking-tight leading-none",
          inverted ? "text-white" : "text-ink",
        )}
      >
        earmark
      </span>
    </span>
  );
}
