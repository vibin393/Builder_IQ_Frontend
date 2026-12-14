"use client";

/**
 * Submittal packages (SUB-01): group submittals (e.g. "Windows & doors") and send them
 * for review together. A package's status is derived from its items once sent:
 * sent → in review → approved; close it when done.
 */

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, EmptyState, ErrorNote, Field, Loading, Modal, StatusBadge, day } from "@/components/ui";
import { api } from "@/lib/api";
import { byId, useAsync } from "@/lib/hooks";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { Submittal } from "@/types/api";
import type { PackageStatus, SubmittalPackage } from "@/types/pkg/pkg_files";

const STATUS: Record<PackageStatus, { label: string; tone: "warn" | "brand" | "ok" | "neutral" }> = {
  draft: { label: "Draft", tone: "warn" },
  sent: { label: "Sent", tone: "brand" },
  in_review: { label: "In review", tone: "brand" },
  approved: { label: "Approved", tone: "ok" },
  closed: { label: "Closed", tone: "neutral" },
};

function PickSubmittals({
  jobId,
  value,
  onChange,
}: {
  jobId: string;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const subs = useAsync(
    () => api.listSubmittals({ job_id: jobId || undefined }) as Promise<(Submittal & { package_id?: string | null })[]>,
    [jobId],
  );
  const free = (subs.data ?? []).filter((s) => !s.package_id);
  if (subs.loading) return <Loading label="Loading submittals" />;
  if (!free.length)
    return (
      <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
        No unpackaged submittals {jobId ? "on this home" : ""}.
      </p>
    );
  return (
    <div className="grid max-h-56 gap-1 overflow-y-auto rounded-lg p-2" style={{ border: "1px solid var(--border)" }}>
      {free.map((s) => (
        <label key={s.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.includes(s.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, s.id] : value.filter((x) => x !== s.id))}
          />
          <span className="tnum font-medium">{s.submittal_number}</span> {s.title}
          <span className="ml-auto text-xs" style={{ color: "var(--fg-subtle)" }}>
            {s.status.replace(/_/g, " ")}
          </span>
        </label>
      ))}
    </div>
  );
}

function Detail({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [n, setN] = useState(0);
  const pkg = useAsync(() => (id ? filesPkg.package(id) : Promise.resolve(null)), [id, n]);
  const [adding, setAdding] = useState<string[]>([]);
  const p = pkg.data;

  async function act(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast.success(ok);
      setN((x) => x + 1);
      setAdding([]);
      onChanged();
    } catch (e) {
      toast.error("That didn't work", e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <Modal open={id !== null} title={p ? `${p.package_number} — ${p.title}` : "Package"} onClose={onClose}>
      {!p ? (
        pkg.error ? <ErrorNote message={pkg.error} /> : <Loading label="Loading package" />
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
            <span style={{ color: "var(--fg-subtle)" }}>
              {p.approved_count}/{p.item_count} approved
              {p.due_on ? ` · due ${day(p.due_on)}` : ""}
              {p.sent_on ? ` · sent ${day(p.sent_on)}` : ""}
            </span>
          </div>
          {p.description && <p className="text-sm">{p.description}</p>}
          <ul className="grid gap-1" aria-label="Package submittals">
            {p.items.map((s) => (
              <li key={s.id} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid var(--border)" }}>
                <Link href={`/submittals/${s.id}`} className="tnum font-medium hover:underline">
                  {s.submittal_number}
                </Link>
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                <StatusBadge status={s.status} />
                {p.stored_status === "draft" && (
                  <button className="text-xs hover:underline" style={{ color: "var(--danger)" }} onClick={() => void act(() => filesPkg.removeFromPackage(p.id, s.id), "Removed from package")}>
                    Remove
                  </button>
                )}
              </li>
            ))}
            {!p.items.length && (
              <li className="text-sm" style={{ color: "var(--fg-subtle)" }}>
                No submittals in this package yet.
              </li>
            )}
          </ul>
          {p.stored_status !== "closed" && (
            <div className="grid gap-2">
              <p className="text-sm font-medium">Add submittals</p>
              <PickSubmittals jobId={p.job_id ?? ""} value={adding} onChange={setAdding} />
              {adding.length > 0 && (
                <div>
                  <Button size="sm" variant="ghost" onClick={() => void act(() => filesPkg.addToPackage(p.id, adding), `${adding.length} added`)}>
                    Add {adding.length} to package
                  </Button>
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {p.stored_status === "draft" && (
              <Button
                variant="danger"
                onClick={() =>
                  confirm({
                    title: "Delete this package?",
                    body: "Its submittals are kept and become unpackaged.",
                    confirmLabel: "Delete",
                    tone: "danger",
                    onConfirm: () => act(() => filesPkg.deletePackage(p.id), "Package deleted").then(onClose),
                  })
                }
              >
                Delete
              </Button>
            )}
            {p.stored_status === "sent" && (
              <Button variant="ghost" onClick={() => void act(() => filesPkg.closePackage(p.id), "Package closed")}>
                Close package
              </Button>
            )}
            {p.stored_status === "draft" && (
              <Button variant="primary" disabled={!p.items.length} onClick={() => void act(() => filesPkg.sendPackage(p.id), "Package sent for review")}>
                Send package
              </Button>
            )}
          </div>
        </div>
      )}
      {dialog}
    </Modal>
  );
}

export function SubmittalPackages() {
  const toast = useToast();
  const jobs = useAsync(() => api.jobOptions(), []);
  const [jobFilter, setJobFilter] = useState("");
  const [n, setN] = useState(0);
  const list = useAsync(() => filesPkg.packages(jobFilter || undefined), [jobFilter, n]);
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", job_id: "", due_on: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const job = byId(jobs.data);
  const rows = useMemo(() => list.data ?? [], [list.data]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const p = await filesPkg.createPackage({
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        job_id: form.job_id || null,
        due_on: form.due_on || null,
        submittal_ids: picked,
      });
      toast.success("Package created", p.package_number);
      setNewOpen(false);
      setForm({ title: "", description: "", job_id: "", due_on: "" });
      setPicked([]);
      setN((x) => x + 1);
      setOpenId(p.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the package");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Card
        title="Packages"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select className="input" style={{ width: "auto" }} value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter packages by home">
              <option value="">All homes</option>
              {(jobs.data ?? []).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.job_number}
                </option>
              ))}
            </select>
            <ExportButton
              filename="submittal-packages.csv"
              rows={rows}
              columns={[
                { key: "package_number", label: "Package" },
                { key: "title", label: "Title" },
                { key: "home", label: "Home", value: (r: SubmittalPackage) => (r.job_id ? job.get(r.job_id)?.job_number ?? "" : "") },
                { key: "status", label: "Status" },
                { key: "item_count", label: "Submittals" },
                { key: "approved_count", label: "Approved" },
                { key: "due_on", label: "Due" },
                { key: "sent_on", label: "Sent" },
              ]}
            />
            <Button variant="primary" onClick={() => setNewOpen(true)}>
              New package
            </Button>
          </div>
        }
      >
        {list.error && <ErrorNote message={list.error} />}
        {list.loading && !list.data ? (
          <Loading />
        ) : rows.length === 0 ? (
          <EmptyState title="No packages yet" hint="Group related submittals (windows & doors, finishes…) and send them for review together." />
        ) : (
          <DataTable
            columns={[
              { key: "no", label: "Package" },
              { key: "title", label: "Title" },
              { key: "home", label: "Home" },
              { key: "items", label: "Submittals", align: "right" },
              { key: "progress", label: "Approved", align: "right" },
              { key: "status", label: "Status" },
              { key: "due", label: "Due" },
            ]}
            empty="No packages."
          >
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="tnum font-medium">
                  <button className="hover:underline" onClick={() => setOpenId(p.id)}>
                    {p.package_number}
                  </button>
                </td>
                <td>
                  <button className="font-medium hover:underline" onClick={() => setOpenId(p.id)}>
                    {p.title}
                  </button>
                </td>
                <td>{p.job_id ? job.get(p.job_id)?.job_number ?? "—" : "—"}</td>
                <td className="num tnum">{p.item_count}</td>
                <td className="num tnum">
                  {p.approved_count}/{p.item_count}
                </td>
                <td>
                  <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                </td>
                <td>{day(p.due_on)}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>

      <Modal open={newOpen} title="New submittal package" onClose={() => setNewOpen(false)}>
        <form onSubmit={create} className="grid gap-3">
          <Field label="Title">
            <input className="input" required maxLength={300} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Windows & doors" />
          </Field>
          <Field label="Home">
            <select className="input" value={form.job_id} onChange={(e) => { setForm({ ...form, job_id: e.target.value }); setPicked([]); }}>
              <option value="">Any / company-wide</option>
              {(jobs.data ?? []).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.job_number} {j.display_name ? `· ${j.display_name}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Review due">
            <input type="date" className="input" value={form.due_on} onChange={(e) => setForm({ ...form, due_on: e.target.value })} />
          </Field>
          <Field label="Description">
            <textarea className="input" rows={2} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium">Submittals</p>
            <PickSubmittals jobId={form.job_id} value={picked} onChange={setPicked} />
          </div>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Create package
            </Button>
          </div>
        </form>
      </Modal>
      <Detail id={openId} onClose={() => setOpenId(null)} onChanged={() => setN((x) => x + 1)} />
    </div>
  );
}

export default SubmittalPackages;
