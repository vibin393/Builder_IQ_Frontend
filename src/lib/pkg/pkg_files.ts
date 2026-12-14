// Documents, plans & specs, submittals, client updates, portal files — typed API client.
import { http } from "@/lib/api";
import type { MediaKind } from "@/types/api";
import type {
  ActivityKind,
  AuthoredDoc,
  FileActivity,
  FileSettings,
  FolderPermissions,
  JobUpdate,
  PhotoCandidate,
  PlanSet,
  PortalAudience,
  PortalFile,
  PortalFolder,
  PortalPlans,
  PortalRFI,
  PortalUpdate,
  RfiSourceType,
  SharedFolder,
  SpecGroup,
  SpecLink,
  SpecPick,
  SubmittalPackage,
  UpdateStatus,
} from "@/types/pkg/pkg_files";

const { get, post, patch, put, del, qs } = http;

/** Base path of a portal's shared-files endpoints. */
const portalBase = (a: PortalAudience) => (a === "owner" ? "/homeowner" : "/portal");

export const filesPkg = {
  /* ------------------------------------------------------------ settings */
  settings: () => get<FileSettings>("/file-settings"),
  saveSettings: (body: Partial<FileSettings>) => put<FileSettings>("/file-settings", body),
  activity: (params: { job_id?: string | null; kind?: ActivityKind; limit?: number }) =>
    get<FileActivity[]>(`/file-activity${qs(params)}`),
  ensureUploadFolders: (jobId: string) => post<{ created: number }>(`/file-folders/ensure${qs({ job_id: jobId })}`),

  /* ------------------------------------------------------- folders (media) */
  setFolderPermissions: (id: string, body: Partial<FolderPermissions>) =>
    patch<SharedFolder>(`/media/folders/${id}`, body),
  createFolder: (body: { name: string; kind: MediaKind; job_id: string | null; parent_id: string | null } & Partial<FolderPermissions>) =>
    post<SharedFolder>("/media/folders", body),

  /* --------------------------------------------------------- authored docs */
  createDoc: (body: {
    title: string;
    html: string;
    job_id?: string | null;
    folder_id?: string | null;
    entity_type?: string;
    entity_id?: string;
  }) => post<AuthoredDoc>("/file-docs", body),
  getDoc: (id: string) => get<AuthoredDoc>(`/file-docs/${id}`),
  updateDoc: (id: string, body: { title: string; html: string }) => put<AuthoredDoc>(`/file-docs/${id}`, body),
  /** The printable page (sandboxed) in a new tab. */
  openDoc: (id: string) => http.openInTab(`/media/${id}/file`),

  /* ------------------------------------------------------------- plans */
  planSets: (params: { job_id?: string; status?: string }) => get<PlanSet[]>(`/drawing-sets${qs(params)}`),
  createPlanSet: (body: { name: string; job_id?: string | null; plan_id?: string; community_id?: string; notes?: string; share_subs?: boolean; share_owner?: boolean }) =>
    post<PlanSet>("/drawing-sets", body),
  uploadPlans: (setId: string, files: File[], opts: { discipline?: string; replace_drawing_id?: string }, onProgress?: (f: number) => void) => {
    const form = new FormData();
    if (opts.discipline) form.append("discipline", opts.discipline);
    if (opts.replace_drawing_id) form.append("replace_drawing_id", opts.replace_drawing_id);
    for (const f of files) form.append("files", f, f.name);
    return http.upload<PlanSet>(`/drawing-sets/${setId}/sheets/upload`, form, onProgress);
  },
  sharePlanSet: (setId: string, body: { share_subs?: boolean; share_owner?: boolean }) =>
    patch<PlanSet>(`/drawing-sets/${setId}/sharing`, body),
  issuePlanSet: (setId: string) => post<PlanSet>(`/drawing-sets/${setId}/issue`),
  revisePlanSet: (setId: string) => post<PlanSet>(`/drawing-sets/${setId}/revise`),
  /** Path of a sheet's file, for the viewer (staff or a portal). */
  sheetPath: (drawingId: string, audience?: PortalAudience) =>
    audience ? `${portalBase(audience)}/plans/sheets/${drawingId}/file` : `/drawings/${drawingId}/file`,

  /* ------------------------------------------------------------- specs */
  createSpec: (body: {
    section: string;
    title: string;
    body?: string;
    plan_id?: string;
    cost_code_id?: string;
    job_id?: string | null;
    group_id?: string | null;
    issue_now?: boolean;
  }) => post<{ id: string }>("/specifications", body),
  specs: (jobId?: string | null) => get<SpecPick[]>(`/specs${qs({ job_id: jobId ?? undefined })}`),
  specGroups: (jobId?: string | null) => get<SpecGroup[]>(`/spec-groups${qs({ job_id: jobId ?? undefined })}`),
  createSpecGroup: (body: { name: string; job_id?: string | null }) => post<SpecGroup>("/spec-groups", body),
  deleteSpecGroup: (id: string) => del(`/spec-groups/${id}`),
  shareSpec: (id: string, body: { share_subs?: boolean; share_owner?: boolean }) =>
    patch<{ id: string; share_subs: boolean; share_owner: boolean }>(`/specifications/${id}/sharing`, body),
  setSpecGroup: (id: string, groupId: string | null) => patch(`/specifications/${id}`, { group_id: groupId }),
  specLinks: (entityType: string, entityId: string) =>
    get<SpecLink[]>(`/spec-links${qs({ entity_type: entityType, entity_id: entityId })}`),
  addSpecLink: (specId: string, entityType: string, entityId: string) =>
    post<SpecLink>("/spec-links", { spec_id: specId, entity_type: entityType, entity_id: entityId }),
  removeSpecLink: (id: string) => del(`/spec-links/${id}`),

  /* ------------------------------------------------- submittal packages */
  packages: (jobId?: string) => get<SubmittalPackage[]>(`/submittal-packages${qs({ job_id: jobId })}`),
  package: (id: string) => get<SubmittalPackage>(`/submittal-packages/${id}`),
  createPackage: (body: { title: string; description?: string; job_id?: string | null; vendor_id?: string | null; due_on?: string | null; submittal_ids?: string[] }) =>
    post<SubmittalPackage>("/submittal-packages", body),
  updatePackage: (id: string, body: Partial<{ title: string; description: string; due_on: string | null; notes: string }>) =>
    patch<SubmittalPackage>(`/submittal-packages/${id}`, body),
  deletePackage: (id: string) => del(`/submittal-packages/${id}`),
  addToPackage: (id: string, ids: string[]) => post<SubmittalPackage>(`/submittal-packages/${id}/items`, { submittal_ids: ids }),
  removeFromPackage: (id: string, submittalId: string) =>
    del<SubmittalPackage>(`/submittal-packages/${id}/items/${submittalId}`),
  sendPackage: (id: string) => post<SubmittalPackage>(`/submittal-packages/${id}/send`),
  closePackage: (id: string) => post<SubmittalPackage>(`/submittal-packages/${id}/close`),

  /* ----------------------------------------------------- client updates */
  updates: (params: { job_id?: string; status?: UpdateStatus }) => get<JobUpdate[]>(`/job-updates${qs(params)}`),
  autoDraft: (jobId: string, weekOf?: string) => post<JobUpdate>("/job-updates/auto-draft", { job_id: jobId, week_of: weekOf || null }),
  editUpdate: (id: string, body: { title?: string; body?: string; photo_ids?: string[] }) =>
    patch<JobUpdate>(`/job-updates/${id}`, body),
  setUpdateStatus: (id: string, status: UpdateStatus) => post<JobUpdate>(`/job-updates/${id}/status`, { status }),
  photoCandidates: (id: string) => get<PhotoCandidate[]>(`/job-updates/${id}/photo-candidates`),
  deleteUpdate: (id: string) => del(`/client-updates/${id}`),
  /** Staff thumbnail of any job photo. */
  photoUrl: (docId: string, variant: "thumb" | "file" = "thumb") => http.objectUrl(`/media/${docId}/${variant}`),

  /* ------------------------------------------------------------ RFIs */
  rfiCounts: (sourceType: RfiSourceType, ids: string[]) =>
    get<Record<string, number>>(`/rfis/counts${qs({ source_type: sourceType, ids: ids.join(",") })}`),
  /** Raise an RFI from a PO / bid package (change orders: POST /change-orders/{id}/rfis). */
  rfiFrom: (
    sourceType: "purchase_order" | "bid_package",
    sourceId: string,
    body: { subject: string; question: string; assigned_vendor_id?: string | null; due_on?: string | null; priority?: string; job_id?: string | null },
  ) => post<{ id: string; rfi_number: string }>(`/${sourceType === "purchase_order" ? "purchase-orders" : "bid-packages"}/${sourceId}/rfis`, body),
};

/** The homeowner / trade portal side. */
export const portalFiles = {
  folders: (a: PortalAudience, kind: MediaKind) =>
    get<PortalFolder[]>(`${portalBase(a)}/shared-files/folders${qs({ kind })}`),
  files: (a: PortalAudience, folderId: string) =>
    get<PortalFile[]>(`${portalBase(a)}/shared-files${qs({ folder_id: folderId })}`),
  objectUrl: (a: PortalAudience, id: string, variant: "content" | "thumb" = "content") =>
    http.objectUrl(`${portalBase(a)}/shared-files/${id}/${variant}`),
  open: (a: PortalAudience, id: string) => http.openInTab(`${portalBase(a)}/shared-files/${id}/content`),
  download: (a: PortalAudience, id: string) => http.download(`${portalBase(a)}/shared-files/${id}/content`),
  upload: (a: PortalAudience, folderId: string, files: File[], onProgress?: (f: number) => void) => {
    const form = new FormData();
    form.append("folder_id", folderId);
    for (const f of files) form.append("files", f, f.name);
    return http.upload<PortalFile[]>(`${portalBase(a)}/shared-files/upload`, form, onProgress);
  },
  plans: (a: PortalAudience) => get<PortalPlans>(`${portalBase(a)}/plans`),

  updates: () => get<PortalUpdate[]>("/homeowner/job-updates"),
  updatePhotoUrl: (updateId: string, docId: string, variant: "thumb" | "file" = "thumb") =>
    http.objectUrl(`/homeowner/job-updates/${updateId}/photos/${docId}${qs({ variant })}`),

  rfis: () => get<PortalRFI[]>("/portal/rfis"),
  rfi: (id: string) => get<PortalRFI>(`/portal/rfis/${id}`),
  respond: (id: string, body: string) => post<PortalRFI>(`/portal/rfis/${id}/responses`, { body }),
  attachToRfi: (id: string, files: File[], onProgress?: (f: number) => void) => {
    const form = new FormData();
    for (const f of files) form.append("files", f, f.name);
    return http.upload<PortalFile[]>(`/portal/rfis/${id}/files`, form, onProgress);
  },
};
