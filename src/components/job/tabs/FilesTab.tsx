"use client";

/**
 * Job › Files (FIL-01): this home's Documents, Photos and Videos folders, its issued
 * plan sets (with the in-app viewer) and the files activity log, in one place.
 */

import Link from "next/link";
import { useState } from "react";

import { MediaLibrary } from "@/components/MediaLibrary";
import { FileActivityList } from "@/components/pkg/pkg_files/FilesDialogs";
import { PlanViewer } from "@/components/pkg/pkg_files/PlanViewer";
import { Badge, EmptyState, ErrorNote, Loading, Tabs, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { PlanSet } from "@/types/pkg/pkg_files";

import type { JobTabProps } from "./types";

const SUB_TABS = ["Documents", "Photos", "Videos", "Plans", "Activity"] as const;
type SubTab = (typeof SUB_TABS)[number];

function JobPlans({ jobId }: { jobId: string }) {
  const sets = useAsync(() => filesPkg.planSets({ job_id: jobId }), [jobId]);
  const [view, setView] = useState<{ set: PlanSet; i: number } | null>(null);
  if (sets.loading && !sets.data) return <Loading label="Loading plans" />;
  if (sets.error) return <ErrorNote message={sets.error} />;
  const list = (sets.data ?? []).filter((s) => s.status !== "void");
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">Plans</h2>
        <Link className="text-sm font-medium hover:underline" style={{ color: "var(--brand)" }} href={`/drawings?job=${jobId}`}>
          Manage plans &amp; specs →
        </Link>
      </div>
      {list.length === 0 ? (
        <EmptyState title="No plans for this home yet" hint="Upload plan sets from Plans & Specs." />
      ) : (
        <div className="grid gap-3">
          {list.map((s) => (
            <div key={s.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">
                  {s.set_number} · {s.name} <span style={{ color: "var(--fg-subtle)" }}>rev {s.revision}</span>
                </p>
                <Badge tone={s.status === "issued" ? "ok" : s.status === "draft" ? "warn" : "neutral"}>{s.status}</Badge>
                {s.share_owner && <Badge tone="brand">Client</Badge>}
                {s.share_subs && <Badge tone="brand">Subs</Badge>}
                <span className="ml-auto text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {s.issued_on ? `Issued ${day(s.issued_on)}` : ""}
                </span>
              </div>
              <ul className="mt-2 flex flex-wrap gap-2">
                {s.drawings.map((d, i) => (
                  <li key={d.id}>
                    <button
                      className="rounded-lg px-2.5 py-1 text-sm hover:underline"
                      style={{ border: "1px solid var(--border)", color: d.has_file ? "var(--brand)" : "var(--fg-muted)" }}
                      onClick={() => setView({ set: s, i })}
                      aria-label={`View sheet ${d.sheet_number}`}
                    >
                      {d.sheet_number} {d.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {view && (
        <PlanViewer
          sheets={view.set.drawings}
          index={view.i}
          title={`${view.set.set_number} ${view.set.name}`}
          onIndex={(i) => setView({ ...view, i })}
          onClose={() => setView(null)}
        />
      )}
    </div>
  );
}

export default function FilesTab({ job }: JobTabProps) {
  const [tab, setTab] = useState<SubTab>("Documents");
  return (
    <div>
      <div className="mb-4">
        <Tabs tabs={SUB_TABS} active={tab} onChange={setTab} />
      </div>
      {tab === "Documents" && <MediaLibrary key="d" kind="document" jobId={job.id} embedded />}
      {tab === "Photos" && <MediaLibrary key="p" kind="photo" jobId={job.id} embedded />}
      {tab === "Videos" && <MediaLibrary key="v" kind="video" jobId={job.id} embedded />}
      {tab === "Plans" && <JobPlans jobId={job.id} />}
      {tab === "Activity" && (
        <div>
          <h2 className="mb-3 text-base font-semibold">Files activity</h2>
          <FileActivityList jobId={job.id} />
        </div>
      )}
    </div>
  );
}
