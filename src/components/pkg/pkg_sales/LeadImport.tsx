"use client";

/**
 * Import leads from a file (SAL-08): pick a CSV (or an Excel sheet saved as CSV),
 * map its columns onto lead fields (auto-guessed from the headers), preview what
 * will happen to every row — new, duplicate, error — then import.
 */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { Badge, ErrorNote, Field, Modal } from "@/components/ui";
import { salesLeadsApi } from "@/lib/pkg/pkg_sales";
import type { ImportField, ImportResult } from "@/types/pkg/pkg_sales";

const FIELDS: { key: ImportField; label: string; guess: RegExp }[] = [
  { key: "title", label: "Opportunity title", guess: /^(title|opportunity|lead title|project name)$/i },
  { key: "full_name", label: "Full name", guess: /^(name|full name|client( contact)?|contact name|client name)$/i },
  { key: "first_name", label: "First name", guess: /^first/i },
  { key: "last_name", label: "Last name", guess: /^(last|surname)/i },
  { key: "email", label: "Email", guess: /e-?mail/i },
  { key: "phone", label: "Phone", guess: /^(phone|telephone|home phone|work phone)$/i },
  { key: "mobile", label: "Cell phone", guess: /(cell|mobile)/i },
  { key: "street", label: "Street (contact)", guess: /^(street|address)( \(contact\))?$/i },
  { key: "city", label: "City (contact)", guess: /^city( \(contact\))?$/i },
  { key: "state", label: "State (contact)", guess: /^state( \(contact\))?$/i },
  { key: "zip", label: "ZIP (contact)", guess: /^(zip|zip code|postal code|postcode)( \(contact\))?$/i },
  { key: "opp_street", label: "Street (opportunity)", guess: /street \(opportunity\)/i },
  { key: "opp_city", label: "City (opportunity)", guess: /city \(opportunity\)/i },
  { key: "opp_state", label: "State (opportunity)", guess: /state \(opportunity\)/i },
  { key: "opp_zip", label: "ZIP (opportunity)", guess: /zip( code)? \(opportunity\)/i },
  { key: "project_type", label: "Project type", guess: /project type/i },
  { key: "source", label: "Source", guess: /source/i },
  { key: "confidence", label: "Confidence %", guess: /confidence/i },
  { key: "price_min", label: "Est. revenue min", guess: /(revenue min|budget from|price min)/i },
  { key: "price_max", label: "Est. revenue max", guess: /(revenue max|budget to|price max|estimated revenue|budget)$/i },
  { key: "projected_sales_date", label: "Projected sales date", guess: /projected sales/i },
  { key: "tags", label: "Tags", guess: /tags?/i },
  { key: "external_ref", label: "External reference", guess: /(external|reference|ref id|id)$/i },
  { key: "notes", label: "Notes", guess: /notes?|comments?|message/i },
];

function headersOf(text: string): string[] {
  const first = text.replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim()) ?? "";
  const delim = [",", ";", "\t", "|"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (const ch of first) {
    if (ch === '"') q = !q;
    else if (ch === delim && !q) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}

function guessMapping(headers: string[]): Record<string, ImportField | ""> {
  const used = new Set<string>();
  const m: Record<string, ImportField | ""> = {};
  for (const h of headers) {
    const f = FIELDS.find((x) => !used.has(x.key) && x.guess.test(h.trim()));
    m[h] = f ? f.key : "";
    if (f) used.add(f.key);
  }
  return m;
}

export function LeadImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<Record<string, ImportField | "">>({});
  const [onDup, setOnDup] = useState<"skip" | "import">("skip");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headers = Object.keys(mapping);

  async function pick(file: File | undefined) {
    setError(null);
    setPreview(null);
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setError("Excel files: open the sheet and use File › Save As › CSV, then choose that file here.");
      return;
    }
    if (file.size > 2_000_000) {
      setError("That file is larger than 2 MB. Split it and import in parts.");
      return;
    }
    const t = await file.text();
    setFileName(file.name);
    setText(t);
    setMapping(guessMapping(headersOf(t)));
  }

  async function run(dry: boolean) {
    setBusy(true);
    setError(null);
    try {
      const r = await salesLeadsApi.importCsv({ csv_text: text, mapping, dry_run: dry, on_duplicate: onDup });
      if (dry) setPreview(r);
      else {
        toast.success(`${r.created} lead${r.created === 1 ? "" : "s"} imported`, r.duplicates ? `${r.duplicates} duplicate${r.duplicates === 1 ? "" : "s"} ${onDup === "skip" ? "skipped" : "imported"}.` : undefined);
        onDone();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  const mapped = Object.values(mapping).filter(Boolean);
  const hasName = mapped.includes("first_name") || mapped.includes("full_name");

  return (
    <Modal open title="Import leads" onClose={onClose}>
      <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
        <Field label="CSV file" hint="Export from a spreadsheet as CSV (UTF-8). The first row must be the column headers.">
          <input type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,text/csv" className="input" aria-label="Lead file" onChange={(e) => pick(e.target.files?.[0])} />
        </Field>
        {fileName && headers.length > 0 && (
          <>
            <div>
              <p className="mb-2 text-sm font-medium">Map columns ({headers.length} in {fileName})</p>
              <div className="space-y-1.5">
                {headers.map((h) => (
                  <div key={h} className="grid grid-cols-2 items-center gap-2 text-sm">
                    <span className="truncate" title={h}>
                      {h}
                    </span>
                    <select
                      className="input"
                      aria-label={`Map ${h}`}
                      value={mapping[h]}
                      onChange={(e) => {
                        setMapping({ ...mapping, [h]: e.target.value as ImportField | "" });
                        setPreview(null);
                      }}
                    >
                      <option value="">Do not import</option>
                      {FIELDS.map((f) => (
                        <option key={f.key} value={f.key} disabled={mapped.includes(f.key) && mapping[h] !== f.key}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
            <Field label="Rows that match an existing lead (same email or phone)">
              <select className="input" value={onDup} onChange={(e) => setOnDup(e.target.value as "skip" | "import")} aria-label="Duplicate handling">
                <option value="skip">Skip them</option>
                <option value="import">Import them anyway</option>
              </select>
            </Field>
            {!hasName && <p className="text-sm" style={{ color: "var(--warn)" }}>Map a First name or Full name column to import.</p>}
          </>
        )}
        {preview && (
          <div className="rounded-lg border p-3 text-sm" style={{ borderColor: "var(--border)" }} data-testid="import-preview">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="ok">{preview.new} new</Badge>
              <Badge tone="warn">{preview.duplicates} duplicate</Badge>
              <Badge tone="danger">{preview.errors} error</Badge>
            </div>
            <ul className="max-h-48 space-y-0.5 overflow-y-auto text-xs">
              {preview.rows.map((r) => (
                <li key={r.row}>
                  Row {r.row}: <strong>{r.name}</strong> {r.email ? `(${r.email})` : ""} — {r.outcome}
                  {r.detail ? ` · ${r.detail}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-ghost" disabled={!text || !hasName || busy} onClick={() => run(true)}>
            Preview
          </button>
          <button className="btn btn-primary" disabled={!preview || busy} onClick={() => run(false)}>
            {busy ? "Working…" : `Import${preview ? ` ${preview.new + (onDup === "import" ? preview.duplicates : 0)}` : ""}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
