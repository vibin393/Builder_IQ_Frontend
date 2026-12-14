"use client";

/**
 * #69 Company Setup > Sales > Company Questions (survey-style: text / choice / yes-no / number,
 * options, required, active, order) and the per-lead answer panel (`LeadSetupPanel`) that the
 * lead page embeds: `<LeadSetupPanel leadId={lead.id} />`.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { LeadAnswers, QType, Question } from "@/types/pkg/pkg_setupplus";

const err = (e: unknown) => (e instanceof Error ? e.message : undefined);
const TYPES: [QType, string][] = [["text", "Text"], ["choice", "Choice (pick one)"], ["yes_no", "Yes / No"], ["number", "Number"]];

export function QuestionsAdmin() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const list = useAsync(() => setupApi.questions(), []);
  const [editing, setEditing] = useState<Question | "new" | null>(null);
  const rows = list.data ?? [];
  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error("Not saved", err(e));
    }
  }
  function move(i: number, d: -1 | 1) {
    const ids = rows.map((r) => r.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(setupApi.reorderQuestions(ids), "Order saved");
  }
  return (
    <div data-testid="questions-admin">
      <Card title="Company questions" padded={false}
        action={<Button size="sm" variant="primary" onClick={() => setEditing("new")}>Add question</Button>}>
        {list.loading ? <Loading /> : list.error ? <div className="p-4"><ErrorNote message={list.error} /></div> : (
          <div className="overflow-x-auto">
            <DataTable columns={[{ key: "o", label: "Order" }, { key: "q", label: "Question" }, { key: "t", label: "Type" },
              { key: "r", label: "Required" }, { key: "s", label: "Status" }, { key: "n", label: "Answers", align: "right" }, { key: "a", label: "", align: "right" }]}
              empty="No company questions yet. Add the questions your sales team asks every prospect.">
              {rows.map((q, i) => (
                <tr key={q.id} data-testid="question-row" style={q.is_active ? undefined : { opacity: 0.6 }}>
                  <td className="whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
                  </td>
                  <td className="min-w-0">
                    <div className="font-medium">{q.question}</div>
                    {q.qtype === "choice" && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{q.options.join(" · ")}</div>}
                  </td>
                  <td>{TYPES.find((t) => t[0] === q.qtype)?.[1]}</td>
                  <td>{q.is_required ? <Badge tone="warn">Required</Badge> : "—"}</td>
                  <td>{q.is_active ? <Badge tone="ok">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}</td>
                  <td className="num">{q.answers}</td>
                  <td className="num whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(q)}>Edit</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => run(setupApi.patchQuestion(q.id, { is_active: !q.is_active }), "Saved")}>
                      {q.is_active ? "Deactivate" : "Activate"}
                    </button>
                    <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                      title: "Delete this question?", tone: "danger", confirmLabel: "Delete",
                      body: "A question that leads have answered cannot be deleted; deactivate it instead.",
                      onConfirm: () => run(setupApi.deleteQuestion(q.id), "Deleted"),
                    })}>Delete</button>
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
      {editing && <QuestionDialog q={editing === "new" ? null : editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); list.reload(); }} />}
      {dialog}
    </div>
  );
}

function QuestionDialog({ q, onClose, onDone }: { q: Question | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    question: q?.question ?? "", qtype: (q?.qtype ?? "text") as QType, options: (q?.options ?? []).join("\n"),
    help_text: q?.help_text ?? "", is_required: q?.is_required ?? false, is_active: q?.is_active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setError(null);
    const body = { ...f, help_text: f.help_text || null, options: f.qtype === "choice" ? f.options.split("\n").map((s) => s.trim()).filter(Boolean) : null };
    try {
      if (q) await setupApi.patchQuestion(q.id, body);
      else await setupApi.addQuestion(body);
      toast.success("Question saved");
      onDone();
    } catch (e) {
      setError(err(e) ?? "Could not save");
      throw e;
    }
  }
  return (
    <Modal open title={q ? "Edit question" : "Add a company question"} onClose={onClose}>
      <div className="space-y-3" data-testid="question-dialog">
        <Field label="Question"><input className="input" name="question" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} maxLength={500} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><Field label="Answer type">
            <select className="input" name="qtype" value={f.qtype} onChange={(e) => setF({ ...f, qtype: e.target.value as QType })}>
              {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field></div>
          <div className="flex min-w-0 items-end gap-4 pb-2 text-sm">
            <label className="flex items-center gap-1.5"><input type="checkbox" name="is_required" checked={f.is_required} onChange={(e) => setF({ ...f, is_required: e.target.checked })} /> Required</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> Active</label>
          </div>
        </div>
        {f.qtype === "choice" && (
          <Field label="Options" hint="One per line, at least two.">
            <textarea className="input" name="options" rows={4} value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} />
          </Field>
        )}
        <Field label="Help text (optional)"><input className="input" value={f.help_text} onChange={(e) => setF({ ...f, help_text: e.target.value })} maxLength={300} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" onClick={save} loadingText="Saving…">Save</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Lead sub-panel: salutation + company-question answers for one lead. */
export function LeadSetupPanel({ leadId }: { leadId: string }) {
  const toast = useToast();
  const data = useAsync(() => setupApi.leadAnswers(leadId), [leadId]);
  const sal = useAsync(() => setupApi.salutations(true), []);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [salutation, setSalutation] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    const d = data.data;
    if (!d) return;
    setVals(Object.fromEntries(d.questions.map((q) => [q.id, q.value ?? ""])));
    setSalutation(d.salutation ?? "");
  }, [data.data]);

  async function save() {
    const errs: Record<string, string> = {};
    for (const q of data.data?.questions ?? []) {
      const v = (vals[q.id] ?? "").trim();
      if (!v) {
        if (q.is_required && q.is_active) errs[q.id] = "An answer is required.";
      } else if (q.qtype === "number" && Number.isNaN(Number(v.replaceAll(",", "")))) errs[q.id] = "Enter a number.";
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error("Some answers need attention");
      return;
    }
    try {
      const d: LeadAnswers = await setupApi.saveLeadAnswers(leadId, Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, v || null])), salutation || null);
      setVals(Object.fromEntries(d.questions.map((q) => [q.id, q.value ?? ""])));
      toast.success("Answers saved");
    } catch (e) {
      toast.error("Not saved", err(e));
      throw e;
    }
  }

  if (data.loading) return <Loading />;
  if (!data.data) return <ErrorNote message={data.error ?? "Not found"} />;
  const d = data.data;
  return (
    <Card title={`Sales questions — ${d.lead_name}`} action={<Button size="sm" variant="primary" onClick={save} loadingText="Saving…">Save answers</Button>}>
      <div className="space-y-4" data-testid="lead-setup-panel">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><Field label="Salutation">
            <select className="input" name="lead_salutation" value={salutation} onChange={(e) => setSalutation(e.target.value)}>
              <option value="">—</option>
              {(sal.data ?? []).map((s) => <option key={s.id} value={s.label}>{s.label}</option>)}
            </select>
          </Field></div>
        </div>
        {d.questions.length === 0 && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No company questions set up yet (Company setup › Sales).</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {d.questions.map((q) => (
            <div key={q.id} className="min-w-0" data-testid="answer-field">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">
                  {q.question}{q.is_required && q.is_active ? <span style={{ color: "var(--danger)" }}> *</span> : null}
                  {!q.is_active && <span className="ml-1 text-xs" style={{ color: "var(--fg-subtle)" }}>(inactive)</span>}
                </span>
                {q.qtype === "choice" ? (
                  <select className="input" value={vals[q.id] ?? ""} onChange={(e) => setVals({ ...vals, [q.id]: e.target.value })}>
                    <option value="">—</option>
                    {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : q.qtype === "yes_no" ? (
                  <select className="input" value={vals[q.id] ?? ""} onChange={(e) => setVals({ ...vals, [q.id]: e.target.value })}>
                    <option value="">—</option><option value="yes">Yes</option><option value="no">No</option>
                  </select>
                ) : (
                  <input className="input" inputMode={q.qtype === "number" ? "decimal" : undefined} value={vals[q.id] ?? ""}
                    onChange={(e) => setVals({ ...vals, [q.id]: e.target.value })} />
                )}
                {q.help_text && <span className="mt-1 block text-xs" style={{ color: "var(--fg-subtle)" }}>{q.help_text}</span>}
                {errors[q.id] && <span className="mt-1 block text-xs" style={{ color: "var(--danger)" }}>{errors[q.id]}</span>}
              </label>
            </div>
          ))}
        </div>
        <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Types: {d.questions.map((q) => titleCase(q.qtype)).filter((v, i, a) => a.indexOf(v) === i).join(", ") || "—"}</p>
      </div>
    </Card>
  );
}
