"use client";

/**
 * MSG-06 survey builder: the question library (add, import from CSV, print) and survey
 * templates built from it, plus the grouped (per-question) results view.
 */

import { useRef, useState } from "react";

import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { QType, SurveyQuestionDef, SurveyTemplate } from "@/types/pkg/pkg_platform";

export const QTYPE_LABEL: Record<QType, string> = {
  rating: "Rating (1–5)",
  nps: "Recommend score (0–10)",
  text: "Written answer",
  choice: "Multiple choice",
  yes_no: "Yes / No",
};

type Draft = { text: string; qtype: QType; options: string; required: boolean };
const NEW_Q: Draft = { text: "", qtype: "rating", options: "", required: false };

function QuestionEditor({ value, onChange }: { value: Draft; onChange: (d: Draft) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
      <input className="input" aria-label="Question text" placeholder="Question" value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} />
      <select className="input" aria-label="Question type" value={value.qtype} onChange={(e) => onChange({ ...value, qtype: e.target.value as QType })}>
        {(Object.keys(QTYPE_LABEL) as QType[]).map((t) => <option key={t} value={t}>{QTYPE_LABEL[t]}</option>)}
      </select>
      {value.qtype === "choice" && (
        <input className="input sm:col-span-2" aria-label="Choices" placeholder="Choices, separated by |   e.g. Design | Build | Team" value={value.options} onChange={(e) => onChange({ ...value, options: e.target.value })} />
      )}
    </div>
  );
}

const toOpts = (s: string) => s.split("|").map((x) => x.trim()).filter(Boolean);

export function QuestionLibrary() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const qs = useAsync(() => platformApi.surveyQuestions(), []);
  const [draft, setDraft] = useState<Draft & { category: string }>({ ...NEW_Q, category: "" });
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function add() {
    if (!draft.text.trim()) return;
    setBusy(true);
    try {
      await platformApi.createSurveyQuestion({ text: draft.text.trim(), qtype: draft.qtype, options: draft.qtype === "choice" ? toOpts(draft.options) : null, category: draft.category || null });
      setDraft({ ...NEW_Q, category: draft.category });
      qs.reload();
    } catch (e) { toast.error("Could not add question", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  async function importCsv(f: File | undefined) {
    if (!f) return;
    try {
      const r = await platformApi.importSurveyQuestions(f);
      toast.success(`Imported ${r.created} question${r.created === 1 ? "" : "s"}`, r.errors.length ? `${r.errors.length} row(s) skipped: ${r.errors[0]}` : undefined);
      qs.reload();
    } catch (e) { toast.error("Import failed", e instanceof Error ? e.message : undefined); }
    finally { if (file.current) file.current.value = ""; }
  }

  const rows = qs.data ?? [];
  return (
    <div className="print-area">
      <Card title="Question library" action={
        <div className="no-print flex flex-wrap gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => file.current?.click()}>Import CSV</button>
          <input ref={file} type="file" accept=".csv,text/csv" className="hidden" aria-label="Import questions CSV" onChange={(e) => importCsv(e.target.files?.[0])} />
          <ExportButton filename="survey-questions" rows={rows} columns={[{ key: "text", label: "question" }, { key: "qtype", label: "type" }, { key: "options", label: "options", value: (r: SurveyQuestionDef) => (r.options ?? []).join("|") }, { key: "category", label: "category" }]} />
          <button className="btn btn-ghost btn-sm" onClick={() => window.print()}>Print questions</button>
        </div>
      }>
        <div className="no-print mb-4 space-y-2 rounded-lg p-3" style={{ background: "var(--neutral-soft)" }}>
          <QuestionEditor value={draft} onChange={(d) => setDraft({ ...draft, ...d })} />
          <div className="flex flex-wrap gap-2">
            <input className="input sm:w-56" aria-label="Category" placeholder="Category (optional)" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
            <button className="btn btn-primary" disabled={busy || !draft.text.trim()} onClick={add}>Add question</button>
          </div>
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>CSV import columns: question, type (rating | nps | text | choice | yes_no), options (a|b|c), category.</p>
        </div>
        {qs.loading && !qs.data ? <Loading /> : qs.error ? <ErrorNote message={qs.error} /> : rows.length === 0 ? (
          <EmptyState title="No questions yet" hint="Build a library of questions to reuse across surveys." />
        ) : (
          <ol className="space-y-2">
            {rows.map((q, i) => (
              <li key={q.id} className="flex flex-wrap items-start gap-2" style={{ borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
                <span className="text-sm">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{q.text}</p>
                  <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {QTYPE_LABEL[q.qtype]}{q.options?.length ? ` — ${q.options.join(" / ")}` : ""}{q.category ? ` · ${q.category}` : ""}
                  </p>
                </div>
                <button className="no-print btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                  title: "Delete this question?", body: "Surveys already built keep their own copy.", confirmLabel: "Delete", tone: "danger",
                  onConfirm: async () => { await platformApi.deleteSurveyQuestion(q.id); qs.reload(); },
                })}>Delete</button>
              </li>
            ))}
          </ol>
        )}
      </Card>
      {dialog}
    </div>
  );
}

type TplDraft = { id: string | null; name: string; description: string; questions: (Draft & { key: string; id?: string })[] };

export function SurveyTemplates() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const tpls = useAsync(() => platformApi.surveyTemplates(), []);
  const library = useAsync(() => platformApi.surveyQuestions(), []);
  const [edit, setEdit] = useState<TplDraft | null>(null);
  const [busy, setBusy] = useState(false);

  const k = () => Math.random().toString(36).slice(2);
  function startNew() { setEdit({ id: null, name: "", description: "", questions: [{ ...NEW_Q, qtype: "nps", text: "How likely are you to recommend us to a friend?", required: true, key: k() }] }); }
  function startEdit(t: SurveyTemplate) {
    setEdit({ id: t.id, name: t.name, description: t.description ?? "", questions: t.questions.map((q) => ({ id: q.id, key: k(), text: q.text, qtype: q.qtype, options: (q.options ?? []).join(" | "), required: !!q.required })) });
  }

  async function save() {
    if (!edit) return;
    const questions = edit.questions.filter((q) => q.text.trim()).map((q) => ({ id: q.id, text: q.text.trim(), qtype: q.qtype, options: q.qtype === "choice" ? toOpts(q.options) : null, required: q.required }));
    if (!edit.name.trim() || !questions.length) { toast.error("Give the survey a name and at least one question."); return; }
    setBusy(true);
    try {
      if (edit.id) await platformApi.updateSurveyTemplate(edit.id, { name: edit.name.trim(), description: edit.description || null, questions });
      else await platformApi.createSurveyTemplate({ name: edit.name.trim(), description: edit.description || null, questions });
      toast.success("Survey saved");
      setEdit(null);
      tpls.reload();
    } catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  const setQ = (i: number, d: Partial<TplDraft["questions"][number]>) => edit && setEdit({ ...edit, questions: edit.questions.map((q, j) => (j === i ? { ...q, ...d } : q)) });
  const move = (i: number, dir: -1 | 1) => {
    if (!edit) return;
    const qs = [...edit.questions];
    const j = i + dir;
    if (j < 0 || j >= qs.length) return;
    [qs[i], qs[j]] = [qs[j], qs[i]];
    setEdit({ ...edit, questions: qs });
  };

  return (
    <>
      <Card title="Custom surveys" action={<button className="btn btn-primary btn-sm" onClick={startNew}>New survey</button>}>
        {tpls.loading && !tpls.data ? <Loading /> : tpls.error ? <ErrorNote message={tpls.error} /> : (tpls.data ?? []).length === 0 ? (
          <EmptyState title="No custom surveys" hint="Build a survey from your own questions, then send it to a client from the Individual tab." />
        ) : (
          <ul>
            {(tpls.data ?? []).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-2" style={{ borderBottom: "1px solid var(--border)" }}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t.name}</p>
                  <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>{t.questions.length} questions · sent {t.sent} · {t.responses} answered</p>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => startEdit(t)}>Edit</button>
                <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                  title: `Delete "${t.name}"?`, body: "Surveys already sent keep their questions and answers.", confirmLabel: "Delete", tone: "danger",
                  onConfirm: async () => { await platformApi.deleteSurveyTemplate(t.id); tpls.reload(); },
                })}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Modal open={edit !== null} title={edit?.id ? "Edit survey" : "New survey"} onClose={() => setEdit(null)}>
        {edit && (
          <div className="space-y-3">
            <Field label="Survey name"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Intro (optional)"><textarea className="input" rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <div className="max-h-[40vh] space-y-3 overflow-auto">
              {edit.questions.map((q, i) => (
                <div key={q.key} className="rounded-lg p-3" style={{ border: "1px solid var(--border)" }}>
                  <QuestionEditor value={q} onChange={(d) => setQ(i, d)} />
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })} /> Required</label>
                    <span className="flex-1" />
                    <button className="btn btn-ghost btn-sm" aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
                    <button className="btn btn-ghost btn-sm" aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
                    <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => setEdit({ ...edit, questions: edit.questions.filter((_, j) => j !== i) })}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...edit, questions: [...edit.questions, { ...NEW_Q, key: k() }] })}>Add question</button>
              <select className="input w-auto text-sm" aria-label="Add from library" value="" onChange={(e) => {
                const q = (library.data ?? []).find((x) => x.id === e.target.value);
                if (q) setEdit({ ...edit, questions: [...edit.questions, { key: k(), text: q.text, qtype: q.qtype, options: (q.options ?? []).join(" | "), required: false }] });
              }}>
                <option value="">Add from library…</option>
                {(library.data ?? []).map((q) => <option key={q.id} value={q.id}>{q.text}</option>)}
              </select>
            </div>
          </div>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>Save survey</button>
        </div>
      </Modal>
      {dialog}
    </>
  );
}

function Bar({ label, n, total }: { label: string; n: number; total: number }) {
  const pct = total ? Math.round((n / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-20 shrink-0 truncate">{label}</span>
      <div className="h-2 flex-1 rounded-full" style={{ background: "var(--neutral-soft)" }}>
        <div className="h-2 rounded-full" style={{ width: `${pct}%`, background: "var(--brand)" }} />
      </div>
      <span className="tnum w-14 shrink-0 text-right text-xs" style={{ color: "var(--fg-muted)" }}>{n} · {pct}%</span>
    </div>
  );
}

export function SurveyGrouped() {
  const tpls = useAsync(() => platformApi.surveyTemplates(), []);
  const [tpl, setTpl] = useState("");
  const data = useAsync(() => platformApi.groupedSurvey(tpl || undefined), [tpl]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-full sm:w-80" aria-label="Survey" value={tpl} onChange={(e) => setTpl(e.target.value)}>
          <option value="">Standard satisfaction survey</option>
          {(tpls.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {data.data && <Badge tone="brand">{data.data.responses} responses</Badge>}
      </div>
      {data.loading && !data.data ? <Loading /> : data.error ? <ErrorNote message={data.error} /> : (
        <div className="fill-last grid gap-4 md:grid-cols-2">
          {(data.data?.questions ?? []).map((q) => (
            <Card key={q.id} title={q.text}>
              <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>{titleCase(q.qtype)} · {q.responses} answers</p>
              {(q.qtype === "rating" || q.qtype === "nps") && (
                <>
                  <p className="tnum text-2xl font-semibold">{q.qtype === "nps" ? (q.nps ?? "—") : (q.average ?? "—")}<span className="ml-1 text-sm font-normal" style={{ color: "var(--fg-subtle)" }}>{q.qtype === "nps" ? "NPS" : "avg / 5"}</span></p>
                  <div className="mt-2 space-y-1">{Object.entries(q.distribution ?? {}).map(([k2, n]) => <Bar key={k2} label={k2} n={n} total={q.responses} />)}</div>
                </>
              )}
              {(q.qtype === "choice" || q.qtype === "yes_no") && (
                <div className="space-y-1">{Object.entries(q.counts ?? {}).map(([k2, n]) => <Bar key={k2} label={titleCase(k2)} n={n} total={q.responses} />)}</div>
              )}
              {q.qtype === "text" && (
                (q.answers ?? []).length ? <ul className="max-h-48 space-y-1 overflow-auto text-sm">{(q.answers ?? []).map((a, i) => <li key={i} className="rounded px-2 py-1" style={{ background: "var(--neutral-soft)" }}>{a}</li>)}</ul>
                  : <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No written answers yet.</p>
              )}
              {q.responses === 0 && q.qtype !== "text" && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No answers yet.</p>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
