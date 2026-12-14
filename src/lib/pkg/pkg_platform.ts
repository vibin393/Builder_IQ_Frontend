// pkg_platform typed API client, built on the shared transport.
import { http } from "@/lib/api";
import type { TokenPair } from "@/types/api";
import type {
  AppNotification,
  ClientPortalPerms,
  Conversation,
  CustomRole,
  EmailSettings,
  FieldDef,
  FieldValue,
  Folder,
  GroupedQuestion,
  HistoryRow,
  HomeownerPerms,
  InboundSettings,
  InviteInfo,
  InviteResult,
  JobClientPortalPerms,
  JobContact,
  Level,
  MessageRow,
  ModuleInfo,
  MyPermissions,
  NotificationPage,
  NotificationPref,
  OutboxRow,
  PortalAccessRow,
  PortalSurvey,
  RecordComment,
  SavedView,
  SecuritySettings,
  SessionRow,
  SurveyQuestionDef,
  SurveyTemplate,
  ThreadRow,
} from "@/types/pkg/pkg_platform";

const { get, post, patch, put, del, qs } = http;

export const platformApi = {
  /* ----------------------------------------------------- comments (MSG-01) */
  comments: (entityType: string, entityId: string) =>
    get<RecordComment[]>(`/comments${qs({ entity_type: entityType, entity_id: entityId })}`),
  addComment: (body: { entity_type: string; entity_id: string; job_id?: string | null; parent_id?: string | null; body: string; mentions?: string[] }) =>
    post<RecordComment>("/comments", body),
  editComment: (id: string, body: string) => patch<RecordComment>(`/comments/${id}`, { body }),
  deleteComment: (id: string) => del(`/comments/${id}`),
  conversations: (f: { job_id?: string; entity_type?: string; mine?: boolean; search?: string } = {}) =>
    get<Conversation[]>(`/comments/conversations${qs(f)}`),

  /* ------------------------------------------------------ history (GLB-07) */
  history: (entityType: string, entityId: string) =>
    get<HistoryRow[]>(`/history${qs({ entity_type: entityType, entity_id: entityId })}`),

  /* ------------------------------------------------ custom fields (GLB-06) */
  fieldDefs: (entityType?: string, includeInactive = false) =>
    get<FieldDef[]>(`/custom-fields/defs${qs({ entity_type: entityType, include_inactive: includeInactive || undefined })}`),
  createFieldDef: (body: Partial<FieldDef> & { entity_type: string; label: string; data_type: string }) =>
    post<FieldDef>("/settings/custom-fields", body),
  updateFieldDef: (id: string, body: Partial<FieldDef>) => patch<FieldDef>(`/settings/custom-fields/${id}`, body),
  deleteFieldDef: (id: string) => del(`/settings/custom-fields/${id}`),
  fieldValues: (entityType: string, entityId: string) =>
    get<FieldValue[]>(`/custom-fields/values${qs({ entity_type: entityType, entity_id: entityId })}`),
  saveFieldValues: (entityType: string, entityId: string, values: Record<string, unknown>) =>
    put<FieldValue[]>(`/custom-fields/values${qs({ entity_type: entityType, entity_id: entityId })}`, { values }),
  filterByField: (fieldId: string, value: string) =>
    get<{ entity_type: string; ids: string[] }>(`/custom-fields/filter${qs({ field_id: fieldId, value })}`),

  /* -------------------------------------------------- saved views (GLB-05) */
  views: (listKey: string) => get<SavedView[]>(`/saved-views${qs({ list_key: listKey })}`),
  createView: (body: { list_key: string; name: string; config: SavedView["config"]; is_default?: boolean }) =>
    post<SavedView>("/saved-views", body),
  updateView: (id: string, body: { name?: string; config?: SavedView["config"]; is_default?: boolean }) =>
    patch<SavedView>(`/saved-views/${id}`, body),
  deleteView: (id: string) => del(`/saved-views/${id}`),

  /* ---------------------------------------- notifications (MSG-05/GLB-10) */
  notifications: (f: { state?: string; kind?: string; search?: string; limit?: number; offset?: number } = {}) =>
    get<NotificationPage>(`/notifications${qs(f)}`),
  unreadCount: () => get<{ unread: number }>("/notifications/unread-count"),
  markNotifications: (ids: string[] | null, read = true) =>
    post<{ updated: number }>("/notifications/mark", { ids, read }),
  archiveNotification: (id: string, restore = false) =>
    post<{ id: string; archived: boolean }>(`/notifications/${id}/archive${qs({ restore: restore || undefined })}`),
  prefs: () => get<NotificationPref[]>("/notifications/preferences"),
  savePrefs: (rows: { kind: string; in_app: boolean; email: boolean }[]) =>
    put<NotificationPref[]>("/notifications/preferences", rows),

  /* ------------------------------------------------------ email (EXT-07) */
  emailSettings: () => get<EmailSettings>("/settings/email"),
  saveEmailSettings: (body: Partial<EmailSettings> & { smtp_password?: string | null }) =>
    put<EmailSettings>("/settings/email", body),
  testEmail: (to: string) => post<{ ok: boolean; status: string; detail: string }>("/settings/email/test", { to }),
  outbox: (status?: string) => get<OutboxRow[]>(`/settings/email/outbox${qs({ status })}`),
  retryOutbox: () => post<{ sent: number; failed: number }>("/settings/email/outbox/retry"),
  inbound: (reveal = false) => get<InboundSettings>(`/settings/email/inbound${qs({ reveal: reveal || undefined })}`),
  rotateInbound: () => post<{ secret: string }>("/settings/email/inbound/rotate"),

  /* ------------------------------------------------------- roles (SET-02) */
  modules: () => get<ModuleInfo[]>("/settings/roles/modules"),
  roles: () => get<CustomRole[]>("/settings/roles"),
  createRole: (body: { name: string; description?: string | null; base_role: string; permissions: Record<string, Level> }) =>
    post<CustomRole>("/settings/roles", body),
  updateRole: (id: string, body: Partial<Pick<CustomRole, "name" | "description" | "base_role" | "permissions">>) =>
    patch<CustomRole>(`/settings/roles/${id}`, body),
  deleteRole: (id: string) => del(`/settings/roles/${id}`),
  myPermissions: () => get<MyPermissions>("/me/permissions"),
  assignRole: (userId: string, customRoleId: string | null) =>
    patch(`/users/${userId}`, { custom_role_id: customRoleId }),

  /* ---------------------------------------------------- security (SET-06) */
  security: () => get<SecuritySettings>("/settings/security"),
  saveSecurity: (body: Partial<SecuritySettings>) => put<SecuritySettings>("/settings/security", body),
  mySessions: () => get<SessionRow[]>("/me/sessions"),
  revokeMySession: (id: string) => del(`/me/sessions/${id}`),
  allSessions: (userId?: string) => get<SessionRow[]>(`/settings/sessions${qs({ user_id: userId })}`),
  revokeSession: (id: string) => del(`/settings/sessions/${id}`),
  setup2fa: () => post<{ secret: string; otpauth_uri: string }>("/me/2fa/setup"),
  enable2fa: (code: string) => post<{ totp_enabled: boolean }>("/me/2fa/enable", { code }),
  disable2fa: (password: string) => post<{ totp_enabled: boolean }>("/me/2fa/disable", { password }),
  reset2fa: (userId: string) => post<{ totp_enabled: boolean }>(`/settings/users/${userId}/2fa/reset`),
  changePassword: (current_password: string, new_password: string) =>
    post<{ detail: string }>("/users/me/password", { current_password, new_password }),
  loginWithCode: (email: string, password: string, otp_code?: string) =>
    post<TokenPair | { two_factor_required: true; detail: string }>("/auth/login", { email, password, otp_code }),

  /* ------------------------------------------- client portal (SET-03) */
  clientPortal: () => get<ClientPortalPerms>("/settings/client-portal"),
  saveClientPortal: (modules: Record<string, boolean>) => put<ClientPortalPerms>("/settings/client-portal", { modules }),
  jobClientPortal: (jobId: string) => get<JobClientPortalPerms>(`/settings/client-portal/jobs/${jobId}`),
  saveJobClientPortal: (jobId: string, modules: Record<string, boolean>) =>
    put<JobClientPortalPerms>(`/settings/client-portal/jobs/${jobId}`, { modules }),
  clearJobClientPortal: (jobId: string) => del(`/settings/client-portal/jobs/${jobId}`),
  homeownerPermissions: () => get<HomeownerPerms>("/homeowner/permissions"),

  /* ------------------------------------------- directory + invites (SET-05) */
  portalAccess: (kind: "client" | "sub" | "internal", search?: string) =>
    get<PortalAccessRow[]>(`/directory/portal-access${qs({ kind, search })}`),
  invite: (body: { kind: "client" | "sub" | "internal"; email?: string; full_name?: string; buyer_id?: string; vendor_id?: string; role?: string; custom_role_id?: string; message?: string }) =>
    post<InviteResult>("/directory/invites", body),
  revokeInvite: (id: string) => post(`/directory/invites/${id}/revoke`),
  inviteInfo: (token: string) => get<InviteInfo>(`/invites/${encodeURIComponent(token)}`),
  acceptInvite: (token: string, password: string, full_name?: string) =>
    post<TokenPair>(`/invites/${encodeURIComponent(token)}/accept`, { password, full_name }),

  /* ------------------------------------------------ messages (MSG-02/03) */
  box: (box: string, f: { folder_id?: string; job_id?: string; channel?: string; search?: string } = {}) =>
    get<ThreadRow[]>(`/messages/box/${box}${qs(f)}`),
  thread: (threadId: string) => get<MessageRow[]>(`/messages/threads/${threadId}`),
  send: (body: { subject: string; body: string; recipient_ids: string[]; job_id?: string | null }) =>
    post<MessageRow>("/messages", body),
  reply: (threadId: string, body: string) => post<MessageRow>(`/messages/threads/${threadId}/reply`, { body }),
  moveThread: (threadId: string, folder_id: string | null, trash?: boolean) =>
    post(`/messages/threads/${threadId}/move`, { folder_id, trash }),
  fileToJob: (threadId: string, job_id: string | null) => post(`/messages/threads/${threadId}/job`, { job_id }),
  createDraft: (body: { subject: string; body: string; recipient_ids: string[]; job_id?: string | null }) =>
    post<MessageRow>("/messages/drafts", body),
  getDraft: (id: string) => get<MessageRow>(`/messages/drafts/${id}`),
  updateDraft: (id: string, body: { subject?: string; body?: string; recipient_ids?: string[]; job_id?: string | null }) =>
    patch<MessageRow>(`/messages/drafts/${id}`, body),
  sendDraft: (id: string) => post<MessageRow>(`/messages/drafts/${id}/send`),
  deleteDraft: (id: string) => del(`/messages/drafts/${id}`),
  folders: () => get<Folder[]>("/messages/folders"),
  createFolder: (name: string) => post<Folder>("/messages/folders", { name }),
  renameFolder: (id: string, name: string) => patch<Folder>(`/messages/folders/${id}`, { name }),
  deleteFolder: (id: string) => del(`/messages/folders/${id}`),
  jobContacts: (jobId: string) => get<JobContact[]>(`/messages/job-contacts${qs({ job_id: jobId })}`),

  /* ------------------------------------------------ portal messaging (POR-04) */
  portalThreads: (side: "homeowner" | "portal") => get<ThreadRow[]>(`/${side}/messages`),
  portalJobs: (side: "homeowner" | "portal") => get<{ id: string; name: string }[]>(`/${side}/messages/jobs`),
  portalThread: (side: "homeowner" | "portal", id: string) => get<MessageRow[]>(`/${side}/messages/threads/${id}`),
  portalSend: (side: "homeowner" | "portal", body: { subject: string; body: string; job_id?: string | null }) =>
    post<MessageRow>(`/${side}/messages`, body),
  portalReply: (side: "homeowner" | "portal", id: string, body: string) =>
    post<MessageRow>(`/${side}/messages/threads/${id}/reply`, { body }),

  /* ------------------------------------------------ surveys (MSG-06/POR-08) */
  surveyQuestions: (includeInactive = false) =>
    get<SurveyQuestionDef[]>(`/surveys/questions${qs({ include_inactive: includeInactive || undefined })}`),
  createSurveyQuestion: (body: { text: string; qtype: string; options?: string[] | null; category?: string | null }) =>
    post<SurveyQuestionDef>("/surveys/questions", body),
  updateSurveyQuestion: (id: string, body: Partial<SurveyQuestionDef>) => patch<SurveyQuestionDef>(`/surveys/questions/${id}`, body),
  deleteSurveyQuestion: (id: string) => del(`/surveys/questions/${id}`),
  importSurveyQuestions: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return http.upload<{ created: number; errors: string[] }>("/surveys/questions/import", fd);
  },
  surveyTemplates: () => get<SurveyTemplate[]>("/surveys/templates"),
  standardSurvey: () => get<{ name: string; questions: SurveyQuestionDef[] }>("/surveys/templates/standard"),
  createSurveyTemplate: (body: { name: string; description?: string | null; questions: Omit<SurveyQuestionDef, "id">[] }) =>
    post<SurveyTemplate>("/surveys/templates", body),
  updateSurveyTemplate: (id: string, body: { name?: string; description?: string | null; questions?: Partial<SurveyQuestionDef>[]; is_active?: boolean }) =>
    patch<SurveyTemplate>(`/surveys/templates/${id}`, body),
  deleteSurveyTemplate: (id: string) => del(`/surveys/templates/${id}`),
  sendSurvey: (body: { job_id: string; stage: string; template_id?: string | null; title?: string | null }) =>
    post<{ id: string }>("/surveys", body),
  groupedSurvey: (templateId?: string, jobId?: string) =>
    get<{ name: string; responses: number; questions: GroupedQuestion[] }>(`/surveys/grouped${qs({ template_id: templateId, job_id: jobId })}`),
  surveyDetail: (id: string) =>
    get<{ title: string | null; questions: SurveyQuestionDef[]; answers: Record<string, unknown> }>(`/surveys/${id}/questions`),
  mySurveys: () => get<PortalSurvey[]>("/homeowner/surveys"),
  answerSurvey: (id: string, answers: Record<string, unknown>) =>
    post<PortalSurvey>(`/homeowner/surveys/${id}/respond`, { answers }),
  declineSurvey: (id: string) => post<PortalSurvey>(`/homeowner/surveys/${id}/decline`),
};

export type { AppNotification };
