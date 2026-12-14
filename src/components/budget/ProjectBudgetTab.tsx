"use client";

import { Fragment, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, Field, Modal, StatTile } from "@/components/ui";
import { budget } from "@/lib/pkg/pkg_budget";
import type { BudgetLineRow, LineSource, ProjectBudget } from "@/types/pkg/pkg_budget";

import { Grid, INPUT_BG, LINKED_FG, SECTION_ROW, SUBTOTAL_ROW, usd } from "./common";

const SOURCE_LABEL: Record<LineSource, string> = {
  manual: "Typed", scope: "Trade scope total", contingency: "Construction contingency", lot_adds: "Model-only / lot adds",
  fee_gross: "Fee gross", fee_credit: "Fee credit (negative)", percent: "% of sections",
};

/** The project budget by cost code (sections 1-9), linked lines in green, with reconciliation checks. */
export function ProjectBudgetTab({ cid, pb, onChange }: { cid: string; pb: ProjectBudget; onChange: () => void }) {
  const toast = useToast();
  const [view, setView] = useState<"sections" | "codes">("sections");
  const [edit, setEdit] = useState<{ line: BudgetLineRow | null; section_no: number; section: string } | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  if (!pb.sections.length) return <EmptyState title="No project budget yet" hint="Import the budget workbook, or add lines." />;

  const saveAmount = async (ln: BudgetLineRow) => {
    const v = draft[ln.id];
    if (v === undefined) return;
    await budget.updateLine(ln.id, { amount: v === "" ? null : Number(v) });
    setDraft(({ [ln.id]: _, ...rest }) => rest);
    toast.success(`${ln.code} updated`);
    onChange();
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Project total" value={usd(pb.total)} />
        <StatTile label="Construction (onsite)" value={usd(pb.construction_total)} />
        <StatTile label="Fees gross / net" value={`${usd(pb.fees.gross)} / ${usd(pb.fees.net)}`} />
        <StatTile label="Checks" value={pb.checks.every((c) => c.ok) ? "All OK" : `${pb.checks.filter((c) => !c.ok).length} to review`}
          tone={pb.checks.every((c) => c.ok) ? "ok" : "warn"} />
      </div>
      <div className="flex gap-1.5">
        {(["sections", "codes"] as const).map((v) => (
          <button key={v} className="btn btn-ghost btn-sm" onClick={() => setView(v)}
            style={view === v ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
            {v === "sections" ? "Budget by section" : "Cost-code budget"}
          </button>
        ))}
      </div>
      {view === "sections" ? (
        <Card title={`${pb.project_name}${pb.budget_date ? ` — budget date ${pb.budget_date}` : ""}`} padded={false}>
          <Grid maxHeight={720}>
            <thead><tr><th>Cost code</th><th>Description</th><th>Source</th><th className="num">Budget</th><th /></tr></thead>
            <tbody data-testid="project-budget-body">
              {pb.sections.map((s) => (
                <Fragment key={s.section_no + s.section}>
                  <tr><td colSpan={4} style={SECTION_ROW}>{s.section}</td>
                    <td style={SECTION_ROW}><button className="text-xs underline" onClick={() => setEdit({ line: null, section_no: s.section_no, section: s.section })}>+ line</button></td></tr>
                  {s.lines.map((ln) => (
                    <tr key={ln.id}>
                      <td className="font-mono">{ln.code}</td><td>{ln.description}</td>
                      <td>{ln.linked ? <Badge tone="ok">{SOURCE_LABEL[ln.source]}</Badge> : <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>typed</span>}</td>
                      {ln.linked ? (
                        <td className="num" style={LINKED_FG}>{ln.value == null ? "" : usd(ln.value, 2)}</td>
                      ) : (
                        <td className="num" style={INPUT_BG}>
                          <input className="w-32 bg-transparent text-right" type="number" aria-label={`Amount ${ln.code} ${ln.description}`}
                            value={draft[ln.id] ?? (ln.amount ?? "")}
                            onChange={(e) => setDraft({ ...draft, [ln.id]: e.target.value })}
                            onBlur={() => saveAmount(ln)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
                        </td>
                      )}
                      <td><button className="text-xs underline" onClick={() => setEdit({ line: ln, section_no: s.section_no, section: s.section })}>edit</button></td>
                    </tr>
                  ))}
                  <tr style={SUBTOTAL_ROW}><td /><td>{s.section} TOTAL</td><td /><td className="num">{usd(s.total, 2)}</td><td /></tr>
                </Fragment>
              ))}
              <tr style={{ ...SUBTOTAL_ROW, fontSize: "1rem" }}><td /><td>PROJECT TOTAL</td><td /><td className="num" data-testid="project-total">{usd(pb.total, 2)}</td><td /></tr>
            </tbody>
          </Grid>
        </Card>
      ) : (
        <Card title="Budget by cost code (lines sharing a code are combined)" padded={false}>
          <Grid maxHeight={720}>
            <thead><tr><th>Cost code</th><th>Name</th><th>Section</th><th className="num">Lines</th><th className="num">Budget</th></tr></thead>
            <tbody data-testid="cost-code-body">
              {pb.by_cost_code.map((r) => (
                <tr key={r.code}><td className="font-mono">{r.code}</td><td>{r.name}</td><td className="text-xs">{r.section}</td>
                  <td className="num">{r.lines}</td><td className="num" style={r.linked ? LINKED_FG : undefined}>{usd(r.total, 2)}</td></tr>
              ))}
            </tbody>
          </Grid>
        </Card>
      )}
      <Card title="Checks">
        <ul className="space-y-1 text-sm" data-testid="checks">
          {pb.checks.map((c) => (
            <li key={c.name} className="flex items-center gap-2">
              <Badge tone={c.ok ? "ok" : "warn"}>{c.ok ? "OK" : "CHECK"}</Badge>{c.name}: <strong>{typeof c.value === "number" && Math.abs(c.value) > 1 ? usd(c.value, 2) : c.value}</strong>
              {c.detail && c.detail.length > 0 && <span className="text-xs">({c.detail.join(", ")})</span>}
            </li>
          ))}
        </ul>
      </Card>
      {edit && <LineModal cid={cid} pb={pb} {...edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChange(); }} />}
    </div>
  );
}

function LineModal({ cid, pb, line, section_no, section, onClose, onSaved }: {
  cid: string; pb: ProjectBudget; line: BudgetLineRow | null; section_no: number; section: string; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const ref = (line?.source_ref ?? {}) as { scopes?: string[]; fees?: string[]; pct?: number; of_sections?: number[]; sign?: number };
  const [code, setCode] = useState(line?.code ?? "");
  const [desc, setDesc] = useState(line?.description ?? "");
  const [source, setSource] = useState<LineSource>(line?.source ?? "manual");
  const [amount, setAmount] = useState(line?.amount != null ? String(line.amount) : "");
  const [scopes, setScopes] = useState<string[]>(ref.scopes ?? []);
  const [fees, setFees] = useState<string[]>(ref.fees ?? []);
  const [pctv, setPct] = useState(ref.pct != null ? String(ref.pct) : "5");
  const [ofs, setOfs] = useState((ref.of_sections ?? [section_no]).join(","));
  const save = async () => {
    let source_ref: Record<string, unknown> | null = null;
    if (source === "scope") source_ref = { scopes };
    if (source === "fee_gross") source_ref = { fees };
    if (source === "fee_credit") source_ref = { fees, sign: -1 };
    if (source === "percent") source_ref = { pct: Number(pctv), of_sections: ofs.split(",").map((x) => Number(x.trim())).filter((x) => !Number.isNaN(x)) };
    const body = { section_no, section, code: code || null, description: desc, source, source_ref,
      amount: source === "manual" && amount !== "" ? Number(amount) : null };
    try {
      if (line) await budget.updateLine(line.id, body); else await budget.createLine(cid, body);
      toast.success("Line saved");
      onSaved();
    } catch (e) {
      toast.error("Could not save line", e instanceof Error ? e.message : undefined);
    }
  };
  const remove = async () => { if (line) { await budget.deleteLine(line.id); onSaved(); } };
  const multi = (vals: string[], set: (v: string[]) => void, opts: { v: string; l: string }[]) => (
    <select multiple className="input" style={{ height: 160 }} value={vals} onChange={(e) => set([...e.target.selectedOptions].map((o) => o.value))}>
      {opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
    </select>
  );
  return (
    <Modal open title={line ? `Edit ${line.code ?? ""} ${line.description}` : `New line — ${section}`} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Field label="Cost code"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Line cost code" /></Field>
          <div className="col-span-2"><Field label="Description"><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} aria-label="Line description" /></Field></div>
        </div>
        <Field label="Amount comes from">
          <select className="input" value={source} onChange={(e) => setSource(e.target.value as LineSource)} aria-label="Line source">
            {Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {source === "manual" && <Field label="Amount"><input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Line amount" /></Field>}
        {source === "scope" && <Field label="Trade scopes (sum)">{multi(scopes, setScopes, pb.scopes.map((s) => ({ v: s.code, l: `${s.code} ${s.name}` })))}</Field>}
        {(source === "fee_gross" || source === "fee_credit") && <Field label="Fees">{multi(fees, setFees, pb.fee_items.map((f) => ({ v: f.id, l: f.name })))}</Field>}
        {source === "percent" && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Percent"><input className="input" type="number" value={pctv} onChange={(e) => setPct(e.target.value)} aria-label="Line percent" /></Field>
            <Field label="Of section numbers" hint="comma-separated, e.g. 4"><input className="input" value={ofs} onChange={(e) => setOfs(e.target.value)} /></Field>
          </div>
        )}
        <div className="flex justify-between gap-2">
          {line ? <Button variant="danger" onClick={remove}>Delete</Button> : <span />}
          <div className="flex gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!desc.trim()} onClick={save}>Save line</Button></div>
        </div>
      </div>
    </Modal>
  );
}
