"use client";

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { money } from "@/components/ui";
import type { ExportFormat } from "@/lib/pkg/pkg_reports";
import type { ReportColumn, ReportResult, ReportRow } from "@/types/pkg/pkg_reports";

export function fmtCell(v: unknown, type: ReportColumn["type"]): string {
  if (v === null || v === undefined || v === "") return "";
  switch (type) {
    case "money": return typeof v === "number" ? money(v, 2) : String(v);
    case "number": return typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(v);
    case "int": return typeof v === "number" ? Math.round(v).toLocaleString("en-US") : String(v);
    case "pct": return typeof v === "number" ? `${v.toFixed(1)}%` : String(v);
    case "bool": return v ? "Yes" : "No";
    default: return String(v);
  }
}

const NUM = new Set(["money", "number", "int", "pct"]);

/** Renders any report result: group headers, subtotal rows and a totals row. */
export function ReportTable({ rep, maxHeight = 640, onCell }: {
  rep: ReportResult;
  maxHeight?: number;
  onCell?: (row: ReportRow, col: ReportColumn) => void;
}) {
  const rows: ReportRow[] = rep.totals ? [...rep.rows, { ...rep.totals, _kind: "total" }] : rep.rows;
  if (!rep.rows.length) {
    return <p className="p-5 text-sm" style={{ color: "var(--fg-muted)" }} data-testid="rpt-empty">No rows for these filters.</p>;
  }
  return (
    <div className="overflow-auto" style={{ maxHeight }} data-testid="rpt-table">
      <table className="data">
        <thead>
          <tr>{rep.columns.map((c) => <th key={c.key} className={NUM.has(c.type) ? "num" : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const kind = r._kind ?? "row";
            const style = kind === "group" ? { background: "var(--brand-soft)", fontWeight: 600 }
              : kind === "subtotal" ? { fontWeight: 600, background: "var(--bg-subtle, #f6f7f9)" }
              : kind === "total" ? { fontWeight: 700, borderTop: "2px solid var(--border)" } : undefined;
            if (kind === "group") {
              const label = rep.columns.map((c) => r[c.key]).filter((x) => x !== undefined && x !== null && x !== "").join(" · ");
              return <tr key={i} style={style} data-kind="group"><td colSpan={rep.columns.length}>{label}</td></tr>;
            }
            return (
              <tr key={i} style={style} data-kind={kind}>
                {rep.columns.map((c) => (
                  <td key={c.key} className={NUM.has(c.type) ? "num" : undefined}
                    style={onCell && kind === "row" && NUM.has(c.type) && r[c.key] ? { cursor: "pointer", textDecoration: "underline dotted" } : undefined}
                    onClick={onCell && kind === "row" ? () => onCell(r, c) : undefined}>
                    {fmtCell(r[c.key], c.type)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ExportButtons({ onExport, testid = "export" }: { onExport: (f: ExportFormat) => Promise<unknown>; testid?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const go = async (f: ExportFormat) => {
    setBusy(f);
    try {
      await onExport(f);
    } catch (e) {
      toast.error("Export failed", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex gap-1.5">
      {(["xlsx", "csv", "pdf"] as const).map((f) => (
        <button key={f} className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => go(f)} data-testid={`${testid}-${f}`}>
          {busy === f ? "…" : f.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
