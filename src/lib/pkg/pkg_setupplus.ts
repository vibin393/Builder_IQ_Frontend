// pkg_setupplus API client. Owned by the pkg_setupplus agent.
import { http } from "@/lib/api";
import type {
  CommunityPackage, CrmImport, DirContact, ImportField, ImportPreview, LeadAnswers, LicenseAlert, MergeTag, Question,
  QuestionInput, ReportFavourites, ReportRow, RequestCoverage, Salutation, SendResult, SpTodo, TodoCreate, TodoExtInput,
  TodoFilters, TodoMeta, UserProfileExt, UserProfileInput, WCategory, WPackage, WPackageItem,
} from "@/types/pkg/pkg_setupplus";

const { get, post, patch, put, del, qs, upload } = http;
const S = "/setup-plus";

export const setupApi = {
  /* #3 profile */
  myProfile: () => get<UserProfileExt>(`${S}/me/profile`),
  saveMyProfile: (body: UserProfileInput) => put<UserProfileExt>(`${S}/me/profile`, body),
  userProfile: (uid: string) => get<UserProfileExt>(`${S}/users/${uid}/profile`),
  saveUserProfile: (uid: string, body: UserProfileInput) => put<UserProfileExt>(`${S}/users/${uid}/profile`, body),
  profiles: () => get<UserProfileExt[]>(`${S}/users/profiles`),
  licenseAlerts: (days?: number) => get<LicenseAlert[]>(`${S}/users/license-alerts${qs({ days })}`),
  favourites: () => get<ReportFavourites>(`${S}/me/report-favourites`),
  star: (key: string) => put<ReportFavourites>(`${S}/me/report-favourites/${key}`, {}),
  unstar: (key: string) => del<ReportFavourites>(`${S}/me/report-favourites/${key}`),
  setShowReports: (show_reports: "all" | "favourites") => put<ReportFavourites>(`${S}/me/report-preference`, { show_reports }),
  myReports: () => get<{ show_reports: string; reports: ReportRow[] }>(`${S}/me/reports`),

  /* #26 / #84 to-dos */
  todoMeta: () => get<TodoMeta>(`${S}/todos/meta`),
  todos: (f: TodoFilters) => get<SpTodo[]>(`${S}/todos${qs(f as Record<string, string | boolean | undefined>)}`),
  createTodo: (body: TodoCreate) => post<SpTodo>(`${S}/todos`, body),
  todoExt: (id: string) => get<SpTodo>(`${S}/todos/${id}/ext`),
  saveTodoExt: (id: string, body: TodoExtInput) => put<SpTodo>(`${S}/todos/${id}/ext`, body),
  dismiss: (id: string, dismissed = true) => post<SpTodo>(`${S}/todos/${id}/dismiss`, { dismissed }),
  complete: (id: string) => post<SpTodo>(`${S}/todos/${id}/complete`, {}),
  sendNow: (id: string) => post<SendResult>(`${S}/todos/${id}/send-now`, {}),
  runDue: () => post<SendResult>(`${S}/todos/run-due`, {}),
  generate: (body: TodoFilters & { kind: "letters" | "emails"; todo_ids?: string[]; template_id?: string | null; complete?: boolean }) =>
    post<SendResult>(`${S}/todos/generate`, body),
  contacts: (kind: "broker" | "mortgage" | "lead", search?: string) =>
    get<DirContact[]>(`${S}/directory/contacts${qs({ kind, search })}`),

  /* #68 salutations */
  salutations: (active_only = false) => get<Salutation[]>(`${S}/salutations${qs({ active_only: active_only || undefined })}`),
  addSalutation: (label: string) => post<Salutation>(`${S}/salutations`, { label }),
  patchSalutation: (id: string, body: { label?: string; is_active?: boolean }) => patch<Salutation>(`${S}/salutations/${id}`, body),
  deleteSalutation: (id: string) => del(`${S}/salutations/${id}`),
  reorderSalutations: (ids: string[]) => put<Salutation[]>(`${S}/salutations/reorder`, { ids }),
  salutationTags: () => get<MergeTag[]>(`${S}/salutations/merge-tags`),
  personSalutation: (etype: string, id: string) =>
    get<{ salutation: string | null }>(`${S}/people/${etype}/${id}/salutation`),
  setPersonSalutation: (etype: string, id: string, salutation: string | null) =>
    put<{ salutation: string | null }>(`${S}/people/${etype}/${id}/salutation`, { salutation }),

  /* #69 questions + CRM import */
  questions: (active_only = false) => get<Question[]>(`${S}/questions${qs({ active_only: active_only || undefined })}`),
  addQuestion: (body: QuestionInput) => post<Question>(`${S}/questions`, body),
  patchQuestion: (id: string, body: QuestionInput) => patch<Question>(`${S}/questions/${id}`, body),
  deleteQuestion: (id: string) => del(`${S}/questions/${id}`),
  reorderQuestions: (ids: string[]) => put<Question[]>(`${S}/questions/reorder`, { ids }),
  leadAnswers: (leadId: string) => get<LeadAnswers>(`${S}/leads/${leadId}/answers`),
  saveLeadAnswers: (leadId: string, answers: Record<string, string | null>, salutation?: string | null) =>
    put<LeadAnswers>(`${S}/leads/${leadId}/answers`, salutation === undefined ? { answers } : { answers, salutation }),
  importFields: (target: "leads" | "realtors") => get<ImportField[]>(`${S}/crm-imports/fields${qs({ target })}`),
  imports: () => get<CrmImport[]>(`${S}/crm-imports`),
  importDetail: (id: string) => get<CrmImport>(`${S}/crm-imports/${id}`),
  uploadImport: (file: File, target: "leads" | "realtors", source_system?: string) => {
    const f = new FormData();
    f.append("file", file);
    f.append("target", target);
    if (source_system) f.append("source_system", source_system);
    return upload<CrmImport>(`${S}/crm-imports`, f);
  },
  saveMapping: (id: string, body: { mapping: Record<string, string | null>; dedupe_by: string; on_duplicate: string; defaults?: Record<string, string> }) =>
    put<CrmImport>(`${S}/crm-imports/${id}/mapping`, body),
  previewImport: (id: string) => get<ImportPreview>(`${S}/crm-imports/${id}/preview`),
  commitImport: (id: string) => post<CrmImport>(`${S}/crm-imports/${id}/commit`, {}),
  deleteImport: (id: string) => del(`${S}/crm-imports/${id}`),

  /* #71 warranty */
  wCategories: (active_only = false) => get<WCategory[]>(`${S}/warranty/categories${qs({ active_only: active_only || undefined })}`),
  addWCategory: (body: { name: string; legacy_category?: string | null; description?: string | null }) =>
    post<WCategory>(`${S}/warranty/categories`, body),
  patchWCategory: (id: string, body: Partial<WCategory>) => patch<WCategory>(`${S}/warranty/categories/${id}`, body),
  deleteWCategory: (id: string) => del(`${S}/warranty/categories/${id}`),
  wPackages: () => get<WPackage[]>(`${S}/warranty/packages`),
  addWPackage: (body: { name: string; description?: string | null; is_default?: boolean; items: WPackageItem[] }) =>
    post<WPackage>(`${S}/warranty/packages`, body),
  patchWPackage: (id: string, body: Partial<Omit<WPackage, "items">> & { items?: WPackageItem[] }) =>
    patch<WPackage>(`${S}/warranty/packages/${id}`, body),
  deleteWPackage: (id: string) => del(`${S}/warranty/packages/${id}`),
  communityPackages: () => get<CommunityPackage[]>(`${S}/warranty/communities`),
  setCommunityPackage: (cid: string, package_id: string | null) =>
    put<{ package_id: string | null }>(`${S}/warranty/communities/${cid}/package`, { package_id }),
  requestCategories: () => get<Record<string, { category_id: string; name: string }>>(`${S}/warranty/request-categories`),
  requestCoverage: (rid: string) => get<RequestCoverage>(`${S}/warranty/requests/${rid}/coverage`),
  setRequestCategory: (rid: string, category_id: string) =>
    put<RequestCoverage>(`${S}/warranty/requests/${rid}/category`, { category_id }),
};
