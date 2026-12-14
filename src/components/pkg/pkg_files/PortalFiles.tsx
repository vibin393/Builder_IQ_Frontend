"use client";

/**
 * Shared files as a homeowner or trade sees them (POR-01 / POR-02).
 *
 *   <PortalFiles audience="owner" kind="photo" />    my-home/photos
 *   <PortalFiles audience="trade" kind="document" /> portal/files
 *   <PortalPlans audience="trade" />                 shared plan sets + specs
 *
 * Only folders the builder shared with this audience, on this person's own jobs, are
 * listed (the server enforces it). Folders that allow uploads get an Upload button.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/Button";
import { Icons } from "@/components/icons";
import { PlanViewer } from "@/components/pkg/pkg_files/PlanViewer";
import { useToast } from "@/components/Toast";
import { Badge, EmptyState, ErrorNote, Loading, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { portalFiles } from "@/lib/pkg/pkg_files";
import type { MediaKind } from "@/types/api";
import type { PortalAudience, PortalFile, PortalFolder, PortalPlanSet } from "@/types/pkg/pkg_files";

const ACCEPT: Record<MediaKind, string> = {
  photo: "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif",
  video: "video/mp4,video/quicktime,video/webm,.mov,.m4v",
  document: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.rtf,.txt,.csv,.dwg,.dxf,.zip,image/jpeg,image/png,.heic",
};
const NOUN: Record<MediaKind, string> = { photo: "photos", video: "videos", document: "documents" };

function sizeLabel(b: number | null) {
  if (!b) return "";
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function Thumb({ audience, file }: { audience: PortalAudience; file: PortalFile }) {
  const [url, setUrl] = useState<string | null>(null);
  const isImg = /^image\/(jpeg|png|webp|gif)/.test(file.content_type ?? "");
  useEffect(() => {
    if (!isImg) return;
    let alive = true;
    let made: string | null = null;
    portalFiles
      .objectUrl(audience, file.id, "thumb")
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
  }, [audience, file.id, isImg]);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={file.name} className="h-full w-full object-cover" />;
  }
  const ext = (file.name.split(".").pop() ?? "file").toUpperCase().slice(0, 4);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1" style={{ color: "var(--fg-subtle)" }}>
      {file.content_type?.startsWith("video/") ? <Icons.videos size={28} /> : <Icons.documents size={28} />}
      <span className="text-[0.65rem] font-semibold">{ext}</span>
    </div>
  );
}

export function PortalFiles({ audience, kind, title }: { audience: PortalAudience; kind: MediaKind; title?: string }) {
  const toast = useToast();
  const [nonce, setNonce] = useState(0);
  const folders = useAsync(() => portalFiles.folders(audience, kind), [audience, kind, nonce]);
  const [openId, setOpenId] = useState<string | null>(null);
  const files = useAsync(
    () => (openId ? portalFiles.files(audience, openId) : Promise.resolve([] as PortalFile[])),
    [audience, openId, nonce],
  );
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);

  const list = useMemo(() => folders.data ?? [], [folders.data]);
  const current: PortalFolder | undefined = list.find((f) => f.id === openId);
  const byJob = useMemo(() => {
    const m = new Map<string, PortalFolder[]>();
    for (const f of list) m.set(f.job_label, [...(m.get(f.job_label) ?? []), f]);
    return [...m.entries()];
  }, [list]);

  async function upload(chosen: File[]) {
    if (!current || !chosen.length) return;
    setPct(0);
    try {
      await portalFiles.upload(audience, current.id, chosen, (f) => setPct(Math.min(99, Math.round(f * 100))));
      toast.success(`${chosen.length} file${chosen.length === 1 ? "" : "s"} uploaded`, `Into ${current.name}`);
      setNonce((n) => n + 1);
    } catch (e) {
      toast.error("Upload failed", e instanceof Error ? e.message : undefined);
    } finally {
      setPct(null);
    }
  }

  const open = (f: PortalFile) =>
    portalFiles.open(audience, f.id).catch((e) => toast.error("Could not open", e instanceof Error ? e.message : undefined));

  if (folders.loading && !folders.data) return <Loading label={`Loading ${NOUN[kind]}`} />;
  if (folders.error) return <ErrorNote message={folders.error} />;

  if (!current) {
    return list.length === 0 ? (
      <EmptyState
        title={`No shared ${NOUN[kind]} yet`}
        hint={`Your builder hasn't shared any ${NOUN[kind]} folders with you yet. They'll appear here when they do.`}
      />
    ) : (
      <div className="grid gap-6">
        {byJob.map(([job, fs]) => (
          <section key={job}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
              {job}
            </h2>
            <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
              {fs.map((f) => (
                <button
                  key={f.id}
                  className="card p-4 text-left"
                  onClick={() => setOpenId(f.id)}
                  aria-label={`Open folder ${f.name}`}
                >
                  <p className="truncate font-semibold">{f.name}</p>
                  <div className="mt-3 flex items-end justify-between">
                    <span style={{ color: "#d4a017" }}>
                      <Icons.folder size={28} />
                    </span>
                    <span className="flex items-center gap-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {f.file_count} {f.file_count === 1 ? "file" : "files"}
                      {f.can_upload && <Badge tone="brand">You can upload</Badge>}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  const items = files.data ?? [];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className="text-sm font-medium hover:underline" style={{ color: "var(--brand)" }} onClick={() => setOpenId(null)}>
          {title ?? "All folders"}
        </button>
        <span style={{ color: "var(--fg-subtle)" }}>/</span>
        <span className="text-sm font-semibold">{current.name}</span>
        <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
          {current.job_label}
        </span>
        <span className="flex-1" />
        {current.can_upload && (
          <Button variant="primary" icon="upload" onClick={() => input.current?.click()}>
            Upload {NOUN[kind]}
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT[kind]}
        className="hidden"
        aria-label={`Choose ${NOUN[kind]} to upload`}
        onChange={(e) => {
          const l = Array.from(e.target.files ?? []);
          e.target.value = "";
          void upload(l);
        }}
      />
      {pct !== null && (
        <p className="mb-2 text-sm" role="status">
          Uploading… {pct}%
        </p>
      )}
      {files.error && <ErrorNote message={files.error} />}
      {files.loading && !files.data ? (
        <Loading label="Loading files" />
      ) : items.length === 0 ? (
        <EmptyState
          title="This folder is empty"
          hint={current.can_upload ? `Use Upload to add ${NOUN[kind]} for your builder.` : "Nothing has been shared here yet."}
        />
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))" }}>
          {items.map((f) => (
            <figure key={f.id} className="card overflow-hidden">
              <button className="block w-full" style={{ aspectRatio: "4 / 3", background: "var(--surface-2)" }} onClick={() => void open(f)} aria-label={`View ${f.name}`}>
                <Thumb audience={audience} file={f} />
              </button>
              <figcaption className="flex items-start gap-1 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={f.name}>
                    {f.name}
                  </p>
                  <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {[day(f.created_at), sizeLabel(f.size_bytes), f.mine ? "Uploaded by you" : ""].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <button className="icon-btn" aria-label={`Download ${f.name}`} onClick={() => void portalFiles.download(audience, f.id)}>
                  <Icons.upload size={15} className="rotate-180" />
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

export function PortalPlans({ audience }: { audience: PortalAudience }) {
  const data = useAsync(() => portalFiles.plans(audience), [audience]);
  const [view, setView] = useState<{ set: PortalPlanSet; i: number } | null>(null);
  if (data.loading && !data.data) return <Loading label="Loading plans" />;
  if (data.error) return <ErrorNote message={data.error} />;
  const sets = data.data?.sets ?? [];
  const specs = data.data?.specs ?? [];
  if (!sets.length && !specs.length)
    return <EmptyState title="No plans shared yet" hint="Plans and specs your builder shares with you will appear here." />;
  return (
    <div className="grid gap-6">
      {sets.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold">Plans</h2>
          <div className="grid gap-3">
            {sets.map((s) => (
              <div key={s.id} className="card p-4">
                <p className="font-semibold">
                  {s.name} <span style={{ color: "var(--fg-subtle)" }}>· rev {s.revision} · {s.job_label}</span>
                </p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {s.sheets.map((d, i) => (
                    <li key={d.id}>
                      <button
                        className="rounded-lg px-2.5 py-1 text-sm hover:underline"
                        style={{ border: "1px solid var(--border)", color: "var(--brand)" }}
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
        </section>
      )}
      {specs.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold">Specifications</h2>
          <div className="grid gap-2">
            {specs.map((s) => (
              <details key={s.id} className="card p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  {s.section} · {s.title} <span style={{ color: "var(--fg-subtle)" }}>rev {s.revision}{s.group_name ? ` · ${s.group_name}` : ""}</span>
                </summary>
                {s.body && <p className="mt-2 whitespace-pre-wrap text-sm">{s.body}</p>}
              </details>
            ))}
          </div>
        </section>
      )}
      {view && (
        <PlanViewer
          sheets={view.set.sheets}
          index={view.i}
          audience={audience}
          title={view.set.name}
          onIndex={(i) => setView({ ...view, i })}
          onClose={() => setView(null)}
        />
      )}
    </div>
  );
}
