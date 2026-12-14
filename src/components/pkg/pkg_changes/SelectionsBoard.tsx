"use client";

/**
 * The job's selections, BuilderTrend style (SEL-01..08): Card View, List,
 * Hierarchy (category › location) and Allowances; ad-hoc selections with a menu of
 * choices (images, vendor, SKU, link), installers and subs/vendors with price
 * requests, release to the client, deadlines, comments, CSV import, print all and
 * grouping. Catalog options can still be added, and confirming any selection runs
 * the same contract → budget → schedule cascade.
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, EmptyState, ErrorNote, Loading, Menu, StatusBadge, day, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { filesApi } from "@/lib/pkg/found_files";
import { selApi } from "@/lib/pkg/pkg_changes";
import type { AllowanceRow, BoardChoice, BoardSelection } from "@/types/pkg/pkg_changes";

import { BlobImage, errText } from "./common";
import {
  AllowanceEditor,
  ChoiceEditor,
  ImportModal,
  ListsModal,
  SelectionDetail,
  SelectionEditor,
  VendorsModal,
} from "./SelectionModals";

type View = "card" | "list" | "hierarchy" | "allowances";
type GroupBy = "none" | "category" | "location";
type ModalState =
  | null
  | { kind: "selection"; sel: BoardSelection | null }
  | { kind: "choice"; sel: BoardSelection; choice: BoardChoice | null }
  | { kind: "vendors"; sel: BoardSelection }
  | { kind: "detail"; sel: BoardSelection }
  | { kind: "lists" }
  | { kind: "import" }
  | { kind: "allowance"; a: AllowanceRow | null };

export function SelectionsBoard({ jobId, planId, onChange }: { jobId: string; planId: string | null; onChange: () => void }) {
  const board = useAsync(() => selApi.board(jobId), [jobId]);
  const cats = useAsync(() => selApi.categories(), []);
  const locs = useAsync(() => selApi.locations(), []);
  const vendors = useAsync(() => api.listVendors(), []);
  const codes = useAsync(() => api.listCostCodes(), []);
  const [view, setView] = useState<View>("card");
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [expandAll, setExpandAll] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [cascade, setCascade] = useState<string | null>(null);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const sels = useMemo(() => board.data?.selections ?? [], [board.data]);
  const allowances = board.data?.allowances ?? [];
  const vendorOpts = (vendors.data ?? []).map((v) => ({ id: v.id, name: v.name }));
  // Only the cascade (confirm / reverse) changes the job's money tiles, so only that
  // reloads the job page; everything else refreshes the board in place.
  const reload = () => board.reload();

  async function run<T>(p: Promise<T>, ok: string) {
    try {
      const r = await p;
      toast.success(ok);
      reload();
      return r;
    } catch (e) {
      toast.error("Something went wrong", errText(e, ""));
      return null;
    }
  }

  async function confirmSel(s: BoardSelection) {
    try {
      const r = await api.confirmSelection(jobId, s.id);
      const summary = `${s.title}: contract ${Number(r.price_delta) >= 0 ? "+" : ""}${money(r.price_delta)} · budget +${money(r.cost_delta)} across ${r.budget_changes.length} cost code${r.budget_changes.length === 1 ? "" : "s"} · schedule +${r.schedule_days_delta}d`;
      // The toast outlives the job page's refresh of its money tiles.
      toast.success("Cascade applied", summary);
      setCascade(summary);
      board.reload();
      onChange();
    } catch (e) {
      toast.error("Could not confirm the selection", errText(e, ""));
    }
  }
  function reverseSel(s: BoardSelection) {
    confirm({
      title: `Reverse ${s.title}?`,
      tone: "danger",
      confirmLabel: "Reverse",
      body: <>Its contract, budget and schedule effects are taken back out, exactly mirroring the confirm.</>,
      onConfirm: async () => {
        await run(api.cancelSelection(jobId, s.id), `${s.title} reversed`);
        onChange();
        setCascade(null);
      },
    });
  }
  function deleteSel(s: BoardSelection) {
    confirm({
      title: `Delete ${s.title}?`,
      tone: "danger",
      confirmLabel: "Delete",
      body: <>The selection and its choices are removed.</>,
      onConfirm: () => run(selApi.remove(s.id), "Selection deleted").then(() => undefined),
    });
  }
  function deleteChoice(c: BoardChoice) {
    confirm({
      title: `Delete choice “${c.description}”?`,
      tone: "danger",
      confirmLabel: "Delete",
      body: <>The choice and its photos are removed from this selection.</>,
      onConfirm: () => run(selApi.deleteChoice(c.id), "Choice deleted").then(() => undefined),
    });
  }

  const actions = (s: BoardSelection) => [
    { label: "Edit", run: () => setModal({ kind: "selection", sel: s }) },
    { label: "Add choice", run: () => setModal({ kind: "choice", sel: s, choice: null }) },
    { label: "Installers & subs/vendors", run: () => setModal({ kind: "vendors", sel: s }) },
    { label: "Comments & files", run: () => setModal({ kind: "detail", sel: s }) },
    s.released_at
      ? { label: "Unrelease", run: () => void run(selApi.unrelease(s.id), "Unreleased") }
      : { label: "Release to client", run: () => void run(selApi.release(s.id), `${s.title} released to the client`) },
    ...(s.status === "pending" ? [{ label: "Confirm (apply cascade)", run: () => void confirmSel(s) }] : []),
    ...(s.status === "confirmed" ? [{ label: "Reverse", run: () => reverseSel(s), tone: "danger" as const }] : []),
    ...(s.status !== "confirmed" ? [{ label: "Delete", run: () => deleteSel(s), tone: "danger" as const }] : []),
  ];

  function printAll() {
    // Print every selection with its choices expanded, in the card layout.
    setView("card");
    setExpandAll(true);
    const done = () => {
      document.body.classList.remove("printing-selections");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    document.body.classList.add("printing-selections");
    setTimeout(() => window.print(), 50);
  }

  const groups = useMemo(() => {
    if (groupBy === "none") return [{ key: "", items: sels }];
    const m = new Map<string, BoardSelection[]>();
    for (const s of sels) {
      const k = (groupBy === "category" ? s.category : s.location) ?? "Unassigned";
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => ({ key, items }));
  }, [sels, groupBy]);

  if (board.loading && !board.data) return <Loading />;
  if (board.error) return <ErrorNote message={board.error} />;

  return (
    <div className="space-y-4">
      {cascade && (
        <div className="reveal rounded-lg px-4 py-3 text-sm" role="status" style={{ background: "var(--ok-soft)", color: "var(--ok)", borderLeft: "3px solid var(--ok)" }}>
          <strong>Cascade applied.</strong> {cascade}
        </div>
      )}

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Selection views">
          {(["card", "list", "hierarchy", "allowances"] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className="btn btn-ghost btn-sm" onClick={() => setView(v)}
              style={view === v ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
              {v === "card" ? "Card View" : v === "list" ? "List" : v === "hierarchy" ? "Hierarchy" : "Allowances"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(view === "card" || view === "list") && (
            <select className="input" style={{ width: 170 }} value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} aria-label="Group by">
              <option value="none">No grouping</option>
              <option value="category">Group by category</option>
              <option value="location">Group by location</option>
            </select>
          )}
          {view === "card" && <Button size="sm" onClick={() => setExpandAll((x) => !x)}>{expandAll ? "Collapse all choices" : "Expand all choices"}</Button>}
          <Button size="sm" onClick={() => setModal({ kind: "lists" })}>Categories &amp; locations</Button>
          <Button size="sm" icon="upload" onClick={() => setModal({ kind: "import" })}>Import</Button>
          <ExportButton<BoardSelection>
            filename="selections"
            rows={sels}
            columns={[
              { key: "title", label: "Title" },
              { key: "category", label: "Category" },
              { key: "location", label: "Location" },
              { key: "allowance_amount", label: "Allowance" },
              { key: "price", label: "Price" },
              { key: "remaining", label: "Remaining" },
              { key: "status", label: "Status" },
              { key: "approval_status", label: "Client approval" },
              { key: "released_at", label: "Released", value: (s) => s.released_at?.slice(0, 10) },
              { key: "due_date", label: "Deadline" },
              { key: "selected", label: "Selected choice", value: (s) => s.choices.find((c) => c.is_selected)?.description },
            ]}
          />
          <Button size="sm" icon="documents" onClick={printAll}>Print all selections</Button>
          <Button size="sm" variant="primary" onClick={() => setModal({ kind: "selection", sel: null })}>New selection</Button>
        </div>
      </div>

      {/* Printed on its own (it sits inside the job page, so the global .print-area rule
          — which only works for a page's top-level block — cannot be used here). */}
      <style>{`@media print {
        body.printing-selections * { visibility: hidden !important; }
        body.printing-selections .sel-print, body.printing-selections .sel-print * { visibility: visible !important; }
        body.printing-selections .sel-print { position: absolute; left: 0; top: 0; width: 100%; }
        body.printing-selections .sel-print .no-print { display: none !important; }
      }`}</style>
      <div className="sel-print space-y-4">
        {sels.length === 0 && view !== "allowances" ? (
          <Card>
            <EmptyState title="No selections on this job yet" hint="Add a selection (e.g. “05.1 - Front Door”) with choices for the client, import a list, or add an option from the catalog." />
          </Card>
        ) : view === "card" ? (
          groups.map((g) => (
            <section key={g.key || "all"} className="space-y-3">
              {g.key && <h3 className="text-sm font-semibold" style={{ color: "var(--fg-muted)" }}>{g.key} ({g.items.length})</h3>}
              {g.items.map((s) => (
                <SelectionCard key={s.id} s={s} expandAll={expandAll} actions={actions(s)}
                  onComments={() => setModal({ kind: "detail", sel: s })}
                  onAddChoice={() => setModal({ kind: "choice", sel: s, choice: null })}
                  onEditChoice={(c) => setModal({ kind: "choice", sel: s, choice: c })}
                  onSelectChoice={(c) => void run(selApi.selectChoice(c.id), `“${c.description}” selected`)}
                  onDeleteChoice={deleteChoice}
                  onVendors={() => setModal({ kind: "vendors", sel: s })} />
              ))}
            </section>
          ))
        ) : view === "list" ? (
          groups.map((g) => (
            <section key={g.key || "all"}>
              {g.key && <h3 className="mb-2 text-sm font-semibold" style={{ color: "var(--fg-muted)" }}>{g.key}</h3>}
              <ListTable rows={g.items} actions={actions} />
            </section>
          ))
        ) : view === "hierarchy" ? (
          <Hierarchy rows={sels} />
        ) : (
          <Allowances rows={sels} allowances={allowances} onNew={() => setModal({ kind: "allowance", a: null })} onEdit={(a) => setModal({ kind: "allowance", a })}
            onAssign={(s, aid) => void run(selApi.update(s.id, { allowance_id: aid || null }), aid ? "Assigned" : "Unassigned")}
            onDelete={(a) => confirm({ title: `Delete allowance ${a.title}?`, tone: "danger", confirmLabel: "Delete", body: <>Its selections become unassigned.</>, onConfirm: () => run(selApi.deleteAllowance(a.id), "Allowance deleted").then(() => undefined) })} />
        )}
      </div>

      <CatalogAdd jobId={jobId} planId={planId} chosen={new Set(sels.map((s) => s.option_id).filter(Boolean) as string[])} onAdded={reload} />

      {modal?.kind === "selection" && (
        <SelectionEditor jobId={jobId} existing={modal.sel} categories={cats.data ?? []} locations={locs.data ?? []} allowances={allowances} costCodes={codes.data ?? []}
          onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
      )}
      {modal?.kind === "choice" && (
        <ChoiceEditor jobId={jobId} selection={modal.sel} existing={modal.choice} vendors={vendorOpts} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
      )}
      {modal?.kind === "vendors" && (
        <VendorsModal selection={sels.find((s) => s.id === modal.sel.id) ?? modal.sel} vendors={vendorOpts} onClose={() => setModal(null)} onChange={reload} />
      )}
      {modal?.kind === "detail" && <SelectionDetail selection={modal.sel} jobId={jobId} onClose={() => { setModal(null); reload(); }} />}
      {modal?.kind === "lists" && (
        <ListsModal categories={cats.data ?? []} locations={locs.data ?? []} onClose={() => { setModal(null); reload(); }} onChange={() => { cats.reload(); locs.reload(); }} />
      )}
      {modal?.kind === "import" && <ImportModal jobId={jobId} onClose={() => setModal(null)} onDone={() => { reload(); cats.reload(); locs.reload(); }} />}
      {modal?.kind === "allowance" && (
        <AllowanceEditor jobId={jobId} existing={modal.a} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
      )}
      {dialog}
    </div>
  );
}

/* ------------------------------------------------------------- card view */

function releaseBadge(s: BoardSelection) {
  return s.released_at ? <Badge tone="brand">Released</Badge> : <Badge tone="neutral">Unreleased</Badge>;
}

function SelectionCard({
  s,
  expandAll,
  actions,
  onComments,
  onAddChoice,
  onEditChoice,
  onSelectChoice,
  onDeleteChoice,
  onVendors,
}: {
  s: BoardSelection;
  expandAll: boolean;
  actions: { label: string; run: () => void; tone?: "danger" }[];
  onComments: () => void;
  onAddChoice: () => void;
  onEditChoice: (c: BoardChoice) => void;
  onSelectChoice: (c: BoardChoice) => void;
  onDeleteChoice: (c: BoardChoice) => void;
  onVendors: () => void;
}) {
  const [open, setOpen] = useState(false);
  const shown = open || expandAll;
  const picked = s.choices.find((c) => c.is_selected);
  const frozen = s.status === "confirmed";
  return (
    <article className="card" data-testid="selection-card" aria-label={s.title}>
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="flex min-w-0 gap-3">
          {picked?.image_ids[0] && (
            <BlobImage load={() => thumbOrFull(picked.image_ids[0])} alt={picked.description} className="h-16 w-16 shrink-0 rounded-md" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h3 className="text-base font-semibold" style={{ color: "var(--brand)" }}>{s.code ? `${s.code} - ` : ""}{s.title}</h3>
              <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{[s.category, s.location].filter(Boolean).join(" | ")}</span>
            </div>
            <div className="mt-1 space-y-0.5 text-sm">
              <div><strong>Price:</strong> <span className="tnum">{money(s.price, 2)}</span>{picked ? ` — ${picked.description}` : ""}</div>
              {s.allowance_amount !== null && (
                <div>
                  <strong>Remaining from Allowance:</strong>{" "}
                  <span className="tnum" style={{ color: Number(s.remaining) < 0 ? "var(--danger)" : undefined }}>{money(s.remaining, 2)}</span> of{" "}
                  <span className="tnum">{money(s.allowance_amount, 2)}</span>
                </div>
              )}
              {s.allowance_title && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>Allowance: {s.allowance_title}</div>}
              <div>
                <button type="button" className="underline-offset-2 hover:underline" onClick={onVendors}>
                  <strong>Installers:</strong> {s.installers?.length ?? 0} selected
                </button>
                {" · "}
                <button type="button" className="underline-offset-2 hover:underline" onClick={onVendors}>
                  <strong>Subs / Vendors:</strong> {s.vendors?.length ?? 0} selected
                </button>
                {(s.vendors ?? []).some((v) => v.price_request_status === "requested") && <span className="ml-1"><Badge tone="warn">Price requested</Badge></span>}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 text-sm">
          <div className="no-print flex items-center gap-1">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onComments}>💬 {s.comments ? `${s.comments} comment${s.comments === 1 ? "" : "s"}` : "Add Comment"}</button>
            <Menu label={<span aria-label={`Actions for ${s.title}`}>⋯</span>} items={actions} />
          </div>
          <div className="flex flex-wrap justify-end gap-1">
            {releaseBadge(s)}
            <StatusBadge status={s.status} />
            {s.approval_status !== "not_submitted" && <StatusBadge status={s.approval_status} />}
          </div>
          <div><strong>Deadline:</strong> {s.due_date ? day(s.due_date) : "N/A"}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2" style={{ borderColor: "var(--border)" }}>
        <button type="button" className="text-sm font-medium" onClick={() => setOpen((x) => !x)} aria-expanded={shown}>
          {shown ? "▾" : "▸"} All Choices ({s.choices.length})
        </button>
        {!frozen && <Button size="sm" variant="primary" className="no-print" onClick={onAddChoice}>Add Choices</Button>}
      </div>
      {shown && (
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
          {s.choices.length === 0 && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No choices yet.</p>}
          {s.choices.map((c) => (
            <div key={c.id} className="rounded-md border p-3 text-sm" style={{ borderColor: c.is_selected ? "var(--brand)" : "var(--border)" }} data-testid="choice-card">
              {c.image_ids[0] ? (
                <BlobImage load={() => thumbOrFull(c.image_ids[0])} alt={c.description} className="mb-2 h-28 w-full rounded" />
              ) : null}
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">{c.description}</span>
                {c.is_selected && <Badge tone="ok">Selected</Badge>}
              </div>
              <div className="tnum">{money(c.price, 2)}{c.builder_cost != null && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}> · cost {money(c.builder_cost, 2)}</span>}</div>
              <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {[c.vendor_name, c.model_sku].filter(Boolean).join(" · ")}
                {c.product_url && (
                  <> · <a href={c.product_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--brand)" }}>Product link</a></>
                )}
              </div>
              {c.details && <p className="mt-1 text-xs">{c.details}</p>}
              {!frozen && (
                <div className="no-print mt-2 flex flex-wrap gap-1">
                  {!c.is_selected && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSelectChoice(c)}>Select</button>}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEditChoice(c)}>Edit</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDeleteChoice(c)}>Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

/* ------------------------------------------------------------- list view */

function ListTable({ rows, actions }: { rows: BoardSelection[]; actions: (s: BoardSelection) => { label: string; run: () => void; tone?: "danger" }[] }) {
  return (
    <Card padded={false}>
      <DataTable
        columns={[
          { key: "t", label: "Selection" },
          { key: "c", label: "Category | Location" },
          { key: "a", label: "Allowance", align: "right" },
          { key: "p", label: "Price", align: "right" },
          { key: "r", label: "Remaining", align: "right" },
          { key: "s", label: "Status" },
          { key: "d", label: "Deadline" },
          { key: "x", label: "", align: "right" },
        ]}
      >
        {rows.map((s) => (
          <tr key={s.id}>
            <td>
              <div className="font-medium">{s.title}</div>
              <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{s.choices.find((c) => c.is_selected)?.description ?? `${s.choices.length} choices`}</div>
            </td>
            <td className="text-sm">{[s.category, s.location].filter(Boolean).join(" | ") || "—"}</td>
            <td className="num">{money(s.allowance_amount, 2)}</td>
            <td className="num">{money(s.price, 2)}</td>
            <td className="num" style={{ color: Number(s.remaining) < 0 ? "var(--danger)" : undefined }}>{s.remaining === null ? "—" : money(s.remaining, 2)}</td>
            <td><div className="flex flex-wrap gap-1">{releaseBadge(s)}<StatusBadge status={s.status} /></div></td>
            <td className="text-sm">{day(s.due_date)}</td>
            <td className="num no-print"><Menu label={<span aria-label={`Actions for ${s.title}`}>⋯</span>} items={actions(s)} /></td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}

/* -------------------------------------------------------- hierarchy view */

function Hierarchy({ rows }: { rows: BoardSelection[] }) {
  const tree = useMemo(() => {
    const m = new Map<string, Map<string, BoardSelection[]>>();
    for (const s of rows) {
      const c = s.category ?? "Uncategorised";
      const l = s.location ?? "No location";
      if (!m.has(c)) m.set(c, new Map());
      const inner = m.get(c)!;
      inner.set(l, [...(inner.get(l) ?? []), s]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);
  return (
    <Card>
      <ul className="space-y-3" aria-label="Selection hierarchy">
        {tree.map(([cat, locs]) => {
          const all = [...locs.values()].flat();
          return (
            <li key={cat}>
              <div className="flex justify-between font-semibold">
                <span>{cat}</span>
                <span className="tnum text-sm">{money(all.reduce((t, s) => t + Number(s.price), 0), 2)}</span>
              </div>
              <ul className="mt-1 space-y-2 border-l pl-4" style={{ borderColor: "var(--border)" }}>
                {[...locs.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([loc, items]) => (
                  <li key={loc}>
                    <div className="text-sm font-medium" style={{ color: "var(--fg-muted)" }}>› {loc}</div>
                    <ul className="ml-3 text-sm">
                      {items.map((s) => (
                        <li key={s.id} className="flex flex-wrap justify-between gap-2 py-0.5">
                          <span>{s.title} <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{s.status}{s.released_at ? " · released" : ""}</span></span>
                          <span className="tnum">{money(s.price, 2)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* -------------------------------------------------------- allowances view */

function Allowances({
  rows,
  allowances,
  onNew,
  onEdit,
  onAssign,
  onDelete,
}: {
  rows: BoardSelection[];
  allowances: AllowanceRow[];
  onNew: () => void;
  onEdit: (a: AllowanceRow) => void;
  onAssign: (s: BoardSelection, allowanceId: string) => void;
  onDelete: (a: AllowanceRow) => void;
}) {
  const unassigned = rows.filter((s) => !s.allowance_id && s.status !== "cancelled");
  const total = allowances.reduce((t, a) => ({ a: t.a + Number(a.amount), p: t.p + Number(a.price) }), { a: 0, p: 0 });
  const assign = (s: BoardSelection) => (
    <select className="input no-print" style={{ width: 200 }} value={s.allowance_id ?? ""} onChange={(e) => onAssign(s, e.target.value)} aria-label={`Allowance for ${s.title}`}>
      <option value="">Unassigned</option>
      {allowances.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
    </select>
  );
  return (
    <div className="space-y-4">
      <div className="no-print flex justify-end"><Button variant="primary" size="sm" onClick={onNew}>New Allowance</Button></div>
      <Card title="Assigned Selections" padded={false}>
        <DataTable
          columns={[
            { key: "t", label: "Allowance / selection" },
            { key: "a", label: "Allowance", align: "right" },
            { key: "p", label: "Price", align: "right" },
            { key: "d", label: "Difference", align: "right" },
            { key: "x", label: "", align: "right" },
          ]}
          empty="No allowances yet. Create one and assign selections to it."
        >
          {allowances.map((a) => (
            <AllowanceRows key={a.id} a={a} sels={rows.filter((s) => s.allowance_id === a.id)} assign={assign} onEdit={() => onEdit(a)} onDelete={() => onDelete(a)} />
          ))}
          {allowances.length > 0 && (
            <tr style={{ borderTop: "2px solid var(--border)" }}>
              <td className="font-semibold">Grand Total</td>
              <td className="num font-semibold">{money(total.a, 2)}</td>
              <td className="num font-semibold">{money(total.p, 2)}</td>
              <td className="num font-semibold" style={{ color: total.a - total.p < 0 ? "var(--danger)" : "var(--ok)" }}>{money(total.a - total.p, 2)}</td>
              <td />
            </tr>
          )}
        </DataTable>
      </Card>
      <Card title={`Unassigned Selections (${unassigned.length})`} padded={false}>
        <DataTable columns={[{ key: "t", label: "Selection" }, { key: "p", label: "Price", align: "right" }, { key: "x", label: "Assign to", align: "right" }]} empty="Every selection is assigned.">
          {unassigned.map((s) => (
            <tr key={s.id}>
              <td>{s.title}</td>
              <td className="num">{money(s.price, 2)}</td>
              <td className="num">{assign(s)}</td>
            </tr>
          ))}
        </DataTable>
      </Card>
    </div>
  );
}

function AllowanceRows({ a, sels, assign, onEdit, onDelete }: { a: AllowanceRow; sels: BoardSelection[]; assign: (s: BoardSelection) => React.ReactNode; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <tr style={{ background: "var(--bg-subtle, transparent)" }}>
        <td className="font-semibold">{a.title} <span className="text-xs font-normal" style={{ color: "var(--fg-subtle)" }}>({a.selections})</span></td>
        <td className="num font-semibold">{money(a.amount, 2)}</td>
        <td className="num">{money(a.price, 2)}</td>
        <td className="num" style={{ color: Number(a.difference) < 0 ? "var(--danger)" : "var(--ok)" }}>{money(a.difference, 2)}</td>
        <td className="num no-print">
          <Menu label={<span aria-label={`Actions for allowance ${a.title}`}>⋯</span>} items={[{ label: "Edit", run: onEdit }, { label: "Delete", run: onDelete, tone: "danger" }]} />
        </td>
      </tr>
      {sels.map((s) => (
        <tr key={s.id}>
          <td className="pl-6 text-sm">{s.title}</td>
          <td />
          <td className="num text-sm">{money(s.price, 2)}</td>
          <td />
          <td className="num">{assign(s)}</td>
        </tr>
      ))}
    </>
  );
}

/* ---------------------------------------------------- catalog option add */

function CatalogAdd({ jobId, planId, chosen, onAdded }: { jobId: string; planId: string | null; chosen: Set<string>; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const options = useAsync(() => (open ? api.listOptions({ plan_id: planId ?? undefined, active: true }) : Promise.resolve([])), [open, planId]);
  const [adding, setAdding] = useState("");
  const [qty, setQty] = useState(1);
  const toast = useToast();
  const picked = (options.data ?? []).find((o) => o.id === adding);
  async function add() {
    try {
      await api.addSelection(jobId, { option_id: adding, quantity: qty });
      toast.success("Option added. Confirm it to apply the cascade.");
      setAdding("");
      setQty(1);
      onAdded();
    } catch (e) {
      toast.error("Could not add the option", errText(e, ""));
    }
  }
  return (
    <Card title="Option catalog" action={<button type="button" className="btn btn-ghost btn-sm no-print" onClick={() => setOpen((x) => !x)}>{open ? "Hide" : "Add from catalog"}</button>}>
      {!open ? (
        <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>Plan options from the catalog snapshot today&apos;s price and cost; nothing moves until you confirm.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <select className="input max-w-md" value={adding} onChange={(e) => { setAdding(e.target.value); setQty(1); }} aria-label="Catalog option">
            <option value="">Choose from the catalog…</option>
            {(options.data ?? []).filter((o) => !chosen.has(o.id)).map((o) => (
              <option key={o.id} value={o.id}>{o.code} — {o.name} ({money(o.price)})</option>
            ))}
          </select>
          {picked && picked.max_quantity > 1 && (
            <input className="input" style={{ width: "6rem" }} type="number" min={1} max={picked.max_quantity} value={qty} aria-label="Quantity"
              onChange={(e) => setQty(Math.max(1, Math.min(picked.max_quantity, Number(e.target.value) || 1)))} />
          )}
          <Button variant="primary" icon="options" onClick={add} disabled={!adding}>Add</Button>
        </div>
      )}
    </Card>
  );
}

/** A choice photo: the thumbnail when one was made, else the full image. */
const thumbOrFull = (id: string) => filesApi.objectUrl(id, "thumb").catch(() => filesApi.objectUrl(id));
