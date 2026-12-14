"use client";

/** Workday Exceptions tab (SCH-08): per job or company-wide, by category. */

import { useState } from "react";

import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, EmptyState, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type { ExceptionCategory, WorkdayException } from "@/types/pkg/pkg_schedule";

import { usDate } from "./fmt";

const CATEGORIES: [ExceptionCategory, string][] = [
  ["holiday", "Holiday"],
  ["weather", "Weather"],
  ["company_event", "Company event"],
  ["other", "Other"],
];
const catLabel = (c: string) => CATEGORIES.find(([k]) => k === c)?.[1] ?? c;

export function ExceptionsPanel({ jobId, onChanged }: { jobId: string; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const list = useAsync(() => scheduleApi.exceptions(jobId, category || undefined), [jobId, category]);
  const rows = list.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          Add a Workday Exception
        </button>
        <select style={{ width: "auto" }} className="input" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <div className="ml-auto">
          <ExportButton
            filename="workday-exceptions"
            rows={rows}
            columns={[
              { key: "title", label: "Title" },
              { key: "category", label: "Category", value: (r: WorkdayException) => catLabel(r.category) },
              { key: "start_date", label: "Start", value: (r: WorkdayException) => usDate(r.start_date) },
              { key: "end_date", label: "End", value: (r: WorkdayException) => usDate(r.end_date) },
              { key: "is_workday", label: "Type", value: (r: WorkdayException) => (r.is_workday ? "Workday" : "Non-workday") },
              { key: "job_id", label: "Applies to", value: (r: WorkdayException) => (r.job_id ? "This job" : "All jobs") },
              { key: "notes", label: "Notes" },
            ]}
          />
        </div>
      </div>
      {list.error && <ErrorNote message={list.error} />}
      {list.loading && !list.data ? (
        <Loading />
      ) : !rows.length ? (
        <Card>
          <EmptyState
            title="Plan for any circumstance with workday exceptions"
            hint="Rain days, company holidays or a Saturday push. Items stretch around non-workdays automatically."
          />
        </Card>
      ) : (
        <Card padded={false}>
          <DataTable
            columns={[
              { key: "t", label: "Title" },
              { key: "c", label: "Category" },
              { key: "d", label: "Dates" },
              { key: "k", label: "Type" },
              { key: "s", label: "Applies to" },
              { key: "a", label: "", align: "right" },
            ]}
          >
            {rows.map((r) => (
              <tr key={r.id} data-testid="exception-row">
                <td className="font-medium">
                  {r.title}
                  {r.notes && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.notes}</div>}
                </td>
                <td className="text-sm">{catLabel(r.category)}</td>
                <td className="text-sm">
                  {usDate(r.start_date)}
                  {r.end_date !== r.start_date ? ` – ${usDate(r.end_date)}` : ""}
                </td>
                <td>
                  <Badge tone={r.is_workday ? "brand" : "neutral"}>{r.is_workday ? "Workday" : "Non-workday"}</Badge>
                </td>
                <td className="text-sm">{r.job_id ? "This job" : "All jobs"}</td>
                <td className="num">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      confirm({
                        title: `Remove ${r.title}?`,
                        body: r.job_id ? "Open items on this job re-fit to the calendar." : "Open items on every job re-fit to the calendar.",
                        confirmLabel: "Remove",
                        tone: "danger",
                        onConfirm: async () => {
                          await scheduleApi.deleteException(jobId, r.id);
                          toast.success("Exception removed");
                          list.reload();
                          onChanged();
                        },
                      })
                    }
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        </Card>
      )}
      {adding && (
        <AddException
          jobId={jobId}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            list.reload();
            onChanged();
          }}
        />
      )}
      {dialog}
    </div>
  );
}

function AddException({ jobId, onClose, onDone }: { jobId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExceptionCategory>("weather");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [isWorkday, setIsWorkday] = useState(false);
  const [allJobs, setAllJobs] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Modal open title="Add a Workday Exception" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await scheduleApi.addException(jobId, {
              title, category, start_date: start, end_date: end || undefined, is_workday: isWorkday,
              notes: notes || undefined, all_jobs: allJobs,
            });
            toast.success(`${title} added`, "Open items re-fit to the new calendar.");
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : "That did not save.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Title">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder="Rain day" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Category">
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value as ExceptionCategory)}>
              {CATEGORIES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start date">
            <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          <Field label="End date" hint="Leave empty for one day.">
            <input type="date" className="input" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="kind" checked={!isWorkday} onChange={() => setIsWorkday(false)} /> Non-workday (nobody works)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="kind" checked={isWorkday} onChange={() => setIsWorkday(true)} /> Workday (e.g. a Saturday push)
          </label>
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allJobs} onChange={(e) => setAllJobs(e.target.checked)} /> Apply to all jobs
        </label>
        <Field label="Notes">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Add exception"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
