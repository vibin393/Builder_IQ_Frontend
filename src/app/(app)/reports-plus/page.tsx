"use client";

import Link from "next/link";

import { Card, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { rpt } from "@/lib/pkg/pkg_reports";

/** Report catalogue: the Buildtopia standard report families + the ad hoc builder and saved reports. */
export default function ReportsPlusPage() {
  const cat = useAsync(() => rpt.catalogue(), []);
  const saved = useAsync(() => rpt.saved(), []);
  const groups = new Map<string, NonNullable<typeof cat.data>["reports"]>();
  for (const r of cat.data?.reports ?? []) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  return (
    <>
      <PageHeader title="Report catalogue"
        subtitle="Plan proforma budgets, bid and option comparisons, lots, backlog, outstanding actions and variance — every report exports to Excel, CSV or PDF."
        action={<Link className="btn btn-primary" href="/reports-plus/builder" data-testid="open-builder">Ad hoc report builder</Link>} />
      {cat.error && <ErrorNote message={cat.error} />}
      {!cat.data ? <Loading /> : (
        <div className="gap-5 lg:columns-2">
          {[...groups.entries()].map(([g, list]) => (
            <div key={g} className="mb-5 break-inside-avoid"><Card title={g}>
              <ul className="space-y-1.5">
                {list.map((r) => (
                  <li key={r.key}>
                    <Link className="text-sm font-medium hover:underline" style={{ color: "var(--brand-fg)" }}
                      href={`/reports-plus/${r.key}`} data-testid={`rpt-link-${r.key}`}>{r.title}</Link>
                  </li>
                ))}
              </ul>
            </Card></div>
          ))}
          <div className="mb-5 break-inside-avoid"><Card title="My reports (ad hoc)">
            {!saved.data?.length ? (
              <p className="text-sm" style={{ color: "var(--fg-muted)" }}>No saved reports yet — build one with the ad hoc builder.</p>
            ) : (
              <ul className="space-y-1.5">
                {saved.data.map((s) => (
                  <li key={s.id} className="text-sm">
                    <Link className="font-medium hover:underline" style={{ color: "var(--brand-fg)" }} href={`/reports-plus/builder?saved=${s.id}`}
                      data-testid={`saved-${s.id}`}>{s.name}</Link>
                    <span className="ml-2 text-xs" style={{ color: "var(--fg-subtle)" }}>{s.entity}{s.is_shared ? " · shared" : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card></div>
        </div>
      )}
    </>
  );
}
