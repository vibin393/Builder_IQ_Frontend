"use client";

/**
 * Comments (MSG-01).
 *
 * Conversations: every record anyone has commented on — leads, change orders, POs,
 * invoices, selections, to-dos, jobs — newest activity first, with a link back to the
 * record and the thread inline. Job comments: the discussion pinned to a home.
 */

import Link from "next/link";
import { useEffect, useState } from "react";

import { ExportButton } from "@/components/shared/ExportButton";
import { RecordComments } from "@/components/shared/RecordComments";
import { SavedViewsMenu } from "@/components/shared/SavedViewsMenu";
import { Badge, Card, EmptyState, ErrorNote, Loading, Modal, PageHeader, Tabs, titleCase } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { Conversation } from "@/types/pkg/pkg_platform";

const TABS = ["conversations", "job_comments"] as const;
type Tab = (typeof TABS)[number];

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function strip(s: string) {
  return s.replace(/@\[([^\]]+)\]\([0-9a-fA-F-]{36}\)/g, "@$1");
}

export default function CommentsPage() {
  const [tab, setTab] = useState<Tab>("conversations");
  const jobs = useAsync(() => api.jobOptions(), []);
  const [jobId, setJobId] = useState("");
  const [etype, setEtype] = useState("");
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  const conv = useAsync(
    () => platformApi.conversations({ job_id: jobId || undefined, entity_type: etype || undefined, mine: mine || undefined, search: q || undefined }),
    [jobId, etype, mine, q],
  );
  const [open, setOpen] = useState<Conversation | null>(null);
  const [jobForComments, setJobForComments] = useState("");
  useEffect(() => { if (!jobForComments && jobs.data?.length) setJobForComments(jobs.data[0].id); }, [jobs.data, jobForComments]);

  const rows = conv.data ?? [];
  const types = Array.from(new Set(rows.map((r) => r.entity_type))).sort();

  return (
    <div>
      <PageHeader
        title="Comments"
        subtitle="Conversations on every record — change orders, purchase orders, leads, invoices, selections and jobs — in one place."
        action={tab === "conversations" ? (
          <ExportButton filename="conversations" rows={rows} columns={[
            { key: "label", label: "Record" }, { key: "entity_type", label: "Type" }, { key: "job_name", label: "Job" },
            { key: "count", label: "Comments" }, { key: "last_author", label: "Last by" }, { key: "last_at", label: "Last at" },
            { key: "last_body", label: "Last comment", value: (r: Conversation) => strip(r.last_body) },
          ]} />
        ) : undefined}
      />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === "job_comments" ? (
        <div className="space-y-4">
          <select className="input w-full sm:w-96" aria-label="Job" value={jobForComments} onChange={(e) => setJobForComments(e.target.value)}>
            {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{j.job_number}{j.name ? ` · ${j.name}` : ""}</option>)}
          </select>
          {jobForComments ? <RecordComments entityType="job" entityId={jobForComments} jobId={jobForComments} title="Job comments" /> : <Loading />}
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select className="input w-full sm:w-64" aria-label="Filter by job" value={jobId} onChange={(e) => setJobId(e.target.value)}>
              <option value="">All jobs</option>
              {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{j.job_number}{j.name ? ` · ${j.name}` : ""}</option>)}
            </select>
            <select className="input w-auto" aria-label="Record type" value={etype} onChange={(e) => setEtype(e.target.value)}>
              <option value="">All record types</option>
              {Array.from(new Set([...types, etype].filter(Boolean))).map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> I&apos;m involved</label>
            <input className="input w-full sm:w-56" placeholder="Search comments" aria-label="Search comments" value={search} onChange={(e) => setSearch(e.target.value)} />
            <SavedViewsMenu listKey="comments.conversations" current={{ filters: { jobId, etype, mine, search } }}
              onApply={(cfg) => { const f = (cfg.filters ?? {}) as Record<string, string | boolean>; setJobId(String(f.jobId ?? "")); setEtype(String(f.etype ?? "")); setMine(!!f.mine); setSearch(String(f.search ?? "")); }} />
          </div>
          <Card padded={false}>
            {conv.loading && !conv.data ? <Loading /> : conv.error ? <div className="p-5"><ErrorNote message={conv.error} /></div> : rows.length === 0 ? (
              <EmptyState title="No conversations yet" hint="Comments added on any record appear here, newest first." />
            ) : (
              <ul>
                {rows.map((r) => (
                  <li key={`${r.entity_type}:${r.entity_id}`} style={{ borderBottom: "1px solid var(--border)" }}>
                    <button className="flex w-full flex-wrap items-start gap-3 px-4 py-3 text-left hover:bg-[var(--neutral-soft)] sm:px-5" onClick={() => setOpen(r)} data-testid="conversation-row">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{r.label}</span>
                          <Badge tone="brand">{titleCase(r.entity_type)}</Badge>
                          {r.job_name && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.job_name}</span>}
                        </div>
                        <p className="mt-0.5 truncate text-sm" style={{ color: "var(--fg-muted)" }}>
                          <span className="font-medium">{r.last_author}:</span> {strip(r.last_body)}
                        </p>
                        <p className="mt-0.5 text-xs" style={{ color: "var(--fg-subtle)" }}>{r.participants.join(", ")}</p>
                      </div>
                      <div className="shrink-0 text-right text-xs" style={{ color: "var(--fg-subtle)" }}>
                        <div>{when(r.last_at)}</div>
                        <div>{r.count} comment{r.count === 1 ? "" : "s"}</div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <Modal open={open !== null} title={open ? `${titleCase(open.entity_type)}: ${open.label}` : ""} onClose={() => { setOpen(null); conv.reload(); }}>
        {open && open.entity_id && (
          <div className="space-y-3">
            {open.link && <Link href={open.link} className="btn btn-ghost btn-sm">Open {titleCase(open.entity_type).toLowerCase()} →</Link>}
            <div className="max-h-[60vh] overflow-auto">
              <RecordComments entityType={open.entity_type} entityId={open.entity_id} jobId={open.job_id} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
