"use client";

/**
 * Client updates with review (CU-01): "Draft this week's update" builds a "Nov 14 - 20
 * update" from client-shared daily-log notes, photos from client-shared folders and
 * schedule progress. Each update moves draft → ready for review → published; click one
 * to edit its text and photo collage before it reaches the homeowner's portal.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { JobUpdate, UpdateStatus } from "@/types/pkg/pkg_files";

const STATUS_LABEL: Record<UpdateStatus, string> = {
  draft: "Draft",
  ready_for_review: "Ready for review",
  published: "Published",
};
const STATUS_TONE: Record<UpdateStatus, "warn" | "brand" | "ok"> = { draft: "warn", ready_for_review: "brand", published: "ok" };

function Thumb({ id, selected, onClick }: { id: string; selected?: boolean; onClick?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    filesPkg
      .photoUrl(id)
      .then((u) => {
        if (alive) {
          made = u;
          setUrl(u);
        } else URL.revokeObjectURL(u);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  const img = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-full w-full object-cover" />
  ) : (
    <div className="skeleton h-full w-full" />
  );
  if (!onClick) return <div className="h-full w-full overflow-hidden rounded-md">{img}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="relative h-full w-full overflow-hidden rounded-md"
      style={{ outline: selected ? "3px solid var(--brand)" : "1px solid var(--border)" }}
    >
      {img}
      {selected && (
        <span className="absolute right-1 top-1 rounded-full px-1.5 text-xs font-bold text-white" style={{ background: "var(--brand)" }}>
          ✓
        </span>
      )}
    </button>
  );
}

function Editor({ u, onClose, onSaved }: { u: JobUpdate | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const candidates = useAsync(() => (u ? filesPkg.photoCandidates(u.id) : Promise.resolve([])), [u?.id]);

  useEffect(() => {
    if (!u) return;
    setTitle(u.title);
    setBody(u.body);
    setPhotos(u.photo_ids);
    setError(null);
    setBusy(false);
  }, [u]);

  const toggle = (id: string) => setPhotos((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 24 ? p : [...p, id]));

  async function save(next?: UpdateStatus) {
    if (!u) return;
    if (!title.trim() || !body.trim()) {
      setError("Title and update text are required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await filesPkg.editUpdate(u.id, { title: title.trim(), body, photo_ids: photos });
      if (next) await filesPkg.setUpdateStatus(u.id, next);
      toast.success(next === "published" ? "Published to the client portal" : next === "ready_for_review" ? "Marked ready for review" : "Update saved");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setBusy(false);
    }
  }

  return (
    <Modal open={u !== null} title={u ? `Edit: ${u.title}` : ""} onClose={onClose}>
      {u && (
        <div className="grid gap-3">
          <Field label="Title">
            <input className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Update">
            <textarea className="input" rows={8} maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium">
              Photo collage <span style={{ color: "var(--fg-subtle)" }}>({photos.length} selected)</span>
            </p>
            {candidates.loading ? (
              <Loading label="Loading photos" />
            ) : (candidates.data ?? []).length === 0 ? (
              <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
                No photos on this home yet. Upload some to a folder shared with the client.
              </p>
            ) : (
              <div className="grid max-h-64 gap-2 overflow-y-auto" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))" }}>
                {(candidates.data ?? []).map((p) => (
                  <div key={p.id} style={{ aspectRatio: "1 / 1" }} title={`${p.name}${p.folder_name ? ` · ${p.folder_name}` : ""}${p.shared_with_client ? "" : " (folder not shared with client)"}`}>
                    <Thumb id={p.id} selected={photos.includes(p.id)} onClick={() => toggle(p.id)} />
                  </div>
                ))}
              </div>
            )}
          </div>
          {error && <ErrorNote message={error} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void save()}>
              Save
            </Button>
            {u.status === "draft" && (
              <Button variant="ghost" disabled={busy} onClick={() => void save("ready_for_review")}>
                Save &amp; mark ready for review
              </Button>
            )}
            {u.status !== "published" && (
              <Button variant="primary" disabled={busy} onClick={() => void save("published")}>
                Save &amp; publish
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function ClientUpdatesBoard({ jobId, nonce = 0, onPost }: { jobId: string; nonce?: number; onPost?: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [n, setN] = useState(0);
  const [filter, setFilter] = useState<UpdateStatus | "">("");
  const list = useAsync(
    () => (jobId ? filesPkg.updates({ job_id: jobId, status: filter || undefined }) : Promise.resolve([] as JobUpdate[])),
    [jobId, filter, nonce, n],
  );
  const [editing, setEditing] = useState<JobUpdate | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = () => setN((x) => x + 1);

  async function draft() {
    setBusy(true);
    try {
      const u = await filesPkg.autoDraft(jobId);
      toast.success("Weekly update drafted", u.title);
      reload();
      setEditing(u);
    } catch (e) {
      toast.error("Could not draft the update", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(u: JobUpdate, s: UpdateStatus) {
    try {
      await filesPkg.setUpdateStatus(u.id, s);
      toast.success(s === "published" ? "Published to the client portal" : `Marked ${STATUS_LABEL[s].toLowerCase()}`);
      reload();
    } catch (e) {
      toast.error("That didn't work", e instanceof Error ? e.message : undefined);
    }
  }

  const remove = (u: JobUpdate) =>
    confirm({
      title: "Delete update?",
      body: `"${u.title}" will be removed${u.is_published ? " from the client portal" : ""}.`,
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: async () => {
        try {
          await filesPkg.deleteUpdate(u.id);
          toast.success("Deleted");
          reload();
        } catch (e) {
          toast.error("Could not delete", e instanceof Error ? e.message : undefined);
        }
      },
    });

  const rows = list.data ?? [];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className="input" style={{ width: "auto" }} value={filter} onChange={(e) => setFilter(e.target.value as UpdateStatus | "")} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="ready_for_review">Ready for review</option>
          <option value="published">Published</option>
        </select>
        <span className="flex-1" />
        {onPost && (
          <Button variant="ghost" disabled={!jobId} onClick={onPost}>
            Post update
          </Button>
        )}
        <Button variant="primary" disabled={!jobId || busy} onClick={() => void draft()}>
          Draft this week&apos;s update
        </Button>
      </div>
      {list.error && <ErrorNote message={list.error} />}
      {list.loading && !list.data ? (
        <Loading label="Loading updates" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No client updates yet"
          hint="Draft this week's update from shared daily logs, client-shared photos and schedule progress — then review and publish it to the homeowner's portal."
        />
      ) : (
        <div className="grid gap-3">
          {rows.map((u) => (
            <Card key={u.id}>
              <article aria-label={u.title}>
                <div className="flex flex-wrap items-center gap-2">
                  <button className="text-left font-semibold hover:underline" onClick={() => setEditing(u)}>
                    {u.title}
                  </button>
                  <Badge tone={STATUS_TONE[u.status]}>{STATUS_LABEL[u.status]}</Badge>
                  {u.auto_generated && <Badge tone="neutral">Auto-drafted</Badge>}
                  <span className="ml-auto text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {u.posted_by_name ?? "Builder"} · {day(u.posted_on)}
                  </span>
                </div>
                <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm" style={{ color: "var(--fg-muted)" }}>
                  {u.body}
                </p>
                {u.photo_ids.length > 0 && (
                  <div className="mt-2 grid max-w-md gap-1" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
                    {u.photo_ids.slice(0, 8).map((p) => (
                      <div key={p} style={{ aspectRatio: "1 / 1" }}>
                        <Thumb id={p} />
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>
                    {u.status === "published" ? "Edit" : "Click to edit"}
                  </Button>
                  {u.status === "draft" && (
                    <Button size="sm" variant="ghost" onClick={() => void setStatus(u, "ready_for_review")}>
                      Ready for review
                    </Button>
                  )}
                  {u.status !== "published" ? (
                    <Button size="sm" variant="primary" onClick={() => void setStatus(u, "published")}>
                      Publish
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => void setStatus(u, "draft")}>
                      Unpublish
                    </Button>
                  )}
                  <Button size="sm" variant="danger" onClick={() => remove(u)}>
                    Delete
                  </Button>
                </div>
              </article>
            </Card>
          ))}
        </div>
      )}
      <Editor
        u={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          reload();
        }}
      />
      {dialog}
    </div>
  );
}

export default ClientUpdatesBoard;
