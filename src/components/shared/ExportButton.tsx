"use client";

/**
 * <ExportButton filename="change-orders" rows={rows} columns={[{ key: "title", label: "Title" }, …]} />
 *
 * List export (GLB-05): writes exactly the rows/columns the user is looking at to a CSV
 * that opens cleanly in Excel (UTF-8 BOM, quoted fields, ISO dates). Client-side, so it
 * respects whatever filters and sorting the page has applied.
 */

import { Button } from "@/components/Button";

export type ExportColumn<T> = {
  key: string;
  label: string;
  /** Custom value; defaults to row[key]. */
  value?: (row: T) => unknown;
};

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Neutralise spreadsheet formula injection (a cell starting with = + - @).
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv<T>(rows: T[], columns: ExportColumn<T>[]): string {
  const head = columns.map((c) => cell(c.label)).join(",");
  const body = rows.map((r) =>
    columns.map((c) => cell(c.value ? c.value(r) : (r as Record<string, unknown>)[c.key])).join(","),
  );
  return "﻿" + [head, ...body].join("\r\n");
}

export function downloadCsv<T>(filename: string, rows: T[], columns: ExportColumn<T>[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows, columns)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ExportButton<T>({
  filename,
  rows,
  columns,
  label = "Export",
}: {
  filename: string;
  rows: T[];
  columns: ExportColumn<T>[];
  label?: string;
}) {
  return (
    <Button
      variant="ghost"
      icon="documents"
      disabled={!rows.length}
      title={rows.length ? `Export ${rows.length} row${rows.length === 1 ? "" : "s"} to CSV` : "Nothing to export"}
      onClick={() => downloadCsv(filename, rows, columns)}
    >
      {label}
    </Button>
  );
}

export default ExportButton;
