// pkg_platform: messaging, notifications, roles, settings, custom fields, history,
// saved views, invites, security, surveys — types.

export type Level = "none" | "view" | "edit";

export interface RecordComment {
  id: string;
  job_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  parent_id: string | null;
  author_id: string | null;
  author_name: string;
  body: string;
  mentions: string[];
  edited_at: string | null;
  created_at: string;
}

export interface Conversation {
  entity_type: string;
  entity_id: string | null;
  label: string;
  job_id: string | null;
  job_name: string | null;
  link: string | null;
  count: number;
  participants: string[];
  last_body: string;
  last_author: string;
  last_at: string;
}

export interface HistoryRow {
  id: string;
  action: "create" | "update" | "delete";
  entity_table: string;
  changes: Record<string, [unknown, unknown]> | null;
  summary: string | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: string;
  field_label: string | null;
}

export type FieldType = "text" | "textarea" | "number" | "date" | "checkbox" | "select" | "multiselect" | "link";

export interface FieldDef {
  id: string;
  entity_type: string;
  label: string;
  data_type: FieldType;
  options: string[] | null;
  required: boolean;
  display_order: number;
  include_in_filters: boolean;
  is_active: boolean;
  help_text: string | null;
  value_count: number;
}

export interface FieldValue {
  field_id: string;
  value: unknown;
}

export interface SavedView {
  id: string;
  list_key: string;
  name: string;
  config: { filters?: Record<string, unknown>; sort?: unknown; columns?: string[]; [k: string]: unknown };
  is_default: boolean;
  created_at: string;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  entity_type: string | null;
  entity_id: string | null;
  actor_id: string | null;
  actor_name: string | null;
  read_at: string | null;
  archived_at: string | null;
  created_at: string;
}

export interface NotificationPage {
  items: AppNotification[];
  total: number;
  unread: number;
}

export interface NotificationPref {
  kind: string;
  label: string;
  in_app: boolean;
  email: boolean;
}

export interface EmailSettings {
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_tls: "none" | "starttls" | "ssl";
  smtp_user: string | null;
  password_set: boolean;
  from_address: string | null;
  from_name: string | null;
  configured: boolean;
  inbound_address: string | null;
  inbound_job_address_example: string | null;
  inbound_secret_hint: string | null;
}

export interface OutboxRow {
  id: string;
  to_email: string;
  subject: string;
  kind: string;
  status: "queued" | "sent" | "failed" | "not_configured";
  error: string | null;
  attempts: number;
  link: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface InboundSettings {
  address: string;
  job_address_pattern: string;
  webhook_path: string;
  secret_header: string;
  secret: string | null;
}

export interface CustomRole {
  id: string;
  name: string;
  description: string | null;
  base_role: string;
  permissions: Record<string, Level>;
  user_count: number;
}

export interface ModuleInfo {
  key: string;
  label: string;
}

export interface MyPermissions {
  role: string;
  custom_role_id: string | null;
  custom_role: string | null;
  modules: Record<string, Level>;
  labels: Record<string, string>;
}

export interface SecuritySettings {
  pw_min_length: number;
  pw_require_upper: boolean;
  pw_require_number: boolean;
  pw_require_symbol: boolean;
  session_timeout_minutes: number;
  require_change_first_login: boolean;
}

export interface SessionRow {
  id: string;
  user_id: string;
  user_name: string | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
  last_seen_at: string | null;
  revoked_at: string | null;
  current: boolean;
}

export interface ClientPortalPerms {
  modules: Record<string, boolean>;
  labels: Record<string, string>;
}

export interface JobClientPortalPerms extends ClientPortalPerms {
  job_id: string;
  overridden: boolean;
  company: Record<string, boolean>;
}

export interface HomeownerPerms extends ClientPortalPerms {
  jobs: { job_id: string; modules: Record<string, boolean> }[];
}

export type PortalStatus = "none" | "invited" | "expired" | "active" | "inactive" | "no_login";

export interface PortalAccessRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  detail: string | null;
  status: PortalStatus;
  user_id: string | null;
  invite_id: string | null;
  invited_at: string | null;
  last_login_at: string | null;
}

export interface InviteResult {
  id: string;
  user_id: string;
  email: string;
  kind: "client" | "sub" | "internal";
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
  accept_link: string | null;
  email_status: string | null;
}

export interface InviteInfo {
  email: string;
  full_name: string | null;
  company: string | null;
  kind: string;
  state: "pending" | "accepted" | "revoked" | "expired";
  expires_at: string;
  password_min_length: number;
  password_rules: { upper: boolean; number: boolean; symbol: boolean };
}

export interface ThreadRow {
  thread_id: string;
  draft_id: string | null;
  subject: string;
  snippet: string;
  last_at: string;
  last_sender: string;
  message_count: number;
  unread: number;
  participants: string[];
  job_id: string | null;
  job_name?: string | null;
  channel: "internal" | "client" | "trade" | "email";
  folder_id: string | null;
}

export interface MessageRow {
  id: string;
  thread_id: string;
  subject: string;
  body: string;
  sender_id: string | null;
  sender_name: string;
  job_id: string | null;
  channel: string;
  external_from: string | null;
  is_draft: boolean;
  draft_recipient_ids: string[];
  created_at: string;
  recipients: { user_id: string; user_name: string; read_at: string | null }[];
}

export interface Folder {
  id: string;
  name: string;
  threads: number;
}

export interface JobContact {
  user_id: string;
  name: string;
  email: string;
  kind: "client" | "sub";
  company: string | null;
}

export type QType = "rating" | "nps" | "text" | "choice" | "yes_no";

export interface SurveyQuestionDef {
  id: string;
  text: string;
  qtype: QType;
  options: string[] | null;
  required?: boolean;
  category?: string | null;
  is_active?: boolean;
}

export interface SurveyTemplate {
  id: string;
  name: string;
  description: string | null;
  questions: SurveyQuestionDef[];
  is_active: boolean;
  sent: number;
  responses: number;
}

export interface GroupedQuestion {
  id: string;
  text: string;
  qtype: QType;
  options: string[] | null;
  responses: number;
  average?: number | null;
  distribution?: Record<string, number>;
  nps?: number;
  counts?: Record<string, number>;
  answers?: string[];
}

export interface PortalSurvey {
  id: string;
  job_id: string;
  job_name: string | null;
  title: string;
  stage: string;
  status: string;
  sent_date: string | null;
  due_date: string | null;
  responded_date: string | null;
  questions: SurveyQuestionDef[];
  answers: Record<string, unknown>;
}
