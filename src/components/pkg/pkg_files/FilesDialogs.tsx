"use client";

/**
 * Files dialogs shared by Documents / Photos / Videos (pkg_files):
 *   <FolderSharingDialog>  "Shared with" — set client / subs viewing + uploading (FIL-02/03)
 *   <FilesSettingsDialog>  company Files settings: auto-created upload folders and
 *                          default permissions for new folders (FIL-03/04)
 *   <FileActivityDialog>   who uploaded / renamed / moved / deleted / shared what (FIL-06)
 */

import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/Button";
import { Icons } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { EmptyState, ErrorNote, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { MediaKind } from "@/types/api";
import type { ActivityKind, FileSettings, FolderPermissions, SharedFolder } from "@/types/pkg/pkg_files";

/** "Shared with" summary for a folder: e.g. "Client (upload) · Subs". */
export function sharedWith(f: Partial<SharedFolder>): string {
  const parts: string[] = [];
  if (f.visible_to_owner) parts.push(`Client${f.upload_owner ? " (upload)" : ""}`);
  if (f.visible_to_subs) parts.push(`Subs${f.upload_subs ? " (upload)" : ""}`);
  return parts.join(" · ") || "Internal only";
}

export function PermissionChecks({
  value,
  onChange,
  kind,
}: {
  value: FolderPermissions;
  onChange: (v: FolderPermissions) => void;
  kind: MediaKind;
}) {
  const set = (k: keyof FolderPermissions, on: boolean) => {
    const next = { ...value, [k]: on };
    // Uploading implies viewing; hiding implies no uploading.
    if (k === "upload_owner" && on) next.visible_to_owner = true;
    if (k === "upload_subs" && on) next.visible_to_subs = true;
    if (k === "visible_to_owner" && !on) next.upload_owner = false;
    if (k === "visible_to_subs" && !on) next.upload_subs = false;
    onChange(next);
  };
  const canUpload = kind !== "video";
  const row = (k: keyof FolderPermissions, label: string, icon: React.ReactNode) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={value[k]} onChange={(e) => set(k, e.target.checked)} aria-label={label} />
      {icon} {label}
    </label>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <fieldset className="grid gap-2 rounded-lg p-3" style={{ border: "1px solid var(--border)" }}>
        <legend className="px-1 text-sm font-medium">Client permissions</legend>
        {row("visible_to_owner", "Client can view", <Icons.house size={15} />)}
        {canUpload && row("upload_owner", "Client can upload", <Icons.upload size={15} />)}
      </fieldset>
      <fieldset className="grid gap-2 rounded-lg p-3" style={{ border: "1px solid var(--border)" }}>
        <legend className="px-1 text-sm font-medium">Subs/vendors permissions</legend>
        {row("visible_to_subs", "Subs can view", <Icons.hammer size={15} />)}
        {canUpload && row("upload_subs", "Subs can upload", <Icons.upload size={15} />)}
      </fieldset>
    </div>
  );
}

export function FolderSharingDialog({
  folder,
  onClose,
  onSaved,
}: {
  folder: SharedFolder | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [value, setValue] = useState<FolderPermissions>({
    visible_to_owner: false,
    visible_to_subs: false,
    upload_owner: false,
    upload_subs: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!folder) return;
    setValue({
      visible_to_owner: folder.visible_to_owner,
      visible_to_subs: folder.visible_to_subs,
      upload_owner: !!folder.upload_owner,
      upload_subs: !!folder.upload_subs,
    });
    setError(null);
    setBusy(false);
  }, [folder]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!folder) return;
    setBusy(true);
    try {
      await filesPkg.setFolderPermissions(folder.id, value);
      toast.success("Sharing updated", sharedWith(value));
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setBusy(false);
    }
  }

  return (
    <Modal open={folder !== null} title={folder ? `Share "${folder.name}"` : ""} onClose={onClose}>
      {folder && (
        <form onSubmit={save} className="grid gap-4">
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Choose who sees this folder in their portal, and who may add files to it.
          </p>
          <PermissionChecks value={value} onChange={setValue} kind={folder.kind} />
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Save sharing
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

const SETTING_ROWS: { title: string; rows: [keyof FileSettings, string][] }[] = [
  {
    title: "Upload folders",
    rows: [
      ["auto_upload_doc_folders", "Auto-create a folder for subs/vendors and clients to upload documents"],
      ["auto_owner_photo_folder", "Auto-create a folder for clients to upload photos"],
    ],
  },
  {
    title: "Default viewing permissions for new folders",
    rows: [
      ["default_owner_view_documents", "Documents: clients can view"],
      ["default_sub_view_documents", "Documents: subs/vendors can view"],
      ["default_owner_view_photos", "Photos: clients can view"],
      ["default_sub_view_photos", "Photos: subs/vendors can view"],
      ["default_owner_view_videos", "Videos: clients can view"],
      ["default_sub_view_videos", "Videos: subs/vendors can view"],
    ],
  },
  {
    title: "Default uploading permissions for new folders",
    rows: [
      ["default_owner_upload_documents", "Documents: clients can upload"],
      ["default_sub_upload_documents", "Documents: subs/vendors can upload"],
      ["default_owner_upload_photos", "Photos: clients can upload"],
      ["default_sub_upload_photos", "Photos: subs/vendors can upload"],
    ],
  },
];

export function FilesSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const data = useAsync(() => (open ? filesPkg.settings() : Promise.resolve(null)), [open]);
  const [value, setValue] = useState<FileSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data.data) setValue(data.data);
    setError(null);
  }, [data.data]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!value) return;
    setBusy(true);
    try {
      await filesPkg.saveSettings(value);
      toast.success("Files settings saved");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Files settings" onClose={onClose}>
      {data.loading || !value ? (
        data.error ? <ErrorNote message={data.error} /> : <Loading label="Loading settings" />
      ) : (
        <form onSubmit={save} className="grid gap-4">
          {SETTING_ROWS.map((g) => (
            <fieldset key={g.title} className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">{g.title}</legend>
              {g.rows.map(([k, label]) => (
                <label key={k} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={value[k]}
                    onChange={(e) => setValue({ ...value, [k]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          ))}
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            Upload folders are created for each job the first time its files are opened (by your team or in a portal).
          </p>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Save settings
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

const ACTION_LABEL: Record<string, string> = {
  uploaded: "Uploaded",
  created: "Created",
  edited: "Edited",
  renamed: "Renamed",
  moved: "Moved",
  deleted: "Deleted",
  restored: "Restored",
  purged: "Deleted forever",
  shared: "Sharing changed",
  folder_created: "Folder created",
  folder_renamed: "Folder renamed",
  folder_shared: "Folder sharing changed",
  folder_deleted: "Folder deleted",
};

export function FileActivityList({ jobId, kind }: { jobId: string | null; kind?: ActivityKind }) {
  const rows = useAsync(() => filesPkg.activity({ job_id: jobId, kind, limit: 200 }), [jobId, kind]);
  if (rows.loading && !rows.data) return <Loading label="Loading activity" />;
  if (rows.error) return <ErrorNote message={rows.error} />;
  const list = rows.data ?? [];
  if (!list.length) return <EmptyState title="No file activity yet" hint="Uploads, renames, moves, deletes and sharing changes appear here." />;
  return (
    <ul className="grid gap-1.5" aria-label="File activity">
      {list.map((a) => (
        <li key={a.id} className="rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid var(--border)" }}>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{ACTION_LABEL[a.action] ?? a.action}</span>
            <span className="min-w-0 truncate">{a.name}</span>
            <span className="text-xs uppercase tracking-wide" style={{ color: "var(--fg-subtle)" }}>
              {a.kind}
            </span>
          </div>
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            {a.actor_name ?? "Someone"}
            {a.actor_role && a.actor_role !== "owner" && a.actor_role !== "admin" ? ` (${a.actor_role})` : ""} ·{" "}
            {new Date(a.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
            {a.detail ? ` · ${a.detail}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function FileActivityDialog({
  open,
  jobId,
  kind,
  title,
  onClose,
}: {
  open: boolean;
  jobId: string | null;
  kind?: ActivityKind;
  title: string;
  onClose: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onClose}>
      {open && (
        <div style={{ maxHeight: "65vh", overflowY: "auto" }}>
          <FileActivityList jobId={jobId} kind={kind} />
        </div>
      )}
    </Modal>
  );
}
