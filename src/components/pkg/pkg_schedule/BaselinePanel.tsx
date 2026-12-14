"use client";

/** Baseline tab (SCH-04): set / replace / clear the baseline and compare it to today's plan. */

import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Card, DataTable, EmptyState, ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type { BaselineRow } from "@/types/pkg/pkg_schedule";

import { usDate, usStamp, variance } from "./fmt";

function tone(n: number | null) {
  if (n === null || n === 0) return undefined;
  return { color: n > 0 ? "var(--danger)" : "var(--success, #15803d)", fontWeight: 600 };
}

export function BaselinePanel({ jobId, jobName, onChanged }: { jobId: string; jobName: string; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const data = useAsync(() => scheduleApi.baseline(jobId), [jobId]);
  const b = data.data;
  const has = !!b?.baseline_set_at;

  const set = () =>
    confirm({
      title: has ? "Replace the baseline?" : "Set the baseline?",
      body: has
        ? "The current dates of every item become the new baseline. The old baseline is discarded."
        : "Snapshot the current dates of every item. Later changes are measured against it.",
      confirmLabel: has ? "Replace baseline" : "Set baseline",
      onConfirm: async () => {
        await scheduleApi.setBaseline(jobId);
        toast.success("Baseline set");
        data.reload();
        onChanged();
      },
    });

  const clear = () =>
    confirm({
      title: "Clear the baseline?",
      body: "Every item's baseline dates are removed. You can set a new one at any time.",
      confirmLabel: "Clear baseline",
      tone: "danger",
      onConfirm: async () => {
        await scheduleApi.clearBaseline(jobId);
        toast.success("Baseline cleared");
        data.reload();
        onChanged();
      },
    });

  const rows = b?.rows ?? [];
  const cols = [
    { key: "title", label: "Item" },
    { key: "baseline_start", label: "Baseline start", value: (r: BaselineRow) => usDate(r.baseline_start) },
    { key: "baseline_finish", label: "Baseline end", value: (r: BaselineRow) => usDate(r.baseline_finish) },
    { key: "start_date", label: "Current start", value: (r: BaselineRow) => usDate(r.start_date) },
    { key: "end_date", label: "Current end", value: (r: BaselineRow) => usDate(r.end_date) },
    { key: "baseline_duration", label: "Baseline duration (workdays)" },
    { key: "duration_days", label: "Current duration (workdays)" },
    { key: "start_variance", label: "Start variance (workdays)" },
    { key: "finish_variance", label: "End variance (workdays)" },
  ];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" onClick={set} disabled={data.loading}>
          {has ? "Reset Baseline" : "Set Baseline"}
        </button>
        {has && (
          <button type="button" className="btn btn-ghost" onClick={clear}>
            Clear Baseline
          </button>
        )}
        <div className="ml-auto">
          <ExportButton filename={`baseline-${jobName.replace(/\W+/g, "-").toLowerCase()}`} rows={rows} columns={cols} />
        </div>
      </div>
      {data.error && <ErrorNote message={data.error} />}
      {data.loading && !b ? (
        <Loading />
      ) : !has ? (
        <Card>
          <EmptyState
            title="Perfect your schedule with baseline"
            hint="Set a baseline to freeze today's plan. Every later change shows as a variance in workdays, item by item and for the whole job."
          />
        </Card>
      ) : (
        <>
          <div className="metric-strip">
            <div className="metric">
              <span className="metric-label">Baseline set</span>
              <span className="metric-value text-base">{usStamp(b!.baseline_set_at)}</span>
            </div>
            <div className="metric">
              <span className="metric-label">Baseline end</span>
              <span className="metric-value text-base">{usDate(b!.baseline_end)}</span>
            </div>
            <div className="metric">
              <span className="metric-label">Current end</span>
              <span className="metric-value text-base">{usDate(b!.current_end)}</span>
            </div>
            <div className="metric">
              <span className="metric-label">Job variance</span>
              <span className="metric-value text-base" style={tone(b!.finish_variance)} data-testid="job-variance">
                {variance(b!.finish_variance)}
              </span>
            </div>
          </div>
          <Card padded={false}>
            <DataTable
              columns={[
                { key: "t", label: "Item" },
                { key: "b", label: "Baseline", align: "right" },
                { key: "c", label: "Current", align: "right" },
                { key: "d", label: "Duration", align: "right" },
                { key: "v", label: "Variance", align: "right" },
              ]}
              empty="No items."
            >
              {rows.map((r) => (
                <tr key={r.id} data-testid="baseline-row">
                  <td className="font-medium">{r.title}</td>
                  <td className="num text-sm">
                    {r.baseline_start ? `${usDate(r.baseline_start)} – ${usDate(r.baseline_finish)}` : <span style={{ color: "var(--fg-subtle)" }}>Added after baseline</span>}
                  </td>
                  <td className="num text-sm">
                    {usDate(r.start_date)} – {usDate(r.end_date)}
                  </td>
                  <td className="num text-sm">
                    {r.baseline_duration ?? "—"} → {r.duration_days}
                  </td>
                  <td className="num text-sm" style={tone(r.finish_variance)}>
                    {variance(r.finish_variance)}
                  </td>
                </tr>
              ))}
            </DataTable>
          </Card>
        </>
      )}
      {dialog}
    </div>
  );
}
