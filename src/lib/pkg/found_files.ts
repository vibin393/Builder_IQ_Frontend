// Foundation: universal file upload + attachments on any record (GLB-01 / FIL-01).
import { http } from "@/lib/api";
import type { Attachment, AttachableType } from "@/types/pkg/found_files";

const q = (entityType: AttachableType, entityId: string) =>
  http.qs({ entity_type: entityType, entity_id: entityId });

export const filesApi = {
  /** Files attached to one record (newest first). */
  list: (entityType: AttachableType, entityId: string) =>
    http.get<Attachment[]>(`/files${q(entityType, entityId)}`),

  /** Upload one or more files, optionally attached to a record and/or a job. */
  upload: (
    files: File[],
    opts: { entityType?: AttachableType; entityId?: string; jobId?: string | null; category?: string },
    onProgress?: (fraction: number) => void,
  ) => {
    const form = new FormData();
    if (opts.entityType && opts.entityId) {
      form.append("entity_type", opts.entityType);
      form.append("entity_id", opts.entityId);
    }
    if (opts.jobId) form.append("job_id", opts.jobId);
    if (opts.category) form.append("category", opts.category);
    for (const f of files) form.append("files", f, f.name);
    return http.upload<Attachment[]>("/files/upload", form, onProgress);
  },

  rename: (id: string, name: string) => http.patch<Attachment>(`/files/${id}`, { name }),
  /** Moves to the trash (restorable). */
  remove: (id: string) => http.del<Attachment>(`/files/${id}`),
  /** blob: URL of the file or its thumbnail — caller revokes. */
  objectUrl: (id: string, variant: "content" | "thumb" = "content") =>
    http.objectUrl(`/files/${id}/${variant}`),
  /** Open in a new tab (PDF/images/video/text render inline). */
  open: (id: string) => http.openInTab(`/files/${id}/content`),
  /** Save the file to disk. */
  download: (id: string) => http.download(`/files/${id}/content`),
  /** "Download all" — every file on the record as one .zip. */
  downloadAll: (entityType: AttachableType, entityId: string) =>
    http.download(`/files/zip${q(entityType, entityId)}`),
};
