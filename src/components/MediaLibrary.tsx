"use client";

/**
 * Photos & Videos, organised the way BuilderTrend does it: pick a home, then work in
 * folders (nested as deep as you like), each flagged for whether subs and the client
 * may see it. Upload by button or drag-and-drop, view full size, move, rename, and
 * delete to a trash that can be restored.
 *
 * Every image is fetched with the session token (media is never public), so thumbnails
 * and the viewer go through `api.mediaObjectUrl` rather than a plain <img src>.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { Icons } from "@/components/icons";
import { DocEditor, isAuthoredDoc } from "@/components/pkg/pkg_files/DocEditor";
import {
  FileActivityDialog,
  FilesSettingsDialog,
  FolderSharingDialog,
  PermissionChecks,
  sharedWith,
} from "@/components/pkg/pkg_files/FilesDialogs";
import { useToast } from "@/components/Toast";
import { EmptyState, ErrorNote, Field, Loading, Menu, Modal, PageHeader, day } from "@/components/ui";
import { api, http } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { DocumentRecord, MediaFolder, MediaFolderDetail, MediaKind } from "@/types/api";
import type { FolderPermissions, SharedFolder } from "@/types/pkg/pkg_files";

const COPY = {
  photo: {
    title: "Photos",
    one: "photo",
    many: "photos",
    subtitle: "Site and progress photos for each home, organised into folders and shared with subs or the client when you choose.",
    empty: "Upload, annotate and organise photos related to the job.",
    accept: "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif",
    ok: (f: File) => f.type.startsWith("image/") ? f.type !== "image/svg+xml" : /\.(heic|heif)$/i.test(f.name),
  },
  video: {
    title: "Videos",
    one: "video",
    many: "videos",
    subtitle: "Walkthroughs and site video for each home, organised into folders and shared with subs or the client when you choose.",
    empty: "Upload walkthroughs and site videos related to the job.",
    accept: "video/mp4,video/quicktime,video/webm,video/x-m4v,.mov,.m4v",
    ok: (f: File) => f.type.startsWith("video/") || /\.(mov|m4v|mp4|webm)$/i.test(f.name),
  },
  document: {
    title: "Documents",
    one: "document",
    many: "documents",
    subtitle: "Contracts, scopes, permits and paperwork for each home, organised into folders and shared with subs or the client when you choose.",
    empty: "Upload contracts, estimates, permits and other paperwork for the job.",
    accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.rtf,.txt,.csv,.dwg,.dxf,.zip,image/jpeg,image/png,image/webp,image/gif,.heic,.heif",
    ok: (f: File) => !/svg|html|xml|javascript/i.test(f.type) && !/\.(svg|html?|xml|js)$/i.test(f.name),
  },
} as const;

const BATCH = 20; // files per request (the server accepts up to 50)

function size(bytes: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** HEIC is stored but has no thumbnail and most browsers cannot display it. */
const isHeic = (d: DocumentRecord) => /hei[cf]/i.test(d.content_type ?? "");

/* ---------------------------------------------------------------- media image */

function AuthedImg({
  id,
  variant,
  alt,
  style,
  fallback,
}: {
  id: string;
  variant: "thumb" | "file";
  alt: string;
  style?: React.CSSProperties;
  fallback: ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    setUrl(null);
    setFailed(false);
    api
      .mediaObjectUrl(id, variant)
      .then((u) => {
        if (alive) {
          made = u;
          setUrl(u);
        } else URL.revokeObjectURL(u);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, variant]);

  if (failed) return <>{fallback}</>;
  if (!url) return <div className="skeleton" style={{ width: "100%", height: "100%" }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} style={style} onError={() => setFailed(true)} />;
}

function Placeholder({ kind, label }: { kind: MediaKind; label?: string }) {
  const Icon = kind === "video" ? Icons.videos : kind === "document" ? Icons.documents : Icons.photos;
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1" style={{ color: "var(--fg-subtle)" }}>
      <Icon size={30} />
      {label && <span className="text-[0.65rem] font-semibold uppercase tracking-wider">{label}</span>}
    </div>
  );
}

/* -------------------------------------------------------------------- lightbox */

function Lightbox({
  items,
  index,
  kind,
  onIndex,
  onClose,
  onDownload,
}: {
  items: DocumentRecord[];
  index: number;
  kind: MediaKind;
  onIndex: (i: number) => void;
  onClose: () => void;
  onDownload: (d: DocumentRecord) => void;
}) {
  const item = items[index];
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!item) return;
    let alive = true;
    let made: string | null = null;
    setUrl(null);
    setFailed(false);
    if (kind === "photo" && isHeic(item)) {
      setFailed(true);
      return;
    }
    api
      .mediaObjectUrl(item.id, "file")
      .then((u) => {
        if (alive) {
          made = u;
          setUrl(u);
        } else URL.revokeObjectURL(u);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [item, kind]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && index < items.length - 1) onIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, items.length, onClose, onIndex]);

  if (!item) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
      className="fixed inset-0 flex flex-col"
      style={{ zIndex: 100, background: "rgba(8, 12, 20, 0.92)" }}
      onClick={onClose}
    >
      <div className="flex items-center gap-3 px-4 py-3 text-sm text-white" onClick={(e) => e.stopPropagation()}>
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
        <span className="hidden opacity-70 sm:inline">
          {index + 1} / {items.length} · {size(item.size_bytes)} · {day(item.created_at)}
        </span>
        <button className="icon-btn" style={{ color: "#fff" }} onClick={() => onDownload(item)} aria-label="Download">
          <Icons.upload size={17} className="rotate-180" />
        </button>
        <button className="icon-btn" style={{ color: "#fff" }} onClick={onClose} aria-label="Close viewer">
          <Icons.close size={18} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 pb-6">
        {index > 0 && (
          <button
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-white"
            style={{ background: "rgba(255,255,255,0.12)" }}
            onClick={(e) => {
              e.stopPropagation();
              onIndex(index - 1);
            }}
            aria-label="Previous"
          >
            <Icons.chevron size={20} className="rotate-180" />
          </button>
        )}
        <div className="flex max-h-full max-w-full items-center justify-center" onClick={(e) => e.stopPropagation()}>
          {failed ? (
            <div className="rounded-xl p-8 text-center text-white" style={{ background: "rgba(255,255,255,0.08)" }}>
              <p className="font-medium">Preview not available for this file.</p>
              <p className="mt-1 text-sm opacity-70">Download it to view on your device.</p>
              <div className="mt-4">
                <Button variant="primary" icon="documents" onClick={() => onDownload(item)}>
                  Download
                </Button>
              </div>
            </div>
          ) : !url ? (
            <Loading label={`Loading ${kind}`} />
          ) : kind === "video" ? (
            <video src={url} controls autoPlay style={{ maxHeight: "78vh", maxWidth: "100%", borderRadius: 8 }} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={item.name}
              onError={() => setFailed(true)}
              style={{ maxHeight: "80vh", maxWidth: "100%", objectFit: "contain", borderRadius: 6 }}
            />
          )}
        </div>
        {index < items.length - 1 && (
          <button
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-white"
            style={{ background: "rgba(255,255,255,0.12)" }}
            onClick={(e) => {
              e.stopPropagation();
              onIndex(index + 1);
            }}
            aria-label="Next"
          >
            <Icons.chevron size={20} />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* --------------------------------------------------------------------- library */

type Dialog =
  | { type: "newFolder" }
  | { type: "renameFolder"; folder: MediaFolder }
  | { type: "renameFile"; file: DocumentRecord }
  | { type: "move"; ids: string[] }
  | null;

/**
 * `jobId` locks the library to one home (the job page's Files tab): no home picker and
 * no URL syncing. `embedded` renders a compact toolbar instead of the page header.
 */
export function MediaLibrary({
  kind,
  jobId: fixedJob,
  embedded = false,
  belowHeader,
}: {
  kind: MediaKind;
  jobId?: string;
  embedded?: boolean;
  /** Optional content placed directly under the page header (e.g. page tabs). */
  belowHeader?: ReactNode;
}) {
  const c = COPY[kind];
  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();

  const [ready, setReady] = useState(false);
  const [jobId, setJobId] = useState(fixedJob ?? ""); // "" = company-wide
  const [sharing, setSharing] = useState<SharedFolder | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [doc, setDoc] = useState<{ id: string | null } | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<"newest" | "oldest" | "name">("newest");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [nonce, setNonce] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [upload, setUpload] = useState<{ count: number; pct: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  // Restore where the user was: ?job=&folder= (shareable), else the last home used.
  useEffect(() => {
    if (fixedJob !== undefined) {
      setJobId(fixedJob);
      setFolderId(null);
      setReady(true);
      return;
    }
    const p = new URLSearchParams(window.location.search);
    let j = p.get("job");
    if (j === null) {
      try {
        j = window.localStorage.getItem(`builderiq_media_job_${kind}`);
      } catch {
        j = null;
      }
    }
    setJobId(j ?? "");
    setFolderId(p.get("folder"));
    try {
      const v = window.localStorage.getItem("builderiq_media_view");
      if (v === "grid" || v === "list") setView(v);
    } catch {
      /* default view */
    }
    setReady(true);
  }, [kind, fixedJob]);

  useEffect(() => {
    if (!ready || fixedJob !== undefined) return;
    const p = new URLSearchParams();
    if (jobId) p.set("job", jobId);
    if (folderId) p.set("folder", folderId);
    const q = p.toString();
    window.history.replaceState(null, "", q ? `?${q}` : window.location.pathname);
    try {
      window.localStorage.setItem(`builderiq_media_job_${kind}`, jobId);
    } catch {
      /* not worth failing over */
    }
  }, [ready, jobId, folderId, kind, fixedJob]);

  useEffect(() => setSelected(new Set()), [jobId, folderId, trash]);

  const jobs = useAsync(() => api.jobOptions(), []);
  const folders = useAsync<MediaFolder[]>(
    () =>
      !ready || trash
        ? Promise.resolve([])
        : api.mediaFolders({ kind, job_id: jobId || undefined, parent_id: folderId || undefined }),
    [ready, kind, jobId, folderId, trash, nonce],
  );
  const files = useAsync<DocumentRecord[]>(
    () =>
      !ready
        ? Promise.resolve([])
        : api.listMedia({
            kind,
            job_id: jobId || undefined,
            folder_id: trash ? undefined : folderId || undefined,
            trash,
          }),
    [ready, kind, jobId, folderId, trash, nonce],
  );
  const detail = useAsync<MediaFolderDetail | null>(
    () => (ready && folderId ? api.mediaFolder(folderId) : Promise.resolve(null)),
    [ready, folderId, nonce],
  );

  // A shared link to a folder that was deleted, or that belongs to another home. Only
  // reconcile against a detail that matches the CURRENT folder — otherwise a stale
  // detail from the previous home would snap the home picker back after a switch.
  useEffect(() => {
    if (folderId && detail.error && !detail.loading) setFolderId(null);
    if (detail.data && detail.data.id === folderId && (detail.data.job_id ?? "") !== jobId) {
      if (fixedJob !== undefined) setFolderId(null);
      else setJobId(detail.data.job_id ?? "");
    }
  }, [detail.data, detail.error, detail.loading, folderId, jobId, fixedJob]);

  const sorted = useMemo(() => {
    const list = [...(files.data ?? [])];
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "oldest") list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    else list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return list;
  }, [files.data, sort]);

  const homeName = useMemo(() => {
    const j = (jobs.data ?? []).find((x) => x.id === jobId);
    return j ? `${j.job_number} · ${j.display_name ?? j.name ?? j.elevation ?? ""}`.replace(/ · $/, "") : "Company-wide";
  }, [jobs.data, jobId]);

  const here = detail.data?.name ?? homeName;

  /* ------------------------------------------------------------------ actions */

  // Photos/videos open in the in-page viewer; documents open in a new tab (the
  // browser's PDF/image viewer, or a download for Office files).
  const openItem = (i: number) => {
    const d = sorted[i];
    if (!d) return;
    if (isAuthoredDoc(d)) {
      if (trash) filesPkg.openDoc(d.id).catch((e) => toast.error("Could not open", e instanceof Error ? e.message : undefined));
      else setDoc({ id: d.id });
      return;
    }
    if (kind === "document") {
      http.openInTab(`/media/${d.id}/file`).catch((e) => toast.error("Could not open", e instanceof Error ? e.message : undefined));
    } else setLightbox(i);
  };

  async function doUpload(list: File[]) {
    if (trash) return;
    const accepted = list.filter(c.ok);
    const skipped = list.length - accepted.length;
    if (skipped)
      toast.error(`${skipped} file${skipped === 1 ? "" : "s"} skipped`, `Only ${c.many} can be uploaded here.`);
    if (!accepted.length) return;
    const total = accepted.reduce((s, f) => s + f.size, 0) || 1;
    let sent = 0;
    setUpload({ count: accepted.length, pct: 0 });
    try {
      for (let i = 0; i < accepted.length; i += BATCH) {
        const batch = accepted.slice(i, i + BATCH);
        const bytes = batch.reduce((s, f) => s + f.size, 0);
        await api.uploadMedia(batch, { kind, job_id: jobId || null, folder_id: folderId }, (fr) =>
          setUpload({ count: accepted.length, pct: Math.min(99, Math.round(((sent + fr * bytes) / total) * 100)) }),
        );
        sent += bytes;
      }
      toast.success(`${accepted.length} ${accepted.length === 1 ? c.one : c.many} uploaded`, `Into ${here}`);
    } catch (e) {
      toast.error("Upload failed", e instanceof Error ? e.message : undefined);
    } finally {
      setUpload(null);
      refresh();
    }
  }

  async function download(d: DocumentRecord) {
    try {
      const url = await api.mediaObjectUrl(d.id, "file");
      const a = document.createElement("a");
      a.href = url;
      a.download = d.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) {
      toast.error("Download failed", e instanceof Error ? e.message : undefined);
    }
  }

  async function run<T>(p: Promise<T>, ok: string, detailText?: string) {
    try {
      await p;
      toast.success(ok, detailText);
    } catch (e) {
      toast.error("That didn't work", e instanceof Error ? e.message : undefined);
    } finally {
      refresh();
    }
  }

  const trashFiles = (ids: string[]) =>
    run(api.trashMedia(ids), `${ids.length} moved to trash`, "Restore them from View trash.");
  const restoreFiles = (ids: string[]) => run(api.restoreMedia(ids), `${ids.length} restored`);
  const purgeFiles = (ids: string[]) =>
    confirm({
      title: `Delete ${ids.length} ${ids.length === 1 ? c.one : c.many} forever?`,
      body: "This permanently removes the files. It cannot be undone.",
      confirmLabel: "Delete forever",
      tone: "danger",
      onConfirm: () => run(api.purgeMedia(ids), "Deleted permanently"),
    });

  const deleteFolder = (f: MediaFolder) =>
    confirm({
      title: `Delete "${f.name}"?`,
      body: (
        <>
          {f.folder_count > 0 && <>Its {f.folder_count} sub-folder{f.folder_count === 1 ? "" : "s"} will be deleted too. </>}
          Any {c.many} inside move to the trash, where they can be restored.
        </>
      ),
      confirmLabel: "Delete folder",
      tone: "danger",
      onConfirm: () =>
        run(api.deleteMediaFolder(f.id), "Folder deleted", f.file_count ? `${c.title} moved to trash.` : undefined),
    });

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allSelected = sorted.length > 0 && sorted.every((d) => selected.has(d.id));
  const ids = [...selected];

  /* -------------------------------------------------------------- drag & drop */

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const dnd = trash
    ? {}
    : {
        onDragEnter: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          dragDepth.current += 1;
          setDragging(true);
        },
        onDragLeave: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        },
        onDragOver: (e: DragEvent) => {
          if (hasFiles(e)) e.preventDefault();
        },
        onDrop: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          void doUpload(Array.from(e.dataTransfer.files));
        },
      };

  /* ------------------------------------------------------------------- render */

  const loading = !ready || (folders.loading && !folders.data) || (files.loading && !files.data);
  const folderList = folders.data ?? [];
  const nothingHere = !loading && folderList.length === 0 && sorted.length === 0;

  const headerActions = trash ? (
    <Button variant="ghost" icon="chevron" onClick={() => setTrash(false)}>
      Back to {c.title.toLowerCase()}
    </Button>
  ) : (
    <>
      <Button variant="ghost" onClick={() => setShowActivity(true)}>
        Activity
      </Button>
      {!embedded && (
        <Button variant="ghost" onClick={() => setShowSettings(true)}>
          Settings
        </Button>
      )}
      <Button variant="ghost" icon="trash" onClick={() => setTrash(true)}>
        View trash
      </Button>
      <Button variant="ghost" icon="folderPlus" onClick={() => setDialog({ type: "newFolder" })}>
        Folder
      </Button>
      {kind === "document" && (
        <Button variant="ghost" icon="documents" onClick={() => setDoc({ id: null })}>
          New doc
        </Button>
      )}
      <Button variant="primary" icon="upload" onClick={() => fileInput.current?.click()}>
        Upload
      </Button>
    </>
  );

  return (
    <div {...dnd} className="relative" style={{ minHeight: embedded ? "40vh" : "60vh" }}>
      {embedded ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-base font-semibold">{trash ? `${c.title} — Trash` : c.title}</h2>
          {headerActions}
        </div>
      ) : (
        <PageHeader
          title={trash ? `${c.title} — Trash` : c.title}
          subtitle={trash ? `Deleted ${c.many} for ${homeName}. Restore them, or delete them forever.` : c.subtitle}
          action={headerActions}
        />
      )}
      {belowHeader}
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={c.accept}
        className="hidden"
        aria-label={`Choose ${c.many} to upload`}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          void doUpload(list);
        }}
      />

      {/* ---- home + breadcrumb + view controls */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {fixedJob === undefined && (
        <label className="flex items-center gap-2 text-sm">
          <span style={{ color: "var(--fg-muted)" }}>Home</span>
          <select
            className="input"
            style={{ width: "auto", minWidth: 220, maxWidth: "100%" }}
            value={jobId}
            onChange={(e) => {
              setJobId(e.target.value);
              setFolderId(null);
            }}
            aria-label="Choose a home"
          >
            <option value="">Company-wide (no home)</option>
            {(jobs.data ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.job_number}
                {(j.display_name ?? j.name ?? j.elevation) ? ` · ${j.display_name ?? j.name ?? j.elevation}` : ""}
              </option>
            ))}
          </select>
        </label>
        )}

        <nav aria-label="Folder path" className="flex min-w-[10rem] flex-1 flex-wrap items-center gap-1 text-sm">
          <button
            className="font-medium hover:underline"
            style={{ color: folderId || trash ? "var(--brand)" : "var(--fg)" }}
            onClick={() => {
              setTrash(false);
              setFolderId(null);
            }}
          >
            {c.title}
          </button>
          {!trash &&
            (detail.data?.path ?? []).map((p, i, arr) => (
              <span key={p.id} className="flex items-center gap-1">
                <span style={{ color: "var(--fg-subtle)" }}>/</span>
                {i === arr.length - 1 ? (
                  <span className="font-medium">{p.name}</span>
                ) : (
                  <button className="hover:underline" style={{ color: "var(--brand)" }} onClick={() => setFolderId(p.id)}>
                    {p.name}
                  </button>
                )}
              </span>
            ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <select
            className="input"
            style={{ width: "auto" }}
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            aria-label="Sort by"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name</option>
          </select>
          <div className="flex shrink-0 overflow-hidden rounded-lg" style={{ border: "1px solid var(--border)" }}>
            {(["grid", "list"] as const).map((v) => {
              const Icon = v === "grid" ? Icons.grid : Icons.list;
              return (
                <button
                  key={v}
                  className="px-2.5 py-1.5"
                  aria-label={`${v} view`}
                  aria-pressed={view === v}
                  style={{
                    background: view === v ? "var(--brand-soft)" : "transparent",
                    color: view === v ? "var(--brand)" : "var(--fg-muted)",
                  }}
                  onClick={() => {
                    setView(v);
                    try {
                      window.localStorage.setItem("builderiq_media_view", v);
                    } catch {
                      /* fine */
                    }
                  }}
                >
                  <Icon size={16} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {(folders.error || files.error) && <ErrorNote message={folders.error || files.error || ""} />}

      {/* ---- selection bar */}
      {selected.size > 0 && (
        <div
          className="sticky top-0 mb-4 flex flex-wrap items-center gap-2 rounded-xl px-4 py-2.5"
          style={{ zIndex: 20, background: "var(--brand-soft)", border: "1px solid var(--border)" }}
        >
          <span className="text-sm font-medium">{selected.size} selected</span>
          <span className="flex-1" />
          {trash ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => restoreFiles(ids)}>
                Restore
              </Button>
              <Button size="sm" variant="danger" onClick={() => purgeFiles(ids)}>
                Delete forever
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" icon="folder" onClick={() => setDialog({ type: "move", ids })}>
                Move to…
              </Button>
              <Button size="sm" variant="danger" icon="trash" onClick={() => trashFiles(ids)}>
                Move to trash
              </Button>
            </>
          )}
          <Button size="sm" variant="subtle" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}

      {loading ? (
        <Loading label={`Loading ${c.many}`} />
      ) : nothingHere ? (
        trash ? (
          <EmptyState title="Trash is empty" hint={`Deleted ${c.many} for ${homeName} appear here.`} />
        ) : (
          <div
            className="rounded-2xl"
            style={{ border: "2px dashed var(--border)", background: "var(--surface)" }}
          >
            <EmptyState
              title={`Add a ${c.one}`}
              hint={`${c.empty} Drag files here, or use Upload. Create folders (Progress, Issues, Review…) to keep them organised.`}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" icon="upload" onClick={() => fileInput.current?.click()}>
                    Upload {c.many}
                  </Button>
                  <Button variant="ghost" icon="folderPlus" onClick={() => setDialog({ type: "newFolder" })}>
                    New folder
                  </Button>
                </div>
              }
            />
          </div>
        )
      ) : (
        <>
          {/* ---- folders */}
          {folderList.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
                Folders
              </h2>
              <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                {folderList.map((f) => (
                  <div
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    className="media-folder card cursor-pointer p-4"
                    onClick={() => setFolderId(f.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setFolderId(f.id);
                      }
                    }}
                    aria-label={`Open folder ${f.name}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate font-semibold">{f.name}</p>
                      <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <Menu
                          label={<span aria-label={`Actions for ${f.name}`} className="px-1 text-lg leading-none">⋯</span>}
                          items={[
                            { label: "Open", run: () => setFolderId(f.id) },
                            { label: "Rename", run: () => setDialog({ type: "renameFolder", folder: f }) },
                            { label: "Sharing & permissions…", run: () => setSharing(f as SharedFolder) },
                            {
                              label: f.visible_to_subs ? "Hide from subs" : "Share with subs",
                              run: () =>
                                run(
                                  api.updateMediaFolder(f.id, { visible_to_subs: !f.visible_to_subs }),
                                  f.visible_to_subs ? "Hidden from subs" : "Shared with subs",
                                ),
                            },
                            {
                              label: f.visible_to_owner ? "Hide from client" : "Share with client",
                              run: () =>
                                run(
                                  api.updateMediaFolder(f.id, { visible_to_owner: !f.visible_to_owner }),
                                  f.visible_to_owner ? "Hidden from client" : "Shared with client",
                                ),
                            },
                            { label: "Delete folder", run: () => deleteFolder(f), tone: "danger" },
                          ]}
                        />
                      </div>
                    </div>
                    <p className="mt-1 truncate text-xs" style={{ color: "var(--fg-subtle)" }} title="Shared with">
                      Shared with: {sharedWith(f as SharedFolder)}
                    </p>
                    <div className="mt-3 flex items-end justify-between">
                      <span style={{ color: "#d4a017" }}>
                        <Icons.folder size={30} />
                      </span>
                      <div className="flex items-center gap-2" style={{ color: "var(--fg-subtle)" }}>
                        <span className="text-xs">
                          {f.file_count} {f.file_count === 1 ? c.one : c.many}
                          {f.folder_count ? ` · ${f.folder_count} folder${f.folder_count === 1 ? "" : "s"}` : ""}
                        </span>
                        {f.visible_to_subs && (
                          <span title="Visible to subs" aria-label="Visible to subs">
                            <Icons.hammer size={15} />
                          </span>
                        )}
                        {f.visible_to_owner && (
                          <span title="Visible to client" aria-label="Visible to client">
                            <Icons.house size={15} />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ---- files */}
          {sorted.length > 0 && (
            <section>
              <div className="mb-2 flex items-center gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
                  {c.title} · {sorted.length}
                </h2>
                <label className="flex items-center gap-1.5 text-xs" style={{ color: "var(--fg-muted)" }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(sorted.map((d) => d.id)))}
                  />
                  Select all
                </label>
              </div>

              {view === "grid" ? (
                <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))" }}>
                  {sorted.map((d, i) => {
                    const on = selected.has(d.id);
                    return (
                      <figure
                        key={d.id}
                        className="media-tile card overflow-hidden"
                        style={{ outline: on ? "2px solid var(--brand)" : undefined }}
                      >
                        <div className="relative" style={{ aspectRatio: "4 / 3", background: "var(--surface-2)" }}>
                          <button
                            className="absolute inset-0 block h-full w-full"
                            onClick={() => openItem(i)}
                            aria-label={`View ${d.name}`}
                          >
                            {kind === "photo" && !isHeic(d) ? (
                              <AuthedImg
                                id={d.id}
                                variant="thumb"
                                alt={d.name}
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                fallback={<Placeholder kind={kind} />}
                              />
                            ) : (
                              <Placeholder kind={kind} label={kind === "video" ? "Play" : kind === "document" ? (d.name.split(".").pop() ?? "file").toUpperCase().slice(0, 4) : "HEIC"} />
                            )}
                          </button>
                          <input
                            type="checkbox"
                            className="media-check absolute left-2 top-2 h-4 w-4"
                            style={{ opacity: on || selected.size ? 1 : undefined }}
                            checked={on}
                            onChange={() => toggle(d.id)}
                            aria-label={`Select ${d.name}`}
                          />
                        </div>
                        <figcaption className="flex items-start gap-1 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium" title={d.name}>
                              {d.name}
                            </p>
                            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                              {day(d.created_at)} · {size(d.size_bytes)}
                            </p>
                          </div>
                          <FileMenu
                            d={d}
                            trash={trash}
                            onOpen={() => openItem(i)}
                            onPrint={isAuthoredDoc(d) ? () => void filesPkg.openDoc(d.id) : undefined}
                            onDownload={() => download(d)}
                            onRename={() => setDialog({ type: "renameFile", file: d })}
                            onMove={() => setDialog({ type: "move", ids: [d.id] })}
                            onTrash={() => trashFiles([d.id])}
                            onRestore={() => restoreFiles([d.id])}
                            onPurge={() => purgeFiles([d.id])}
                          />
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              ) : (
                <div className="card overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr style={{ color: "var(--fg-subtle)", borderBottom: "1px solid var(--border)" }}>
                        <th className="w-8 px-3 py-2" />
                        <th className="px-3 py-2 text-left font-medium">Name</th>
                        <th className="px-3 py-2 text-left font-medium">Uploaded</th>
                        <th className="px-3 py-2 text-right font-medium">Size</th>
                        <th className="w-10 px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((d, i) => (
                        <tr key={d.id} style={{ borderBottom: "1px solid var(--border)" }}>
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={selected.has(d.id)}
                              onChange={() => toggle(d.id)}
                              aria-label={`Select ${d.name}`}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button className="font-medium hover:underline" style={{ color: "var(--brand)" }} onClick={() => openItem(i)}>
                              {d.name}
                            </button>
                          </td>
                          <td className="px-3 py-2" style={{ color: "var(--fg-muted)" }}>
                            {day(d.created_at)}
                          </td>
                          <td className="px-3 py-2 text-right" style={{ color: "var(--fg-muted)" }}>
                            {size(d.size_bytes)}
                          </td>
                          <td className="px-3 py-2">
                            <FileMenu
                              d={d}
                              trash={trash}
                              onOpen={() => openItem(i)}
                              onPrint={isAuthoredDoc(d) ? () => void filesPkg.openDoc(d.id) : undefined}
                              onDownload={() => download(d)}
                              onRename={() => setDialog({ type: "renameFile", file: d })}
                              onMove={() => setDialog({ type: "move", ids: [d.id] })}
                              onTrash={() => trashFiles([d.id])}
                              onRestore={() => restoreFiles([d.id])}
                              onPurge={() => purgeFiles([d.id])}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {!trash && sorted.length === 0 && folderList.length > 0 && (
            <p className="mt-2 text-sm" style={{ color: "var(--fg-subtle)" }}>
              No {c.many} at this level yet — open a folder, or drop files here to add them to <b>{here}</b>.
            </p>
          )}
        </>
      )}

      {/* ---- drop overlay */}
      {dragging && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl"
          style={{ zIndex: 30, background: "color-mix(in srgb, var(--brand) 12%, transparent)", border: "2px dashed var(--brand)" }}
        >
          <div className="rounded-xl px-5 py-3 text-sm font-semibold shadow-lg" style={{ background: "var(--surface)", color: "var(--brand)" }}>
            Drop to upload to {here}
          </div>
        </div>
      )}

      {/* ---- upload progress */}
      {upload && (
        <div
          className="fixed bottom-5 right-5 w-72 rounded-xl p-4 shadow-lg"
          style={{ zIndex: 60, background: "var(--surface)", border: "1px solid var(--border)" }}
          role="status"
          aria-live="polite"
        >
          <p className="text-sm font-medium">
            Uploading {upload.count} {upload.count === 1 ? c.one : c.many}… {upload.pct}%
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${upload.pct}%`, background: "var(--brand)" }} />
          </div>
        </div>
      )}

      {lightbox !== null && sorted[lightbox] && (
        <Lightbox
          items={sorted}
          index={lightbox}
          kind={kind}
          onIndex={setLightbox}
          onClose={() => setLightbox(null)}
          onDownload={download}
        />
      )}

      <FolderDialog
        dialog={dialog}
        kind={kind}
        jobId={jobId}
        folderId={folderId}
        where={here}
        onClose={() => setDialog(null)}
        onDone={(msg) => {
          setDialog(null);
          setSelected(new Set());
          toast.success(msg);
          refresh();
        }}
      />
      <FolderSharingDialog
        folder={sharing}
        onClose={() => setSharing(null)}
        onSaved={() => {
          setSharing(null);
          refresh();
        }}
      />
      <FilesSettingsDialog open={showSettings} onClose={() => setShowSettings(false)} />
      <FileActivityDialog
        open={showActivity}
        jobId={jobId || null}
        kind={kind}
        title={`${c.title} activity — ${homeName}`}
        onClose={() => setShowActivity(false)}
      />
      <DocEditor
        open={doc !== null}
        documentId={doc?.id ?? null}
        target={{ job_id: jobId || null, folder_id: folderId }}
        onClose={() => setDoc(null)}
        onSaved={() => refresh()}
      />
      {confirmDialog}
    </div>
  );
}

/* ------------------------------------------------------------------ file menu */

function FileMenu({
  d,
  trash,
  onOpen,
  onPrint,
  onDownload,
  onRename,
  onMove,
  onTrash,
  onRestore,
  onPurge,
}: {
  d: DocumentRecord;
  trash: boolean;
  onOpen: () => void;
  onPrint?: () => void;
  onDownload: () => void;
  onRename: () => void;
  onMove: () => void;
  onTrash: () => void;
  onRestore: () => void;
  onPurge: () => void;
}) {
  return (
    <Menu
      label={<span aria-label={`Actions for ${d.name}`} className="px-1 text-lg leading-none">⋯</span>}
      items={
        trash
          ? [
              { label: "Restore", run: onRestore },
              { label: "Delete forever", run: onPurge, tone: "danger" as const },
            ]
          : onPrint
            ? [
                { label: "Edit", run: onOpen },
                { label: "Open printable", run: onPrint },
                { label: "Rename", run: onRename },
                { label: "Move to folder…", run: onMove },
                { label: "Move to trash", run: onTrash, tone: "danger" as const },
              ]
            : [
              { label: "View", run: onOpen },
              { label: "Download", run: onDownload },
              { label: "Rename", run: onRename },
              { label: "Move to folder…", run: onMove },
              { label: "Move to trash", run: onTrash, tone: "danger" as const },
            ]
      }
    />
  );
}

/* ---------------------------------------------- new / rename / move dialogs */

function FolderDialog({
  dialog,
  kind,
  jobId,
  folderId,
  where,
  onClose,
  onDone,
}: {
  dialog: Dialog;
  kind: MediaKind;
  jobId: string;
  folderId: string | null;
  where: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [perms, setPerms] = useState<FolderPermissions>({
    visible_to_subs: false,
    visible_to_owner: false,
    upload_subs: false,
    upload_owner: false,
  });
  // New folders start from the company's default permissions (Files settings).
  useEffect(() => {
    if (dialog?.type !== "newFolder") return;
    let alive = true;
    filesPkg
      .settings()
      .then((s) => {
        if (!alive) return;
        const k: "photos" | "videos" | "documents" = kind === "photo" ? "photos" : kind === "video" ? "videos" : "documents";
        setPerms({
          visible_to_subs: s[`default_sub_view_${k}`],
          visible_to_owner: s[`default_owner_view_${k}`],
          upload_subs: k === "videos" ? false : k === "photos" ? s.default_sub_upload_photos : s.default_sub_upload_documents,
          upload_owner: k === "videos" ? false : k === "photos" ? s.default_owner_upload_photos : s.default_owner_upload_documents,
        });
      })
      .catch(() => {
        /* fall back to internal-only */
      });
    return () => {
      alive = false;
    };
  }, [dialog?.type, kind]);
  const tree = useAsync<MediaFolder[]>(
    () =>
      dialog?.type === "move"
        ? api.mediaFolderTree({ kind, job_id: jobId || undefined })
        : Promise.resolve([]),
    [dialog?.type, kind, jobId],
  );

  useEffect(() => {
    setError(null);
    setBusy(false);
  }, [dialog]);

  // Flatten the tree depth-first so sub-folders sit indented under their parent.
  const options = useMemo(() => {
    const all = tree.data ?? [];
    const kids = new Map<string | null, MediaFolder[]>();
    for (const f of all) {
      const k = f.parent_id ?? null;
      kids.set(k, [...(kids.get(k) ?? []), f]);
    }
    const out: { id: string; label: string }[] = [];
    const walk = (parent: string | null, depth: number) => {
      for (const f of kids.get(parent) ?? []) {
        out.push({ id: f.id, label: `${"   ".repeat(depth)}${depth ? "└ " : ""}${f.name}` });
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [tree.data]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dialog) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      if (dialog.type === "newFolder") {
        const name = String(form.get("name") ?? "").trim();
        await filesPkg.createFolder({
          name,
          kind,
          job_id: jobId || null,
          parent_id: folderId,
          ...perms,
        });
        onDone(`Folder "${name}" created`);
      } else if (dialog.type === "renameFolder") {
        await api.updateMediaFolder(dialog.folder.id, { name: String(form.get("name") ?? "").trim() });
        onDone("Folder renamed");
      } else if (dialog.type === "renameFile") {
        await api.renameMedia(dialog.file.id, String(form.get("name") ?? "").trim());
        onDone("Renamed");
      } else if (dialog.type === "move") {
        const target = String(form.get("target") ?? "");
        await api.moveMedia(dialog.ids, target || null);
        onDone(`${dialog.ids.length} moved`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  const title =
    dialog?.type === "newFolder"
      ? `New folder in ${where}`
      : dialog?.type === "renameFolder"
        ? "Rename folder"
        : dialog?.type === "renameFile"
          ? "Rename"
          : dialog?.type === "move"
            ? `Move ${dialog.ids.length} to…`
            : "";

  return (
    <Modal open={dialog !== null} title={title} onClose={onClose}>
      {dialog && (
        <form onSubmit={submit} className="grid gap-4">
          {(dialog.type === "newFolder" || dialog.type === "renameFolder" || dialog.type === "renameFile") && (
            <Field label="Name">
              <input
                name="name"
                className="input"
                required
                maxLength={dialog.type === "renameFile" ? 300 : 200}
                autoFocus
                defaultValue={
                  dialog.type === "renameFolder"
                    ? dialog.folder.name
                    : dialog.type === "renameFile"
                      ? dialog.file.name
                      : ""
                }
                placeholder={dialog.type === "newFolder" ? "e.g. Progress, Issues, Review" : undefined}
              />
            </Field>
          )}
          {dialog.type === "newFolder" && (
            <div className="grid gap-2">
              <p className="text-sm font-medium">Who can see it</p>
              <PermissionChecks value={perms} onChange={setPerms} kind={kind} />
              <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                Leave everything off to keep the folder internal to your team.
              </p>
            </div>
          )}
          {dialog.type === "move" &&
            (tree.loading ? (
              <Loading label="Loading folders" />
            ) : (
              <Field label="Destination">
                <select name="target" className="input" defaultValue={folderId ?? ""}>
                  <option value="">Top level (no folder)</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {dialog.type === "newFolder" ? "Create folder" : dialog.type === "move" ? "Move" : "Save"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
