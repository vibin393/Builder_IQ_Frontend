"use client";

/**
 * Extras shown above a job's Schedule tab (pkg_schedplus):
 *  - "Apply schedule template…" — creates the job's schedule from a template with its
 *    dependencies and option lockouts (#80);
 *  - the job's start-to-finish links. The shared schedule-link enum has no SF, so the
 *    schedule list / Gantt label an SF link "SS"; the dates are SF (the schedule engine reads
 *    the true type), and this note says which links they are.
 */

import { useState } from "react";

import { useAsync } from "@/lib/hooks";
import { schedplusApi } from "@/lib/pkg/pkg_schedplus";

import { ApplyTemplateDialog } from "./TemplateDesigner";

export function JobScheduleExtras({ jobId, onApplied }: { jobId: string; onApplied: () => void }) {
  const links = useAsync(() => schedplusApi.linkTypes(jobId), [jobId]);
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<Awaited<ReturnType<typeof schedplusApi.filters>> | null>(null);
  const sf = (links.data ?? []).filter((l) => l.type === "SF");

  const openApply = async () => {
    if (!filters) {
      try {
        setFilters(await schedplusApi.filters());
      } catch {
        /* the dialog still works with an empty template list */
      }
    }
    setOpen(true);
  };

  return (
    <div className="mb-3 space-y-2" data-testid="job-schedule-extras">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={openApply}>
          Apply schedule template…
        </button>
        <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
          Creates the items with their dependencies and option lockouts.
        </span>
      </div>
      {sf.length > 0 && (
        <div className="rounded-md px-3 py-2 text-sm" style={{ background: "var(--brand-soft)" }} data-testid="sf-links">
          <span className="font-semibold">Start-to-finish links ({sf.length}).</span>{" "}
          <span style={{ color: "var(--fg-muted)" }}>Shown as “SS” in the list and Gantt; scheduled as SF — the item finishes when its predecessor starts.</span>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {sf.map((l) => (
              <li key={l.link_id}>
                <b>{l.task}</b> finishes when <b>{l.predecessor}</b> starts
                {l.lag ? ` (lag ${l.lag > 0 ? "+" : ""}${l.lag}${l.lag_units})` : ""} — SF
              </li>
            ))}
          </ul>
        </div>
      )}
      {open && (
        <ApplyTemplateDialog
          jobId={jobId}
          filters={filters}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            links.reload();
            onApplied();
          }}
        />
      )}
    </div>
  );
}
