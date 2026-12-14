"use client";

/**
 * The builder's proposal worksheet (SAL-04): lines with cost code, cost type, builder
 * cost, markup, client price, margin, profit and internal notes; grouped by the
 * company's default grouping (custom group / cost code / cost type / none); columns
 * from the company's worksheet settings. Proposal templates apply / save-as here.
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, DataTable, ErrorNote, Field, Modal, money, titleCase } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { COST_TYPES, salesProposalsApi, type SalesProposal } from "@/lib/pkg/pkg_sales";
import type { ProposalItem } from "@/types/api";
import type { ProposalItemExtras, SalesSettings, WorksheetColumn } from "@/types/pkg/pkg_sales";

type Line = ProposalItem & ProposalItemExtras;

const COL_LABEL: Record<WorksheetColumn, string> = {
  description: "Description",
  quantity: "Qty",
  unit: "Unit",
  unit_cost: "Unit cost",
  cost_type: "Cost type",
  builder_cost: "Builder cost",
  markup: "Markup",
  client_price: "Client price",
  margin: "Margin",
  profit: "Profit",
  internal_notes: "Internal notes",
  cost_code: "Cost code",
};
const NUMERIC = new Set<WorksheetColumn>(["quantity", "unit_cost", "builder_cost", "markup", "client_price", "margin", "profit"]);

const blank = { description: "", group_name: "General", unit: "", quantity: "1", unit_cost: "", markup_percent: "", cost_code_id: "", cost_type: "", internal_notes: "" };

export function ProposalWorksheet({
  proposal,
  settings,
  locked,
  onChange,
}: {
  proposal: SalesProposal;
  settings: SalesSettings | null;
  locked: boolean;
  onChange: () => void;
}) {
  const toast = useToast();
  const codes = useAsync(() => api.listCostCodes(), []);
  const templates = useAsync(() => salesProposalsApi.templates(), []);
  const codeName = useMemo(() => new Map((codes.data ?? []).map((c) => [c.id, `${c.code} ${c.name}`])), [codes.data]);
  const columns: WorksheetColumn[] = (settings?.worksheet_columns?.length ? settings.worksheet_columns : (Object.keys(COL_LABEL) as WorksheetColumn[])).filter(
    (c) => c !== "description",
  );
  const grouping = settings?.worksheet_grouping ?? "custom";
  const [editing, setEditing] = useState<Line | "new" | null>(null);

  const groups = useMemo(() => {
    const key = (l: Line) =>
      grouping === "none"
        ? "All items"
        : grouping === "cost_code"
          ? (l.cost_code_id && codeName.get(l.cost_code_id)) || "No cost code"
          : grouping === "cost_type"
            ? (l.cost_type ? titleCase(l.cost_type) : "No cost type")
            : l.group_name;
    const m = new Map<string, Line[]>();
    for (const l of proposal.items as Line[]) m.set(key(l), [...(m.get(key(l)) ?? []), l]);
    return [...m.entries()];
  }, [proposal.items, grouping, codeName]);

  const cell = (l: Line, c: WorksheetColumn) => {
    switch (c) {
      case "quantity":
        return Number(l.quantity);
      case "unit":
        return l.unit ?? "";
      case "unit_cost":
        return money(l.unit_cost, 2);
      case "cost_type":
        return l.cost_type ? titleCase(l.cost_type) : "—";
      case "builder_cost":
        return money(l.extended_cost, 2);
      case "markup":
        return `${Number(l.markup_percent)}%`;
      case "client_price":
        return money(l.extended_price, 2);
      case "margin":
        return `${Number(l.margin_percent).toFixed(1)}%`;
      case "profit":
        return money(l.profit, 2);
      case "internal_notes":
        return <span className="text-xs" style={{ color: "var(--fg-muted)" }}>{l.internal_notes ?? ""}</span>;
      case "cost_code":
        return l.cost_code_id ? codeName.get(l.cost_code_id) ?? "—" : "—";
      default:
        return "";
    }
  };

  async function applyTemplate(templateId: string) {
    try {
      await salesProposalsApi.applyTemplate(proposal.id, templateId);
      toast.success("Template applied");
      onChange();
    } catch (e) {
      toast.error("Could not apply template", e instanceof Error ? e.message : undefined);
    }
  }
  async function saveAsTemplate() {
    const name = window.prompt("Save these line items as a template named:");
    if (!name?.trim()) return;
    try {
      await salesProposalsApi.saveAsTemplate(proposal.id, { name: name.trim() });
      toast.success("Saved as template");
      templates.reload();
    } catch (e) {
      toast.error("Could not save template", e instanceof Error ? e.message : undefined);
    }
  }
  async function remove(l: Line) {
    try {
      await salesProposalsApi.removeItem(l.id);
      onChange();
    } catch (e) {
      toast.error("Could not remove", e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <Card
      title="Worksheet"
      padded={false}
      action={
        !locked ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input input-inline max-w-[14rem]"
              value=""
              aria-label="Apply a proposal template"
              onChange={(e) => {
                if (e.target.value) void applyTemplate(e.target.value);
                e.target.value = "";
              }}
            >
              <option value="">Apply a template…</option>
              {(templates.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({money(t.total)})
                </option>
              ))}
            </select>
            <Button size="sm" variant="ghost" disabled={!proposal.items.length} onClick={saveAsTemplate}>
              Save as template
            </Button>
            <Button size="sm" variant="primary" onClick={() => setEditing("new")}>
              Add line
            </Button>
          </div>
        ) : undefined
      }
    >
      <DataTable
        columns={[
          { key: "description", label: "Item" },
          ...columns.map((c) => ({ key: c, label: COL_LABEL[c], align: NUMERIC.has(c) ? ("right" as const) : undefined })),
          { key: "x", label: "" },
        ]}
        empty="No line items yet — add one, apply a template, or the flat amount is used."
      >
        {groups.flatMap(([g, lines]) => [
          groups.length > 1 || grouping !== "none" ? (
            <tr key={`g-${g}`}>
              <td colSpan={columns.length + 2} className="text-xs font-semibold uppercase tracking-wider" style={{ background: "var(--surface-2)", color: "var(--fg-muted)" }}>
                {g} · {money(lines.reduce((s, l) => s + Number(l.extended_price), 0), 2)}
              </td>
            </tr>
          ) : null,
          ...lines.map((l) => (
            <tr key={l.id}>
              <td>
                <div className="font-medium">{l.description}</div>
                {grouping !== "custom" && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l.group_name}</div>}
              </td>
              {columns.map((c) => (
                <td key={c} className={NUMERIC.has(c) ? "num tnum" : "text-sm"}>
                  {cell(l, c)}
                </td>
              ))}
              <td className="num">
                {!locked && (
                  <div className="flex justify-end gap-1">
                    <button className="btn btn-sm btn-ghost" onClick={() => setEditing(l)} aria-label={`Edit ${l.description}`}>
                      Edit
                    </button>
                    <button className="btn btn-sm btn-ghost" onClick={() => remove(l)} aria-label={`Remove ${l.description}`}>
                      ×
                    </button>
                  </div>
                )}
              </td>
            </tr>
          )),
        ])}
      </DataTable>
      <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t px-5 py-3 text-sm" style={{ borderColor: "var(--border)" }}>
        <span>
          Builder cost <strong className="tnum">{money(proposal.total_cost, 2)}</strong>
        </span>
        <span>
          Profit <strong className="tnum">{money(proposal.total_profit, 2)}</strong>
        </span>
        <span>
          Margin <strong className="tnum">{Number(proposal.margin_percent).toFixed(1)}%</strong>
        </span>
        <span>
          Client price <strong className="tnum" data-testid="worksheet-total">{money(proposal.total, 2)}</strong>
        </span>
      </div>
      {editing && (
        <LineModal
          proposalId={proposal.id}
          line={editing === "new" ? null : editing}
          codes={codes.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChange();
          }}
        />
      )}
    </Card>
  );
}

function LineModal({
  proposalId,
  line,
  codes,
  onClose,
  onSaved,
}: {
  proposalId: string;
  line: Line | null;
  codes: { id: string; code: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState(
    line
      ? {
          description: line.description,
          group_name: line.group_name,
          unit: line.unit ?? "",
          quantity: String(Number(line.quantity)),
          unit_cost: String(Number(line.unit_cost)),
          markup_percent: String(Number(line.markup_percent)),
          cost_code_id: line.cost_code_id ?? "",
          cost_type: line.cost_type ?? "",
          internal_notes: line.internal_notes ?? "",
        }
      : blank,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const cost = (Number(f.unit_cost) || 0) * (Number(f.quantity) || 0);
  const price = cost * (1 + (Number(f.markup_percent) || 0) / 100);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.description.trim()) return setError("A description is required.");
    setBusy(true);
    setError(null);
    const body = {
      description: f.description.trim(),
      group_name: f.group_name.trim() || "General",
      unit: f.unit || null,
      quantity: Number(f.quantity) || 0,
      unit_cost: Number(f.unit_cost) || 0,
      markup_percent: Number(f.markup_percent) || 0,
      cost_code_id: f.cost_code_id || null,
      cost_type: f.cost_type || null,
      internal_notes: f.internal_notes || null,
    };
    try {
      if (line) await salesProposalsApi.updateItem(line.id, body);
      else await salesProposalsApi.addItem(proposalId, body);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the line");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={line ? "Edit line" : "Add line"} onClose={onClose}>
      <form onSubmit={save} className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        <Field label="Description">
          <input className="input" value={f.description} onChange={set("description")} required aria-label="Line description" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Group">
            <input className="input" value={f.group_name} onChange={set("group_name")} />
          </Field>
          <Field label="Cost code">
            <select className="input" value={f.cost_code_id} onChange={set("cost_code_id")} aria-label="Cost code">
              <option value="">None</option>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cost type">
            <select className="input" value={f.cost_type} onChange={set("cost_type")} aria-label="Cost type">
              <option value="">None</option>
              {COST_TYPES.map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit">
            <input className="input" value={f.unit} onChange={set("unit")} placeholder="ea, sq ft, hr" />
          </Field>
          <Field label="Quantity">
            <input className="input" type="number" step="any" min={0} value={f.quantity} onChange={set("quantity")} aria-label="Quantity" />
          </Field>
          <Field label="Unit cost ($)">
            <input className="input" type="number" step="any" min={0} value={f.unit_cost} onChange={set("unit_cost")} aria-label="Unit cost" />
          </Field>
          <Field label="Markup %">
            <input className="input" type="number" step="any" min={0} value={f.markup_percent} onChange={set("markup_percent")} aria-label="Markup percent" />
          </Field>
          <div className="text-sm">
            <div style={{ color: "var(--fg-subtle)" }}>Builder cost / client price</div>
            <div className="tnum mt-1 font-medium">
              {money(cost, 2)} / {money(price, 2)}
            </div>
          </div>
        </div>
        <Field label="Internal notes" hint="Builder only — never shown to the client.">
          <textarea className="input" rows={2} value={f.internal_notes} onChange={set("internal_notes")} aria-label="Internal notes" />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save line"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
