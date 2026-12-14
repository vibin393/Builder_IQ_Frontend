"use client";

/** POR-08: the client answers their builder's surveys in the portal. */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Loading, PageHeader, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { PortalSurvey, SurveyQuestionDef } from "@/types/pkg/pkg_platform";

function Scale({ q, value, onChange }: { q: SurveyQuestionDef; value: unknown; onChange: (v: unknown) => void }) {
  const [lo, hi] = q.qtype === "nps" ? [0, 10] : [1, 5];
  const nums = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={q.text}>
        {nums.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}`}
            className="btn btn-ghost btn-sm min-w-[2.4rem]"
            style={value === n ? { background: "var(--brand)", color: "#fff" } : { border: "1px solid var(--border)" }}
            onClick={() => onChange(n)}>{n}</button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs" style={{ color: "var(--fg-subtle)" }}>
        <span>{q.qtype === "nps" ? "Not likely" : "Poor"}</span><span>{q.qtype === "nps" ? "Very likely" : "Excellent"}</span>
      </div>
    </div>
  );
}

function SurveyForm({ s, onDone }: { s: PortalSurvey; onDone: () => void }) {
  const toast = useToast();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const set = (id: string, v: unknown) => setAnswers((a) => ({ ...a, [id]: v }));

  async function submit() {
    const missing = s.questions.find((q) => q.required && (answers[q.id] === undefined || answers[q.id] === ""));
    if (missing) { toast.error("Please answer every required question", missing.text); return; }
    setBusy(true);
    try {
      await platformApi.answerSurvey(s.id, answers);
      toast.success("Thank you!", "Your answers were sent to your builder.");
      onDone();
    } catch (e) { toast.error("Could not submit", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }
  async function decline() {
    setBusy(true);
    try { await platformApi.declineSurvey(s.id); onDone(); }
    catch (e) { toast.error("Could not decline", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      {s.questions.map((q, i) => (
        <fieldset key={q.id}>
          <legend className="mb-2 text-sm font-medium">{i + 1}. {q.text}{q.required && <span style={{ color: "var(--danger)" }}> *</span>}</legend>
          {(q.qtype === "rating" || q.qtype === "nps") && <Scale q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} />}
          {q.qtype === "text" && <textarea className="input" rows={3} aria-label={q.text} value={(answers[q.id] as string) ?? ""} onChange={(e) => set(q.id, e.target.value)} />}
          {q.qtype === "yes_no" && (
            <div className="flex gap-4" role="radiogroup" aria-label={q.text}>
              {["yes", "no"].map((v) => (
                <label key={v} className="flex items-center gap-2 text-sm"><input type="radio" name={q.id} checked={answers[q.id] === v} onChange={() => set(q.id, v)} /> {v === "yes" ? "Yes" : "No"}</label>
              ))}
            </div>
          )}
          {q.qtype === "choice" && (
            <div className="space-y-1" role="radiogroup" aria-label={q.text}>
              {(q.options ?? []).map((o) => (
                <label key={o} className="flex items-center gap-2 text-sm"><input type="radio" name={q.id} checked={answers[q.id] === o} onChange={() => set(q.id, o)} /> {o}</label>
              ))}
            </div>
          )}
        </fieldset>
      ))}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn btn-ghost" disabled={busy} onClick={decline}>No thanks</button>
        <button className="btn btn-primary" disabled={busy} onClick={submit}>{busy ? "Sending…" : "Submit answers"}</button>
      </div>
    </div>
  );
}

function fmt(q: SurveyQuestionDef, v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (q.qtype === "yes_no") return v === "yes" ? "Yes" : "No";
  if (q.qtype === "rating") return `${v} / 5`;
  if (q.qtype === "nps") return `${v} / 10`;
  return String(v);
}

export default function MySurveysPage() {
  const list = useAsync(() => platformApi.mySurveys(), []);
  const [openId, setOpenId] = useState<string | null>(null);
  if (list.loading && !list.data) return <Loading label="Loading surveys" />;
  const rows = list.data ?? [];
  const pending = rows.filter((s) => s.status === "pending");
  const done = rows.filter((s) => s.status !== "pending");

  return (
    <>
      <PageHeader title="Surveys" subtitle="Tell your builder how they are doing. It only takes a minute." />
      {list.error ? <ErrorNote message={list.error} /> : rows.length === 0 ? (
        <Card><EmptyState title="No surveys yet" hint="When your builder asks for feedback it appears here." /></Card>
      ) : (
        <div className="space-y-4">
          {pending.map((s) => (
            <Card key={s.id} title={s.title} action={<Badge tone="warn">Waiting for you</Badge>}>
              <p className="mb-4 text-sm" style={{ color: "var(--fg-muted)" }}>
                {s.job_name ? `${s.job_name} · ` : ""}Please answer by {day(s.due_date)}
              </p>
              {openId === s.id ? <SurveyForm s={s} onDone={() => { setOpenId(null); list.reload(); }} /> : (
                <button className="btn btn-primary" onClick={() => setOpenId(s.id)}>Answer survey</button>
              )}
            </Card>
          ))}
          {done.map((s) => (
            <Card key={s.id} title={s.title} action={<Badge tone={s.status === "responded" ? "ok" : "neutral"}>{s.status === "responded" ? "Answered" : "Declined"}</Badge>}>
              <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>{s.responded_date ? `Answered ${day(s.responded_date)}` : `Sent ${day(s.sent_date)}`}</p>
              {s.status === "responded" && (
                <dl className="grid gap-2 sm:grid-cols-2">
                  {s.questions.map((q) => (
                    <div key={q.id}><dt className="text-xs" style={{ color: "var(--fg-subtle)" }}>{q.text}</dt><dd className="text-sm">{fmt(q, s.answers[q.id])}</dd></div>
                  ))}
                </dl>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
