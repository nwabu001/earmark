import { BadgeCheck, Search, Store } from "lucide-react";
import { useState } from "react";
import { NotConfigured } from "../components/Setup";
import { CategoryIcon } from "../components/money";
import { AddressChip, Badge, Card, EmptyState, PageHeader, Skeleton } from "../components/ui";
import { isConfigured } from "../config";
import { listAllMerchants } from "../lib/chain";
import { CATEGORIES, MERCHANT_CATEGORIES, categoryMeta, tagOf, type MerchantCategoryTag } from "../lib/categories";
import { useAsync } from "../lib/hooks";

export function Directory() {
  const merchants = useAsync(() => (isConfigured ? listAllMerchants() : Promise.resolve([])), []);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MerchantCategoryTag | "All">("All");
  if (!isConfigured) return <NotConfigured />;

  const list = (merchants.data ?? []).filter(
    (m) =>
      m.status === 1 &&
      (filter === "All" || tagOf(m.category) === filter) &&
      (!query || `${m.name} ${m.location}`.toLowerCase().includes(query.toLowerCase())),
  );

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Verified merchants"
        body="Every business here is approved in the on-chain registry. Plans can pay them only from the matching envelope."
      />
      <div className="mb-6 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-10" placeholder="Search by name or place" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(["All", ...MERCHANT_CATEGORIES] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={
                "shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition " +
                (filter === t ? "bg-ink text-white" : "bg-paper text-ink-soft ring-1 ring-line hover:text-ink")
              }
            >
              {t === "All" ? "All" : CATEGORIES[t].label}
            </button>
          ))}
        </div>
      </div>
      {merchants.loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={<Store className="h-6 w-6" />} title="No merchants match" body="Try another category, or register your own business." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => (
            <Card key={m.address} className="p-5">
              <div className="flex items-start gap-3">
                <CategoryIcon tag={m.category} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-semibold">
                    {m.name} <BadgeCheck className="h-4 w-4 shrink-0 text-forest-500" />
                  </p>
                  <p className="truncate text-sm text-muted">{m.location}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <Badge tone="gray">{categoryMeta(m.category).label}</Badge>
                <AddressChip address={m.address} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
