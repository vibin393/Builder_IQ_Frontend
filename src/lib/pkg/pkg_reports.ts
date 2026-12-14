// P8 reports, admin and portal extras — typed API client.
import { http } from "@/lib/api";
import type {
  AdhocConfig, AgingRequest, AgingResult, ApprovalCheck, ApprovalKind, BulkInviteResult, Catalogue, CopyResult,
  ImportEntity, ImportField, ImportJob, ImportValidation, LimitUser, LimitValue, Lookups, OwnerInput, OwnerRow,
  PriorityKind, ReportResult, SavedReport, VatAudit, VatSnapshot, VatVendor, VendorInviteRow,
} from "@/types/pkg/pkg_reports";

const { get, post, put, patch, del, qs } = http;
type P = Record<string, string | number | boolean | undefined | null>;
export type ExportFormat = "xlsx" | "csv" | "pdf";

export const rpt = {
  catalogue: () => get<Catalogue>("/reports-plus/catalogue"),
  lookups: () => get<Lookups>("/reports-plus/lookups"),
  run: (key: string, params: P = {}) => get<ReportResult>(`/reports-plus/run/${key}${qs(params)}`),
  exportReport: (key: string, params: P, format: ExportFormat) =>
    http.download(`/reports-plus/run/${key}/export${qs({ ...params, format })}`),

  adhocRun: (entity: string, config: AdhocConfig, title?: string) =>
    post<ReportResult>("/reports-plus/adhoc/run", { entity, config, title }),
  adhocExport: (entity: string, config: AdhocConfig, format: ExportFormat, title?: string) =>
    http.download(`/reports-plus/adhoc/export${qs({ entity, config: JSON.stringify(config), format, title })}`),
  saved: () => get<SavedReport[]>("/reports-plus/saved"),
  savedGet: (id: string) => get<SavedReport>(`/reports-plus/saved/${id}`),
  saveReport: (body: { name: string; entity: string; config: AdhocConfig; is_shared?: boolean }, id?: string) =>
    id ? put<SavedReport>(`/reports-plus/saved/${id}`, body) : post<SavedReport>("/reports-plus/saved", body),
  deleteSaved: (id: string) => del(`/reports-plus/saved/${id}`),
  savedExport: (id: string, format: ExportFormat) => http.download(`/reports-plus/saved/${id}/export${qs({ format })}`),

  /* import wizard */
  importFields: () => get<Record<ImportEntity, ImportField[]>>("/admin-tools/import/fields"),
  importTemplate: (entity: ImportEntity) => http.download(`/admin-tools/import/template/${entity}`),
  importPreview: (entity: ImportEntity, file: File, communityId?: string) => {
    const f = new FormData();
    f.append("entity", entity);
    f.append("file", file, file.name);
    if (communityId) f.append("community_id", communityId);
    return http.upload<ImportJob>("/admin-tools/import/preview", f);
  },
  importValidate: (jobId: string, mapping: Record<string, string | null>, options: Record<string, unknown> = {}) =>
    post<ImportValidation>(`/admin-tools/import/${jobId}/validate`, { mapping, options }),
  importCommit: (jobId: string, mapping: Record<string, string | null>, options: Record<string, unknown> = {}, skipErrors = false) =>
    post<ImportValidation>(`/admin-tools/import/${jobId}/commit${qs({ skip_errors: skipErrors || undefined })}`, { mapping, options }),
  importJobs: () => get<{ id: string; entity: string; filename: string; status: string; row_count: number; created_at: string; result: unknown }[]>("/admin-tools/import/jobs"),

  /* approval limits */
  limits: () => get<{ kinds: ApprovalKind[]; users: LimitUser[] }>("/admin-tools/approval-limits"),
  setLimits: (userId: string, limits: ({ kind: ApprovalKind } & LimitValue)[]) =>
    put(`/admin-tools/approval-limits/${userId}`, { limits }),
  checkLimit: (kind: ApprovalKind, amount: number, userId?: string) =>
    post<ApprovalCheck>("/admin-tools/approval-limits/check", { kind, amount, user_id: userId }),

  /* priority messages */
  priority: (userId?: string) => get<{ user_id: string; kinds: PriorityKind[] }>(`/admin-tools/priority-messages${qs({ user_id: userId })}`),
  setPriority: (kinds: { kind: string; is_priority: boolean }[], userId?: string) =>
    put<{ user_id: string; kinds: PriorityKind[] }>("/admin-tools/priority-messages", { kinds, user_id: userId }),
  priorityInbox: () => get<{ kinds: string[]; items: { id: string; kind: string; title: string; created_at: string; link: string | null }[] }>("/admin-tools/priority-inbox"),

  /* copy community */
  copyCommunity: (cid: string, body: { name: string; code: string; plans: boolean; phases: boolean; settings: boolean; budget: boolean; lots: boolean }) =>
    post<CopyResult>(`/admin-tools/communities/${cid}/copy`, body),

  /* service */
  aging: (communityId?: string) => get<AgingResult>(`/admin-tools/warranty-aging${qs({ community_id: communityId })}`),
  agingExport: (format: ExportFormat, communityId?: string) =>
    http.download(`/admin-tools/warranty-aging/export${qs({ format, community_id: communityId })}`),
  agingRequests: (repId: string, bucket: string) =>
    get<AgingRequest[]>(`/admin-tools/warranty-aging/requests${qs({ rep_id: repId, bucket })}`),
  owners: (f: { community_id?: string; search?: string } = {}) => get<OwnerRow[]>(`/admin-tools/owners${qs(f)}`),
  createOwner: (body: OwnerInput) => post<{ id: string }>("/admin-tools/owners", body),
  updateOwner: (id: string, body: Partial<OwnerInput>) => patch<{ id: string }>(`/admin-tools/owners/${id}`, body),
  deleteOwner: (id: string) => del(`/admin-tools/owners/${id}`),
  ownersExport: (format: ExportFormat) => http.download(`/admin-tools/owners/export${qs({ format })}`),
  ownersSync: () => post<{ created: number; updated: number }>("/admin-tools/owners/sync-from-contracts"),

  /* portal */
  vatVendors: () => get<VatVendor[]>("/admin-tools/view-as-trade/vendors"),
  vatSnapshot: (vendorId: string) => get<VatSnapshot>(`/admin-tools/view-as-trade/${vendorId}`),
  vatAudit: (vendorId?: string) => get<VatAudit[]>(`/admin-tools/view-as-trade/audit${qs({ vendor_id: vendorId })}`),
  vendorInvites: () => get<VendorInviteRow[]>("/admin-tools/vendor-invites"),
  bulkInvite: (vendorIds: string[], message?: string) =>
    post<BulkInviteResult>("/admin-tools/vendor-invites/bulk", { vendor_ids: vendorIds, message }),
};
