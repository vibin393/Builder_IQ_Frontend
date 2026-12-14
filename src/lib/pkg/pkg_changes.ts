// Change orders, selections, warranty — typed API client (pkg_changes).
import { http } from "@/lib/api";
import type {
  AdhocSelectionIn,
  AllowanceRow,
  Board,
  BoardSelection,
  ChangeOrderFull,
  ChoiceIn,
  ClaimDetails,
  ClientView,
  COPayload,
  CORow,
  COSettings,
  COStatus,
  DecisionResult,
  HomeClaim,
  HomeFile,
  Linkable,
  LinkType,
  Named,
  ReportRow,
} from "@/types/pkg/pkg_changes";

const { get, post, patch, put, del, qs } = http;

export const coApi = {
  settings: () => get<COSettings>("/change-order-settings"),
  saveSettings: (body: Partial<COSettings>) => put<COSettings>("/change-order-settings", body),
  list: (params: { job_id?: string; status?: COStatus | ""; q?: string } = {}) =>
    get<CORow[]>(`/change-orders${qs(params)}`),
  get: (id: string) => get<ChangeOrderFull>(`/change-orders/${id}`),
  create: (body: COPayload) => post<ChangeOrderFull>("/change-orders", body),
  update: (id: string, body: COPayload) => patch<ChangeOrderFull>(`/change-orders/${id}`, body),
  send: (id: string) => post<ChangeOrderFull>(`/change-orders/${id}/send`),
  void: (id: string) => post<ChangeOrderFull>(`/change-orders/${id}/void`),
  // Staff approve / reject run the existing cascade endpoints.
  approve: (jobId: string, id: string) =>
    post<{ owner_invoice_id: string | null; price_delta: string }>(`/jobs/${jobId}/change-orders/${id}/approve`),
  reject: (jobId: string, id: string) => post(`/jobs/${jobId}/change-orders/${id}/reject`),
  clientView: (id: string) => get<ClientView>(`/change-orders/${id}/client-view`),
  approverOptions: (jobId: string) =>
    get<{ buyer_id: string; name: string; email: string | null }[]>(
      `/change-orders/approver-options${qs({ job_id: jobId })}`,
    ),
  linkables: (jobId: string, kind: LinkType) =>
    get<Linkable[]>(`/change-orders/linkables${qs({ job_id: jobId, kind })}`),
  addLink: (id: string, entity_type: LinkType, entity_id: string) =>
    post<{ id: string }>(`/change-orders/${id}/links`, { entity_type, entity_id }),
  removeLink: (id: string, linkId: string) => del(`/change-orders/${id}/links/${linkId}`),
  createPO: (id: string, body: { vendor_id: string; line_ids?: string[] | null; notes?: string | null; required_by?: string | null }) =>
    post<{ id: string; po_number: string; status: string }>(`/change-orders/${id}/purchase-orders`, body),
  createRFI: (id: string, body: { subject: string; question: string; assigned_vendor_id?: string | null; due_on?: string | null; priority?: string }) =>
    post<{ id: string; rfi_number: string }>(`/change-orders/${id}/rfis`, body),
  report: (params: { include_pending?: boolean; date_from?: string; date_to?: string; job_status?: string } = {}) =>
    get<ReportRow[]>(`/reports/change-orders${qs(params)}`),

  // homeowner portal
  homeList: () => get<ClientView[]>("/homeowner/change-orders"),
  homeApprove: (id: string, body: { signature: string; comment?: string | null }) =>
    post<DecisionResult>(`/homeowner/change-orders/${id}/approve`, body),
  homeDecline: (id: string, body: { signature: string; comment: string }) =>
    post<DecisionResult>(`/homeowner/change-orders/${id}/decline`, body),

  // public link (no login)
  publicGet: (token: string) => get<ClientView>(`/public/change-orders/${encodeURIComponent(token)}`),
  publicApprove: (token: string, body: { signature: string; comment?: string | null }) =>
    post<DecisionResult>(`/public/change-orders/${encodeURIComponent(token)}/approve`, body),
  publicDecline: (token: string, body: { signature: string; comment: string }) =>
    post<DecisionResult>(`/public/change-orders/${encodeURIComponent(token)}/decline`, body),
};

export const selApi = {
  categories: () => get<Named[]>("/selection-categories"),
  addCategory: (name: string, sort_order = 0) => post<Named>("/selection-categories", { name, sort_order }),
  updateCategory: (id: string, name: string, sort_order = 0) =>
    patch<Named>(`/selection-categories/${id}`, { name, sort_order }),
  deleteCategory: (id: string) => del(`/selection-categories/${id}`),
  locations: () => get<Named[]>("/selection-locations"),
  addLocation: (name: string, sort_order = 0) => post<Named>("/selection-locations", { name, sort_order }),
  updateLocation: (id: string, name: string, sort_order = 0) =>
    patch<Named>(`/selection-locations/${id}`, { name, sort_order }),
  deleteLocation: (id: string) => del(`/selection-locations/${id}`),

  board: (jobId: string) => get<Board>(`/selection-board${qs({ job_id: jobId })}`),
  create: (body: AdhocSelectionIn) => post<{ id: string }>("/selections", body),
  update: (id: string, body: AdhocSelectionIn) => patch<{ id: string }>(`/selections/${id}`, body),
  remove: (id: string) => del(`/selections/${id}`),
  release: (id: string) => post(`/selections/${id}/release`),
  unrelease: (id: string) => post(`/selections/${id}/unrelease`),
  addChoice: (id: string, body: ChoiceIn) => post(`/selections/${id}/choices`, body),
  updateChoice: (choiceId: string, body: ChoiceIn) => patch(`/selection-choices/${choiceId}`, body),
  deleteChoice: (choiceId: string) => del(`/selection-choices/${choiceId}`),
  selectChoice: (choiceId: string) => post(`/selection-choices/${choiceId}/select`),
  addVendor: (id: string, vendor_id: string, role: "installer" | "vendor") =>
    post<{ id: string }>(`/selections/${id}/vendors`, { vendor_id, role }),
  removeVendor: (svId: string) => del(`/selection-vendors/${svId}`),
  requestPrice: (svId: string, note?: string) => post(`/selection-vendors/${svId}/request-price`, { note: note || null }),
  recordQuote: (svId: string, quoted_price: string, note?: string) =>
    post(`/selection-vendors/${svId}/quote`, { quoted_price, note: note || null }),
  allowances: (jobId: string) => get<AllowanceRow[]>(`/selection-allowances${qs({ job_id: jobId })}`),
  addAllowance: (body: { job_id: string; title: string; amount: string; notes?: string | null }) =>
    post<{ id: string }>("/selection-allowances", body),
  updateAllowance: (id: string, body: { title?: string; amount?: string; notes?: string | null }) =>
    patch(`/selection-allowances/${id}`, body),
  deleteAllowance: (id: string) => del(`/selection-allowances/${id}`),
  importCsv: (jobId: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return http.upload<{ created: number; errors: string[] }>(`/selections/import${qs({ job_id: jobId })}`, fd);
  },
  homeBoard: () => get<BoardSelection[]>("/homeowner/selection-board"),
};

export const warApi = {
  details: (id: string) => get<ClaimDetails>(`/warranty/requests/${id}/details`),
  saveDetails: (id: string, body: Partial<Omit<ClaimDetails, "request_id">>) =>
    patch<ClaimDetails>(`/warranty/requests/${id}/details`, body),
  homeClaims: () => get<HomeClaim[]>("/homeowner/claims"),
  homeCreate: (body: { job_id: string; title: string; description?: string | null; location?: string | null; original_item?: string | null; priority?: string }) =>
    post<HomeClaim>("/homeowner/claims", body),
  homeUpload: (id: string, files: File[], onProgress?: (f: number) => void) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    return http.upload<HomeFile[]>(`/homeowner/claims/${id}/files`, fd, onProgress);
  },
};

/** blob: URL for a file a homeowner may see (choice image / claim photo). Caller revokes. */
export const homeFileUrl = (docId: string, thumb = false) =>
  http.objectUrl(`/homeowner/files/${docId}/content${thumb ? "?thumb=true" : ""}`);
