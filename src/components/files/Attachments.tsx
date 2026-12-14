"use client";

/**
 * <Attachments entityType="change_order" entityId={co.id} jobId={co.job_id} />
 *
 * The BuilderTrend "Attachments" block for any record: add files (button or drag and
 * drop), see them with thumbnails or a file-type badge, open/download/rename/delete,
 * and "Download all" as a zip. Files are private — fetched with the session token.
 */

import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { Icons } from "@/components/icons";
import { DocEditor, isAuthoredDoc } from "@/components/pkg/pkg_files/DocEditor";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Menu, Modal, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { filesApi } from "@/lib/pkg/found_files";
import type { Attachment, AttachableType } from "@/types/pkg/found_files";

const ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.rtf,.txt,.csv,.dwg,.dxf,.zip,image/jpeg,image/png,image/webp,image/gif,.heic,.heif,video/mp4,video/quicktime,video/webm,.mov,.m4v";

function sizeLabel(b: number | null) {
  if (!b) return "";
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/** A short type label and colour for the file badge. */
function badge(a: Attachment): { label: string; color: string } {
  const ct = (a.content_type ?? "").toLowerCase();
  const ext = (a.name.split(".").pop() ?? "").toLowerCase();
  if (ct === "application/pdf" || ext === "pdf") return { label: "PDF", color: "#d64545" };
  if (/word|opendocument\.text|rtf/.test(ct) || ["doc", "docx", "odt", "rtf"].includes(ext)) return { label: "DOC", color: "#2f6fd6" };
  if (/sheet|excel|csv/.test(ct) || ["xls", "xlsx", "ods", "csv"].includes(ext)) return { label: "XLS", color: "#1f8a4c" };
  if (/presentation|powerpoint/.test(ct) || ["ppt", "pptx"].includes(ext)) return { label: "PPT", color: "#d9822b" };
  if (ct.startsWith("image/")) return { label: "IMG", color: "#7b5cd6" };
  if (ct.startsWith("video/")) return { label: "VID", color: "#c2417f" };
  if (["dwg", "dxf"].includes(ext) || /acad|dwg|dxf/.test(ct)) return { label: "CAD", color: "#3a8f9c" };
  if (ext === "zip") return { label: "ZIP", color: "#6b7280" };
  return { label: (ext || "FILE").slice(0, 4).toUpperCase(), color: "#6b7280" };
}

function Thumb({ a }: { a: Attachment }) {
  const [url, setUrl] = useState<string | null>(null);
  const isImg = (a.content_type ?? "").startsWith("image/") && !/hei[cf]/i.test(a.content_type ?? "");
  const isMedia = (a.storage_key ?? "").startsWith("media://");
  useEffect(() => {
    if (!isImg || !isMedia) return;
    let alive = true;
    let made: string | null = null;
    filesApi
      .objectUrl(a.id, "thumb")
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
  }, [a.id, isImg, isMedia]);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />;
  }
  const b = badge(a);
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[0.62rem] font-bold text-white"
      style={{ background: b.color }}
      aria-hidden
    >
      {b.label}
    </span>
  );
}

export function Attachments({
  entityType,
  entityId,
  jobId,
  title = "Attachments",
  readOnly = false,
  onChange,
}: {
  entityType: AttachableType;
  entityId: string;
  jobId?: string | null;
  title?: string;
  readOnly?: boolean;
  onChange?: (files: Attachment[]) => void;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [nonce, setNonce] = useState(0);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  const files = useAsync(() => filesApi.list(entityType, entityId), [entityType, entityId, nonce]);
  const [pct, setPct] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState<Attachment | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  // FIL-05: "Create new doc" (null id) or edit a doc written in BuilderIQ.
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);

  useEffect(() => {
    if (files.data && onChange) onChange(files.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files.data]);

  async function upload(list: File[]) {
    if (readOnly || !list.length) return;
    setPct(0);
    try {
      await filesApi.upload(list, { entityType, entityId, jobId }, (f) => setPct(Math.min(99, Math.round(f * 100))));
      toast.success(`${list.length} file${list.length === 1 ? "" : "s"} attached`);
    } catch (e) {
      toast.error("Upload failed", e instanceof Error ? e.message : undefined);
    } finally {
      setPct(null);
      refresh();
    }
  }

  async function act<T>(p: Promise<T>, ok?: string) {
    try {
      await p;
      if (ok) toast.success(ok);
    } catch (e) {
      toast.error("That didn't work", e instanceof Error ? e.message : undefined);
    } finally {
      refresh();
    }
  }

  const has = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const dnd = readOnly
    ? {}
    : {
        onDragEnter: (e: DragEvent) => { if (has(e)) { depth.current += 1; setDragging(true); } },
        onDragLeave: (e: DragEvent) => { if (has(e)) { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setDragging(false); } },
        onDragOver: (e: DragEvent) => { if (has(e)) e.preventDefault(); },
        onDrop: (e: DragEvent) => {
          if (!has(e)) return;
          e.preventDefault();
          depth.current = 0;
          setDragging(false);
          void upload(Array.from(e.dataTransfer.files));
        },
      };

  const list = files.data ?? [];

  async function submitRename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!renaming) return;
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    try {
      await filesApi.rename(renaming.id, name);
      setRenaming(null);
      toast.success("Renamed");
      refresh();
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : "Could not rename");
    }
  }

  return (
    <section className="attachments" data-testid={`attachments-${entityType}`} {...dnd}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">
          {title} <span style={{ color: "var(--fg-subtle)" }}>({list.length})</span>
        </h3>
        <span className="flex-1" />
        {list.length > 1 && (
          <Button size="sm" variant="ghost" onClick={() => act(filesApi.downloadAll(entityType, entityId))}>
            Download all
          </Button>
        )}
        {!readOnly && (
          <Button size="sm" variant="ghost" icon="documents" onClick={() => setEditing({ id: null })}>
            New doc
          </Button>
        )}
        {!readOnly && (
          <Button size="sm" variant="ghost" icon="upload" onClick={() => input.current?.click()}>
            Add
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        aria-label={`Attach files to this ${entityType.replace(/_/g, " ")}`}
        onChange={(e) => {
          const l = Array.from(e.target.files ?? []);
          e.target.value = "";
          void upload(l);
        }}
      />

      {files.error && <ErrorNote message={files.error} />}

      {pct !== null && (
        <div className="mb-2" role="status" aria-live="polite">
          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>Uploading… {pct}%</p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: "var(--brand)" }} />
          </div>
        </div>
      )}

      {list.length === 0 && !files.loading ? (
        !readOnly && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="w-full rounded-xl px-4 py-5 text-center text-sm"
            style={{
              border: `2px dashed ${dragging ? "var(--brand)" : "var(--border)"}`,
              color: "var(--fg-subtle)",
              background: dragging ? "var(--brand-soft)" : "transparent",
            }}
          >
            Drop files here, or click to attach (PDF, Word, Excel, images…)
          </button>
        )
      ) : (
        <ul
          className="grid gap-1.5 rounded-xl p-1"
          style={{ outline: dragging ? "2px dashed var(--brand)" : undefined, background: dragging ? "var(--brand-soft)" : undefined }}
        >
          {list.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5" style={{ border: "1px solid var(--border)" }}>
              <Thumb a={a} />
              <div className="min-w-0 flex-1">
                <button
                  className="block max-w-full truncate text-left text-sm font-medium hover:underline"
                  style={{ color: "var(--brand)" }}
                  onClick={() => act(filesApi.open(a.id))}
                  title={`Open ${a.name}`}
                >
                  {a.name}
                </button>
                <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {[sizeLabel(a.size_bytes), day(a.created_at)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Menu
                label={<span aria-label={`Actions for ${a.name}`} className="px-1 text-lg leading-none">⋯</span>}
                items={[
                  { label: "Open", run: () => void act(filesApi.open(a.id)) },
                  { label: "Download", run: () => void act(filesApi.download(a.id)) },
                  ...(readOnly
                    ? []
                    : [
                        ...(isAuthoredDoc(a) ? [{ label: "Edit", run: () => setEditing({ id: a.id }) }] : []),
                        { label: "Rename", run: () => { setRenameError(null); setRenaming(a); } },
                        {
                          label: "Delete",
                          tone: "danger" as const,
                          run: () =>
                            confirm({
                              title: `Delete "${a.name}"?`,
                              body: "It moves to the trash and can be restored from Documents.",
                              confirmLabel: "Delete",
                              tone: "danger",
                              onConfirm: () => act(filesApi.remove(a.id), "Moved to trash"),
                            }),
                        },
                      ]),
                ]}
              />
            </li>
          ))}
          {!readOnly && dragging && (
            <li className="rounded-lg px-3 py-2 text-center text-xs font-semibold" style={{ color: "var(--brand)" }}>
              Drop to attach
            </li>
          )}
        </ul>
      )}

      <Modal open={renaming !== null} title="Rename file" onClose={() => setRenaming(null)}>
        {renaming && (
          <form onSubmit={submitRename} className="grid gap-4">
            <Field label="Name">
              <input name="name" className="input" required maxLength={300} defaultValue={renaming.name} autoFocus />
            </Field>
            {renameError && <ErrorNote message={renameError} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRenaming(null)}>Cancel</Button>
              <Button type="submit" variant="primary">Save</Button>
            </div>
          </form>
        )}
      </Modal>
      <DocEditor
        open={editing !== null}
        documentId={editing?.id ?? null}
        target={{ entity_type: entityType, entity_id: entityId, job_id: jobId ?? null }}
        onClose={() => setEditing(null)}
        onSaved={() => refresh()}
      />
      {dialog}
    </section>
  );
}

export default Attachments;
