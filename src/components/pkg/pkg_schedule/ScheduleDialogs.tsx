"use client";

/** Schedule settings (work days, phases, tags), Track Conflicts, Import From Templates. */

import Link from "next/link";
import { useState } from "react";

import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { DataTable, EmptyState, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type { ConflictRow, Phase, Tag } from "@/types/pkg/pkg_schedule";

import { PY_WEEKDAYS, usShort } from "./fmt";
import { WideModal } from "./WideModal";

export function SettingsModal({
  jobId,
  workDays,
  phases,
  tags,
  onClose,
  onChanged,
}: {
  jobId: string;
  workDays: number[];
  phases: Phase[];
  tags: Tag[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [days, setDays] = useState<number[]>(workDays);
  const [phaseName, setPhaseName] = useState("");
  const [phaseColor, setPhaseColor] = useState("#2563eb");
  const [tagName, setTagName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError(null);
    try {
      await fn();
      toast.success(done);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not save.");
    }
  };

  return (
    <WideModal title="Schedule Settings" onClose={onClose} maxWidth="40rem">
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 text-sm font-semibold">Work days for this job</h3>
          <div className="flex flex-wrap gap-3">
            {PY_WEEKDAYS.map((d, i) => (
              <label key={d} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  aria-label={`Work on ${d}`}
                  checked={days.includes(i)}
                  onChange={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}
                />
                {d}
              </label>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!days.length}
              onClick={() => run(() => scheduleApi.setWorkDays(jobId, days), "Work days saved — open items re-fit")}
            >
              Save work days
            </button>
            <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              Company holidays live on the Schedule page; job-specific days off are Workday Exceptions.
            </span>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Phases</h3>
          <ul className="mb-2 space-y-1">
            {phases.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-sm">
                <span className="inline-block h-3 w-3 rounded-full" style={{ background: p.color ?? "var(--fg-subtle)" }} />
                {p.name}
                <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={() => run(() => scheduleApi.deletePhase(p.id), `${p.name} removed`)}>
                  Remove
                </button>
              </li>
            ))}
            {!phases.length && <li className="text-sm" style={{ color: "var(--fg-subtle)" }}>No phases yet.</li>}
          </ul>
          <div className="flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder="Phase name" aria-label="Phase name" value={phaseName} maxLength={80} onChange={(e) => setPhaseName(e.target.value)} />
            <input type="color" aria-label="Phase color" value={phaseColor} onChange={(e) => setPhaseColor(e.target.value)} className="h-9 w-12 rounded" />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!phaseName.trim()}
              onClick={() => run(async () => { await scheduleApi.addPhase({ name: phaseName.trim(), color: phaseColor }); setPhaseName(""); }, "Phase added")}
            >
              Add phase
            </button>
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Tags</h3>
          <div className="mb-2 flex flex-wrap gap-2">
            {tags.map((t) => (
              <span key={t.id} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs" style={{ border: "1px solid var(--border)" }}>
                {t.name}
                <button type="button" aria-label={`Remove tag ${t.name}`} onClick={() => run(() => scheduleApi.deleteTag(t.id), `${t.name} removed`)}>
                  ×
                </button>
              </span>
            ))}
            {!tags.length && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>No tags yet.</span>}
          </div>
          <div className="flex gap-2">
            <input className="input max-w-xs" placeholder="Tag name" aria-label="Tag name" value={tagName} maxLength={60} onChange={(e) => setTagName(e.target.value)} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!tagName.trim()}
              onClick={() => run(async () => { await scheduleApi.addTag(tagName.trim()); setTagName(""); }, "Tag added")}
            >
              Add tag
            </button>
          </div>
        </section>
        {error && <ErrorNote message={error} />}
      </div>
    </WideModal>
  );
}

export function ConflictsModal({ jobId, onClose, onOpen }: { jobId: string; onClose: () => void; onOpen: (itemId: string) => void }) {
  const data = useAsync(() => scheduleApi.conflicts(jobId), [jobId]);
  const rows = data.data ?? [];
  return (
    <WideModal title="Track Conflicts" onClose={onClose}>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        The same person or sub booked on overlapping open items — on this job or any other.
      </p>
      {data.error && <ErrorNote message={data.error} />}
      {data.loading ? (
        <Loading />
      ) : !rows.length ? (
        <EmptyState title="No conflicts" hint="Nobody is double-booked on this schedule." />
      ) : (
        <>
          <div className="mb-2 flex justify-end">
            <ExportButton
              filename="schedule-conflicts"
              rows={rows}
              columns={[
                { key: "assignee_name", label: "Assignee" },
                { key: "item_title", label: "Item" },
                { key: "other_title", label: "Conflicts with" },
                { key: "other_job_name", label: "Job" },
                { key: "overlap_start", label: "Overlap from" },
                { key: "overlap_end", label: "Overlap to" },
              ]}
            />
          </div>
          <DataTable
            columns={[
              { key: "a", label: "Assignee" },
              { key: "i", label: "Item" },
              { key: "o", label: "Conflicts with" },
              { key: "w", label: "Overlap", align: "right" },
            ]}
          >
            {rows.map((r: ConflictRow, i) => (
              <tr key={i} data-testid="conflict-row">
                <td className="text-sm font-medium">
                  {r.assignee_name}
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.assignee_kind === "vendor" ? "Sub/Vendor" : "Internal user"}</div>
                </td>
                <td className="text-sm">
                  <button type="button" className="hover:underline" style={{ color: "var(--brand)" }} onClick={() => onOpen(r.item_id)}>
                    {r.item_title}
                  </button>
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{usShort(r.item_start)} – {usShort(r.item_end)}</div>
                </td>
                <td className="text-sm">
                  {r.other_title}
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {r.other_job_id === jobId ? "This job" : <Link href={`/jobs/${r.other_job_id}`}>{r.other_job_name}</Link>} · {usShort(r.other_start)} – {usShort(r.other_end)}
                  </div>
                </td>
                <td className="num text-sm">
                  {usShort(r.overlap_start)}
                  {r.overlap_end !== r.overlap_start ? ` – ${usShort(r.overlap_end)}` : ""}
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
    </WideModal>
  );
}

export function ImportTemplateModal({ jobId, hasItems, onClose, onDone }: { jobId: string; hasItems: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const templates = useAsync(() => api.listScheduleTemplates(), []);
  const [templateId, setTemplateId] = useState("");
  const [start, setStart] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal open title="Import From Templates" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const r = await api.generateSchedule(jobId, { template_id: templateId, ...(start ? { start_date: start } : {}) });
            toast.success(`Imported ${r.length} items`);
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : "That did not import.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {hasItems && (
          <p className="text-sm" style={{ color: "var(--warn)" }}>
            This job already has a schedule. Delete all items first to import a template.
          </p>
        )}
        <Field label="Template">
          <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)} required>
            <option value="">Choose a template…</option>
            {(templates.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} — {t.name} ({t.tasks.length} items)
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start date" hint="Defaults to the job's start date.">
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !templateId || hasItems}>
            {busy ? "Importing…" : "Import"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
