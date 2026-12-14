"use client";

/**
 * Daily logs the builder shared with the client (homeowner portal, POR-03) or with
 * subs/vendors (trade portal, POR-07). Read-only, with photos.
 */

import { useState } from "react";

import { Badge, Card, EmptyState, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fieldApi } from "@/lib/pkg/pkg_field";

import { LogPhotos } from "./LogPhotos";
import { dateOnly, weatherLine } from "./util";

export function PortalDailyLogs({ portal }: { portal: "homeowner" | "portal" }) {
  const logs = useAsync(() => (portal === "homeowner" ? fieldApi.homeownerLogs() : fieldApi.tradeLogs()), [portal]);
  const [job, setJob] = useState("");
  const all = logs.data ?? [];
  const jobs = Array.from(new Map(all.map((l) => [l.job_id, l.job_name ?? "Home"])).entries());
  const rows = job ? all.filter((l) => l.job_id === job) : all;

  return (
    <>
      <PageHeader
        title="Daily logs"
        subtitle={
          portal === "homeowner"
            ? "Progress notes and photos your builder has shared from site."
            : "Site logs the builder has shared with the trades on your jobs."
        }
        action={
          jobs.length > 1 ? (
            <select className="input w-auto" value={job} onChange={(e) => setJob(e.target.value)} aria-label="Filter by job">
              <option value="">All jobs</option>
              {jobs.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />
      {logs.loading ? (
        <Loading label="Loading daily logs" variant="text" />
      ) : logs.error ? (
        <ErrorNote message={logs.error} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title="No daily logs have been shared yet" hint="When the builder shares a site log with you it appears here." />
        </Card>
      ) : (
        <div className="grid gap-3" data-testid="portal-daily-logs">
          {rows.map((l) => {
            const w = weatherLine(l.weather_data) ?? l.weather;
            return (
              <Card key={l.id}>
                <article aria-label={`Daily log ${l.title ?? dateOnly(l.log_date)}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold">{l.title || `Daily log — ${dateOnly(l.log_date)}`}</h3>
                    <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {dateOnly(l.log_date)}
                      {jobs.length > 1 && l.job_name ? ` · ${l.job_name}` : ""}
                      {l.author_name ? ` · ${l.author_name}` : ""}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5 text-sm">
                    {w && <p style={{ color: "var(--fg-muted)" }}>☁ {w}</p>}
                    {l.weather_notes && <p style={{ color: "var(--fg-muted)" }}>Weather notes: {l.weather_notes}</p>}
                    {l.work_performed && <p className="whitespace-pre-wrap">{l.work_performed}</p>}
                    {l.delays && <p style={{ color: "var(--warn)" }}>Delay: {l.delays}</p>}
                    {l.notes && (
                      <p className="whitespace-pre-wrap" style={{ color: "var(--fg-muted)" }}>
                        {l.notes}
                      </p>
                    )}
                  </div>
                  {(l.tags ?? []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {(l.tags ?? []).map((t) => (
                        <Badge key={t}>{t}</Badge>
                      ))}
                    </div>
                  )}
                  <LogPhotos files={l.files} portal={portal} />
                </article>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

export default PortalDailyLogs;
