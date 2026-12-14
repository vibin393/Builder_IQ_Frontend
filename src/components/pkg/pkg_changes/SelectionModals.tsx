"use client";

/** Modals for the selections board (SEL-01..08). */

import { useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { RecordComments } from "@/components/shared/RecordComments";
import { useToast } from "@/components/Toast";
import { Badge, CheckboxField, ErrorNote, Field, Modal, StatusBadge, day, money } from "@/components/ui";
import { selApi } from "@/lib/pkg/pkg_changes";
import type { AllowanceRow, BoardChoice, BoardSelection, Named } from "@/types/pkg/pkg_changes";

import { errText } from "./common";

type Opt = { id: string; name: string };

/* ----------------------------------------------------------- selection */

export function SelectionEditor({
  jobId,
  existing,
  categories,
  locations,
  allowances,
  costCodes,
  onClose,
  onDone,
}: {
  jobId: string;
  existing: BoardSelection | null;
  categories: Named[];
  locations: Named[];
  allowances: AllowanceRow[];
  costCodes: { id: string; code: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [f, setF] = useState({
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    category_id: existing?.category_id ?? "",
    location_id: existing?.location_id ?? "",
    allowance_id: existing?.allowance_id ?? "",
    allowance_amount: existing?.allowance_amount ? String(Number(existing.allowance_amount)) : "",
    due_date: existing?.due_date ?? "",
    cost_code_id: existing?.cost_code_id ?? "",
    requires_client_selection: existing?.requires_client_selection ?? false,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const catalog = existing && !existing.is_adhoc;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      ...(catalog ? {} : { title: f.title.trim() }),
      description: f.description.trim() || null,
      category_id: f.category_id || null,
      location_id: f.location_id || null,
      allowance_id: f.allowance_id || null,
      allowance_amount: f.allowance_amount === "" ? null : f.allowance_amount,
      due_date: f.due_date || null,
      cost_code_id: f.cost_code_id || null,
      requires_client_selection: f.requires_client_selection,
    };
    try {
      if (existing) await selApi.update(existing.id, body);
      else await selApi.create({ ...body, job_id: jobId });
      toast.success(existing ? "Selection saved" : "Selection added");
      onDone();
    } catch (err) {
      setError(errText(err, "Could not save the selection"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={existing ? `Edit ${existing.title}` : "New selection"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {!catalog && (
          <Field label="Title" hint='e.g. "05.1 - Front Door"'>
            <input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} required maxLength={200} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <select className="input" value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
              <option value="">None</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Location">
            <select className="input" value={f.location_id} onChange={(e) => set("location_id", e.target.value)}>
              <option value="">None</option>
              {locations.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Allowance ($)" hint="What the client may spend on this item.">
            <input className="input" type="number" min="0" step="0.01" value={f.allowance_amount} onChange={(e) => set("allowance_amount", e.target.value)} />
          </Field>
          <Field label="Allowance bucket">
            <select className="input" value={f.allowance_id} onChange={(e) => set("allowance_id", e.target.value)}>
              <option value="">Unassigned</option>
              {allowances.map((a) => <option key={a.id} value={a.id}>{a.title} ({money(a.amount)})</option>)}
            </select>
          </Field>
          <Field label="Deadline">
            <input className="input" type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} />
          </Field>
          {!catalog && (
            <Field label="Cost code" hint="Where the builder cost lands when confirmed.">
              <select className="input" value={f.cost_code_id} onChange={(e) => set("cost_code_id", e.target.value)}>
                <option value="">None</option>
                {costCodes.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </Field>
          )}
        </div>
        <Field label="Description">
          <textarea className="input" rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={2000} />
        </Field>
        <CheckboxField label="Client must choose before work proceeds" checked={f.requires_client_selection} onChange={(e) => set("requires_client_selection", e.target.checked)} />
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{existing ? "Save" : "Add selection"}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------- choice */

export function ChoiceEditor({
  jobId,
  selection,
  existing,
  vendors,
  onClose,
  onDone,
}: {
  jobId: string;
  selection: BoardSelection;
  existing: BoardChoice | null;
  vendors: Opt[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [f, setF] = useState({
    description: existing?.description ?? "",
    price: existing ? String(Number(existing.price)) : "0",
    builder_cost: existing?.builder_cost != null ? String(Number(existing.builder_cost)) : "",
    vendor_id: existing?.vendor_id ?? "",
    model_sku: existing?.model_sku ?? "",
    product_url: existing?.product_url ?? "",
    details: existing?.details ?? "",
  });
  const [saved, setSaved] = useState<string | null>(existing?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = <K extends keyof typeof f>(k: K, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      description: f.description.trim(),
      price: f.price || "0",
      builder_cost: f.builder_cost === "" ? null : f.builder_cost,
      vendor_id: f.vendor_id || null,
      model_sku: f.model_sku.trim() || null,
      product_url: f.product_url.trim() || null,
      details: f.details.trim() || null,
    };
    try {
      if (saved) {
        await selApi.updateChoice(saved, body);
        toast.success("Choice saved");
        onDone();
      } else {
        const sel = (await selApi.addChoice(selection.id, body)) as { choices: { id: string; description: string }[] };
        const created = sel.choices.filter((c) => c.description === body.description).pop();
        toast.success("Choice added", "Add photos of it below.");
        setSaved(created?.id ?? null);
      }
    } catch (err) {
      setError(errText(err, "Could not save the choice"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={existing ? `Edit choice — ${existing.description}` : `Add choice to ${selection.title}`} onClose={saved && !existing ? onDone : onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Choice">
          <input className="input" value={f.description} onChange={(e) => set("description", e.target.value)} required maxLength={300} placeholder="Fiberglass 6-panel, Sandstone" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client price ($)"><input className="input" type="number" min="0" step="0.01" value={f.price} onChange={(e) => set("price", e.target.value)} /></Field>
          <Field label="Builder cost ($)" hint="Never shown to the client."><input className="input" type="number" min="0" step="0.01" value={f.builder_cost} onChange={(e) => set("builder_cost", e.target.value)} /></Field>
          <Field label="Vendor">
            <select className="input" value={f.vendor_id} onChange={(e) => set("vendor_id", e.target.value)}>
              <option value="">None</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </Field>
          <Field label="Model / SKU"><input className="input" value={f.model_sku} onChange={(e) => set("model_sku", e.target.value)} maxLength={120} /></Field>
        </div>
        <Field label="Product link"><input className="input" type="url" value={f.product_url} onChange={(e) => set("product_url", e.target.value)} maxLength={500} placeholder="https://" /></Field>
        <Field label="Details"><textarea className="input" rows={2} value={f.details} onChange={(e) => set("details", e.target.value)} maxLength={2000} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={saved && !existing ? onDone : onClose}>{saved && !existing ? "Done" : "Cancel"}</Button>
          <Button type="submit" variant="primary" loading={busy}>{saved ? "Save choice" : "Add choice"}</Button>
        </div>
      </form>
      {saved && (
        <div className="mt-5">
          <Attachments entityType="selection_choice" entityId={saved} jobId={jobId} />
        </div>
      )}
    </Modal>
  );
}

/* --------------------------------------------------- installers / vendors */

export function VendorsModal({
  selection,
  vendors,
  onClose,
  onChange,
}: {
  selection: BoardSelection;
  vendors: Opt[];
  onClose: () => void;
  onChange: () => void;
}) {
  const [role, setRole] = useState<"installer" | "vendor">("installer");
  const [vendor, setVendor] = useState("");
  const [quote, setQuote] = useState<Record<string, string>>({});
  const toast = useToast();
  const all = [...(selection.installers ?? []), ...(selection.vendors ?? [])];
  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
      onChange();
    } catch (e) {
      toast.error("Something went wrong", errText(e, ""));
    }
  }
  return (
    <Modal open title={`Installers & subs/vendors — ${selection.title}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Role">
            <select className="input" value={role} onChange={(e) => setRole(e.target.value as "installer" | "vendor")}>
              <option value="installer">Installer</option>
              <option value="vendor">Sub / vendor</option>
            </select>
          </Field>
          <Field label="Company">
            <select className="input" value={vendor} onChange={(e) => setVendor(e.target.value)}>
              <option value="">Choose…</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </Field>
          <Button variant="primary" disabled={!vendor} onClick={() => run(selApi.addVendor(selection.id, vendor, role).then(() => setVendor("")), "Added")}>Add</Button>
        </div>
        {all.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No installers or subs/vendors yet.</p>
        ) : (
          <ul className="space-y-2" aria-label="Selection vendors">
            {all.map((v) => (
              <li key={v.id} className="rounded-md border p-2 text-sm" style={{ borderColor: "var(--border)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span><strong>{v.name}</strong> · {v.role === "installer" ? "Installer" : "Sub/vendor"}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {v.price_request_status !== "none" && <StatusBadge status={v.price_request_status} />}
                    {v.quoted_price && <Badge tone="ok">Quoted {money(v.quoted_price, 2)}</Badge>}
                    <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${v.name}`} onClick={() => run(selApi.removeVendor(v.id), "Removed")}>✕</button>
                  </span>
                </div>
                {v.role === "vendor" && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => run(selApi.requestPrice(v.id), `Price request sent to ${v.name}`)}>
                      {v.price_request_status === "none" ? "Request price" : "Re-request price"}
                    </Button>
                    {v.requested_at && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>requested {day(v.requested_at)}</span>}
                    <input className="input" style={{ width: 120 }} type="number" min="0" step="0.01" placeholder="Quote $" aria-label={`Quote from ${v.name}`} value={quote[v.id] ?? ""} onChange={(e) => setQuote((q) => ({ ...q, [v.id]: e.target.value }))} />
                    <Button size="sm" disabled={!quote[v.id]} onClick={() => run(selApi.recordQuote(v.id, quote[v.id]), "Quote recorded")}>Record quote</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end"><Button onClick={onClose}>Close</Button></div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------- detail / comments */

export function SelectionDetail({ selection, jobId, onClose }: { selection: BoardSelection; jobId: string; onClose: () => void }) {
  return (
    <Modal open title={selection.title} onClose={onClose}>
      <div className="space-y-4">
        {selection.description && <p className="text-sm">{selection.description}</p>}
        <RecordComments entityType="selection" entityId={selection.id} jobId={jobId} />
        <Attachments entityType="selection" entityId={selection.id} jobId={jobId} />
        <div className="flex justify-end"><Button onClick={onClose}>Close</Button></div>
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------- categories / locations */

export function ListsModal({ categories, locations, onClose, onChange }: { categories: Named[]; locations: Named[]; onClose: () => void; onChange: () => void }) {
  return (
    <Modal open title="Categories & locations" onClose={onClose}>
      <div className="grid gap-6 sm:grid-cols-2">
        <NamedList title="Categories" items={categories} add={selApi.addCategory} update={selApi.updateCategory} remove={selApi.deleteCategory} onChange={onChange} placeholder="03 - Doors" />
        <NamedList title="Locations" items={locations} add={selApi.addLocation} update={selApi.updateLocation} remove={selApi.deleteLocation} onChange={onChange} placeholder="Kitchen" />
      </div>
      <div className="mt-4 flex justify-end"><Button onClick={onClose}>Done</Button></div>
    </Modal>
  );
}

function NamedList({
  title,
  items,
  add,
  update,
  remove,
  onChange,
  placeholder,
}: {
  title: string;
  items: Named[];
  add: (name: string) => Promise<unknown>;
  update: (id: string, name: string, sort: number) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  onChange: () => void;
  placeholder: string;
}) {
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  async function run(p: Promise<unknown>) {
    try {
      await p;
      onChange();
    } catch (e) {
      toast.error("Could not save", errText(e, ""));
    }
  }
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(add(name.trim()).then(() => setName(""))); }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} aria-label={`New ${title === "Categories" ? "category" : "location"}`} maxLength={120} />
        <Button type="submit" size="sm" variant="primary" disabled={!name.trim()}>Add</Button>
      </form>
      <ul className="space-y-1" aria-label={title}>
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-1">
            <input className="input" aria-label={`${title} name`} value={edit[it.id] ?? it.name} onChange={(e) => setEdit((x) => ({ ...x, [it.id]: e.target.value }))}
              onBlur={() => { const v = (edit[it.id] ?? it.name).trim(); if (v && v !== it.name) run(update(it.id, v, it.sort_order)); }} />
            <button type="button" className="btn btn-ghost btn-sm" aria-label={`Delete ${it.name}`}
              onClick={() => confirm({ title: `Delete “${it.name}”?`, tone: "danger", confirmLabel: "Delete", body: <>Selections using it keep their other details.</>, onConfirm: () => run(remove(it.id)) })}>✕</button>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm" style={{ color: "var(--fg-subtle)" }}>None yet.</li>}
      </ul>
      {dialog}
    </div>
  );
}

/* -------------------------------------------------------------- import */

export function ImportModal({ jobId, onClose, onDone }: { jobId: string; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<{ created: number; errors: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const r = await selApi.importCsv(jobId, file);
      setResult(r);
      if (r.created) onDone();
    } catch (err) {
      setError(errText(err, "Import failed"));
    } finally {
      setBusy(false);
    }
  }
  function template() {
    const csv = "Title,Category,Location,Allowance,Due date,Description,Choices\n05.1 - Front Door,03 - Doors,Exterior,1500,2027-01-15,Main entry door,Fiberglass $1800; Steel $1200\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "selections-template.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <Modal open title="Import selections" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          A CSV with a header row. <strong>Title</strong> is required; Category, Location, Allowance, Due date (YYYY-MM-DD or MM/DD/YYYY), Description and Choices
          (“Oak $1200; Maple $1450”) are optional. New categories and locations are created.
        </p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={template}>Download template</button>
        <Field label="CSV file">
          <input className="input" type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label="CSV file" />
        </Field>
        {result && (
          <div className="text-sm" role="status">
            <strong>{result.created} selection{result.created === 1 ? "" : "s"} imported.</strong>
            {result.errors.length > 0 && (
              <ul className="mt-1 list-disc pl-5" style={{ color: "var(--danger)" }}>
                {result.errors.map((er) => <li key={er}>{er}</li>)}
              </ul>
            )}
          </div>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{result ? "Close" : "Cancel"}</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!file}>Import</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ----------------------------------------------------------- allowance */

export function AllowanceEditor({ jobId, existing, onClose, onDone }: { jobId: string; existing: AllowanceRow | null; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [amount, setAmount] = useState(existing ? String(Number(existing.amount)) : "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (existing) await selApi.updateAllowance(existing.id, { title, amount: amount || "0", notes: notes || null });
      else await selApi.addAllowance({ job_id: jobId, title, amount: amount || "0", notes: notes || null });
      onDone();
    } catch (err) {
      setError(errText(err, "Could not save the allowance"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={existing ? `Edit allowance — ${existing.title}` : "New allowance"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder="Plumbing fixtures" /></Field>
        <Field label="Allowance ($)"><input className="input" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
        <Field label="Notes"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{existing ? "Save" : "Create allowance"}</Button>
        </div>
      </form>
    </Modal>
  );
}
