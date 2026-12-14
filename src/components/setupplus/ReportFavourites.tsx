"use client";

/**
 * #3 per-user report favourites: star reports from the Reports+ catalogue (P8 standard
 * report keys), the Favourites list, and Buildtopia's "Show All Reports or only My Favorites?".
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { useToast } from "@/components/Toast";
import { ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { ReportFavourites as Favs, ReportRow } from "@/types/pkg/pkg_setupplus";

function Star({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={onClick} aria-label={label} aria-pressed={on}
      title={on ? "Remove from favourites" : "Add to favourites"} style={{ color: on ? "var(--warn)" : "var(--fg-subtle)", minWidth: 32 }}>
      {on ? "★" : "☆"}
    </button>
  );
}

export function ReportFavourites({ compact = false }: { compact?: boolean }) {
  const toast = useToast();
  const loaded = useAsync(() => setupApi.favourites(), []);
  const [data, setData] = useState<Favs | null>(null);
  const d = data ?? loaded.data;
  const groups = useMemo(() => {
    const m = new Map<string, ReportRow[]>();
    for (const r of d?.catalogue ?? []) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m.entries()];
  }, [d]);

  async function toggle(r: ReportRow) {
    try {
      setData(r.favourite ? await setupApi.unstar(r.key) : await setupApi.star(r.key));
    } catch (e) {
      toast.error("Not changed", e instanceof Error ? e.message : undefined);
    }
  }
  async function pref(v: "all" | "favourites") {
    const before = d;
    if (d) setData({ ...d, show_reports: v }); // optimistic: the radio follows the click at once
    try {
      setData(await setupApi.setShowReports(v));
      toast.success(v === "all" ? "Showing all reports" : "Showing only your favourites");
    } catch (e) {
      if (before) setData(before);
      toast.error("Not saved", e instanceof Error ? e.message : undefined);
    }
  }

  if (loaded.loading && !d) return <Loading />;
  if (!d) return <ErrorNote message={loaded.error ?? "Could not load reports"} />;
  return (
    <div className="space-y-4" data-testid="report-favourites">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium">Show all reports or only my favourites?</span>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="show_reports" checked={d.show_reports === "all"} onChange={() => pref("all")} /> Show all
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="show_reports" checked={d.show_reports === "favourites"} onChange={() => pref("favourites")} /> Only my favourites
        </label>
      </div>
      <div>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
          My favourites ({d.favourites.length})
        </h3>
        {d.favourites.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No favourites yet — star a report below.</p>
        ) : (
          <ul className="space-y-1" data-testid="favourite-list">
            {d.favourites.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-2 text-sm">
                <Link href={r.href} className="min-w-0 truncate" style={{ color: "var(--brand)" }}>{r.title}</Link>
                <Star on onClick={() => toggle(r)} label={`Unstar ${r.title}`} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {(!compact || d.show_reports === "all") && (
        <div style={{ maxHeight: compact ? 260 : undefined, overflowY: compact ? "auto" : undefined }}>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            Reports+ catalogue
          </h3>
          {groups.map(([g, rows]) => (
            <div key={g} className="mb-2">
              <p className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>{g}</p>
              <ul>
                {rows.map((r) => (
                  <li key={r.key} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{r.title}</span>
                    <Star on={r.favourite} onClick={() => toggle(r)} label={`${r.favourite ? "Unstar" : "Star"} ${r.title}`} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
