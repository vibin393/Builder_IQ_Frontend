"use client";

/**
 * Daily logs list (DL-01..06): cards with photos, weather, audience and tags; new /
 * edit / delete (soft) / restore; detail with files, comments, custom fields and
 * Print; Daily log settings for admins; Export. Used by the Field page (all homes)
 * and the job's Daily logs tab (`jobId`).
 */

import { useCallback, useEffect, useState } from "react";

import { useUser } from "@/components/AppShell";
import { Attachments } from "@/components/files/Attachments";
import { useConfirm } from "@/components/feedback";
import { CustomFields } from "@/components/shared/CustomFields";
import { ExportButton } from "@/components/shared/ExportButton";
import { PrintButton } from "@/components/shared/PrintButton";
import { RecordComments } from "@/components/shared/RecordComments";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Loading, Menu, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { DailyLogSettings, FieldDailyLog } from "@/types/pkg/pkg_field";

import { DailyLogForm } from "./DailyLogForm";
import { DailyLogSettingsModal } from "./DailyLogSettingsModal";
import { LogPhotos } from "./LogPhotos";
import { dateOnly, dateTime, errMsg, weatherLine } from "./util";

function Audience({ log }: { log: FieldDailyLog }) {
  if (log.is_private) return <Badge tone="warn">Private</Badge>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {log.share_owner && <Badge tone="brand">Client</Badge>}
      {log.share_subs && <Badge tone="ok">Subs</Badge>}
      {!log.share_internal && <Badge tone="neutral">Not shared internally</Badge>}
    </span>
  );
}

function LogBody({ log }: { log: FieldDailyLog }) {
  const w = log.include_weather ? weatherLine(log.weather_data) : null;
  return (
    <div className="space-y-1.5 text-sm">
      {(w || log.weather) && (
        <p style={{ color: "var(--fg-muted)" }}>
          <span aria-hidden>☁ </span>
          {w ?? log.weather}
        </p>
      )}
      {log.include_weather_notes && log.weather_notes && (
        <p style={{ color: "var(--fg-muted)" }}>Weather notes: {log.weather_notes}</p>
      )}
      {log.work_performed && <p className="whitespace-pre-wrap">{log.work_performed}</p>}
      {(log.trades_on_site || log.crew_count != null) && (
        <p style={{ color: "var(--fg-muted)" }}>
          {log.trades_on_site && <>Trades: {log.trades_on_site}. </>}
          {log.crew_count != null && <>Crew: {log.crew_count}</>}
        </p>
      )}
      {log.delays && <p style={{ color: "var(--warn)" }}>Delay: {log.delays}</p>}
      {log.notes && (
        <p className="whitespace-pre-wrap" style={{ color: "var(--fg-muted)" }}>
          {log.notes}
        </p>
      )}
    </div>
  );
}

export function DailyLogsPanel({
  jobId,
  showJobFilter = true,
  onChange,
}: {
  /** Fixed to one home (job tab), or the page's own home filter. */
  jobId?: string;
  /** Show this panel's own home picker when no `jobId` is given. */
  showJobFilter?: boolean;
  /** Called after any change, so a host page can refresh its counts. */
  onChange?: () => void;
}) {
  const user = useUser();
  const isAdmin = user?.role === "owner" || user?.role === "admin";
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [jobFilter, setJobFilter] = useState("");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [editing, setEditing] = useState<FieldDailyLog | "new" | null>(null);
  const [viewing, setViewing] = useState<FieldDailyLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const scope = jobId ?? (jobFilter || undefined);
  const jobs = useAsync(() => api.jobOptions(), []);
  const settings = useAsync(() => fieldApi.logSettings(), []);
  const logs = useAsync(
    () => fieldApi.logs({ job_id: scope, deleted: showDeleted || undefined, search: term || undefined, size: 100 }),
    [scope, showDeleted, term],
  );
  const reload = useCallback(() => {
    logs.reload();
    onChange?.();
  }, [logs, onChange]);
  const rows = logs.data?.items ?? [];

  function remove(l: FieldDailyLog) {
    confirm({
      title: "Delete this daily log?",
      body: "It moves to Deleted logs and can be restored.",
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: async () => {
        try {
          await fieldApi.deleteLog(l.id);
          toast.success("Log deleted");
          setViewing(null);
          reload();
        } catch (err) {
          toast.error("Could not delete", errMsg(err));
        }
      },
    });
  }

  async function restore(l: FieldDailyLog) {
    try {
      await fieldApi.restoreLog(l.id);
      toast.success("Log restored");
      reload();
    } catch (err) {
      toast.error("Could not restore", errMsg(err));
    }
  }

  async function refreshWeather(l: FieldDailyLog) {
    try {
      const fresh = await fieldApi.refreshWeather(l.id);
      toast.success("Weather updated", weatherLine(fresh.weather_data) ?? undefined);
      setViewing(fresh);
      reload();
    } catch (err) {
      toast.error("Weather unavailable", errMsg(err));
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!jobId && showJobFilter && (
          <select className="input w-auto max-w-[16rem]" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter by home">
            <option value="">All homes</option>
            {(jobs.data ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.name ? `${j.job_number} · ${j.name}` : j.job_number}
              </option>
            ))}
          </select>
        )}
        <input className="input w-auto min-w-[12rem] flex-1 sm:flex-none" placeholder="Search logs…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search logs" />
        <button className={`btn btn-sm ${showDeleted ? "btn-primary" : "btn-ghost"}`} onClick={() => setShowDeleted((v) => !v)} aria-pressed={showDeleted}>
          {showDeleted ? "Showing deleted logs" : "Deleted logs"}
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <ExportButton
            filename="daily-logs"
            rows={rows}
            columns={[
              { key: "log_date", label: "Date" },
              { key: "job_number", label: "Job" },
              { key: "title", label: "Title" },
              { key: "author_name", label: "Created by" },
              { key: "weather", label: "Weather", value: (l: FieldDailyLog) => (l.include_weather ? weatherLine(l.weather_data) : null) ?? l.weather },
              { key: "weather_notes", label: "Weather notes" },
              { key: "crew_count", label: "Crew" },
              { key: "trades_on_site", label: "Trades on site" },
              { key: "work_performed", label: "Work performed" },
              { key: "delays", label: "Delays" },
              { key: "notes", label: "Notes" },
              { key: "tags", label: "Tags" },
              { key: "files", label: "Files", value: (l: FieldDailyLog) => l.files.length },
            ]}
          />
          {isAdmin && (
            <button className="btn btn-ghost btn-sm" onClick={() => setSettingsOpen(true)} disabled={!settings.data}>
              Settings
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => setEditing("new")}>
            New daily log
          </button>
        </div>
      </div>

      {logs.error && <ErrorNote message={logs.error} />}
      {logs.loading && !logs.data ? (
        <Card padded={false}>
          <Loading />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title={showDeleted ? "No deleted logs" : "No daily logs yet"}
            hint={showDeleted ? undefined : "Record what happened on site today — weather, crew, work done and photos."}
          />
        </Card>
      ) : (
        <div className="grid gap-3" data-testid="daily-log-list">
          {rows.map((l) => (
            <Card key={l.id}>
              <article aria-label={`Daily log ${l.title ?? dateOnly(l.log_date)}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button className="text-left text-base font-semibold hover:underline" onClick={() => setViewing(l)}>
                      {l.title || `Daily log — ${dateOnly(l.log_date)}`}
                    </button>
                    <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {dateOnly(l.log_date)}
                      {!jobId && l.job_number ? ` · ${l.job_name ?? l.job_number}` : ""}
                      {l.author_name ? ` · ${l.author_name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Audience log={l} />
                    {showDeleted ? (
                      <button className="btn btn-sm btn-ghost" onClick={() => restore(l)}>
                        Restore
                      </button>
                    ) : (
                      <Menu
                        label="Actions"
                        items={[
                          { label: "View", run: () => setViewing(l) },
                          { label: "Edit", run: () => setEditing(l) },
                          { label: "Delete", run: () => remove(l), tone: "danger" },
                        ]}
                      />
                    )}
                  </div>
                </div>
                <div className="mt-2">
                  <LogBody log={l} />
                </div>
                {(l.tags ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(l.tags ?? []).map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                )}
                <LogPhotos files={l.files} />
              </article>
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <DailyLogForm
          log={editing === "new" ? null : editing}
          jobs={jobs.data ?? []}
          fixedJobId={jobId ?? (jobFilter || undefined)}
          settings={settings.data}
          onClose={() => {
            setEditing(null);
            reload();
          }}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}

      {viewing && (
        <Modal open title={viewing.title || `Daily log — ${dateOnly(viewing.log_date)}`} onClose={() => setViewing(null)}>
          <div className="print-area max-h-[72vh] space-y-4 overflow-y-auto pr-1">
            <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              {dateOnly(viewing.log_date)} · {viewing.job_name ?? viewing.job_number}
              {viewing.author_name ? ` · by ${viewing.author_name}` : ""}
              {viewing.updated_at ? ` · updated ${dateTime(viewing.updated_at)}` : ""}
            </div>
            <Audience log={viewing} />
            <LogBody log={viewing} />
            {viewing.location_lat && viewing.location_lng && (
              <p className="text-xs">
                📍{" "}
                <a
                  href={`https://www.google.com/maps?q=${viewing.location_lat},${viewing.location_lng}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "var(--brand)" }}
                >
                  {Number(viewing.location_lat).toFixed(5)}, {Number(viewing.location_lng).toFixed(5)}
                </a>
                {viewing.location_accuracy_m != null ? ` (±${viewing.location_accuracy_m} m)` : ""}
              </p>
            )}
            {(viewing.tags ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1">
                {(viewing.tags ?? []).map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>
            )}
            <Attachments entityType="daily_log" entityId={viewing.id} jobId={viewing.job_id} title="Photos & files" readOnly={viewing.is_deleted} onChange={() => reload()} />
            <CustomFields entityType="daily_log" entityId={viewing.id} readOnly={viewing.is_deleted} />
            <RecordComments entityType="daily_log" entityId={viewing.id} jobId={viewing.job_id} />
            <div className="no-print flex flex-wrap justify-end gap-2 pt-1">
              {!viewing.is_deleted && (
                <>
                  <button className="btn btn-ghost btn-sm" onClick={() => refreshWeather(viewing)}>
                    Refresh weather
                  </button>
                  <PrintButton label="Print log" />
                  <button className="btn btn-ghost btn-sm" onClick={() => remove(viewing)}>
                    Delete
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditing(viewing);
                      setViewing(null);
                    }}
                  >
                    Edit
                  </button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}

      {settingsOpen && settings.data && (
        <DailyLogSettingsModal
          settings={settings.data}
          onClose={() => setSettingsOpen(false)}
          onSaved={(s: DailyLogSettings) => {
            setSettingsOpen(false);
            settings.reload();
            void s;
          }}
        />
      )}
      {dialog}
    </div>
  );
}

export default DailyLogsPanel;
