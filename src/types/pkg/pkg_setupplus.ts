// pkg_setupplus types. Owned by the pkg_setupplus agent.

/* ---------------------------------------------------------------- #3 */
export type LicenseState = { status: "none" | "ok" | "expiring" | "expired"; days_left: number | null; message: string | null };
export type UserProfileExt = {
  user_id: string;
  license_number: string | null;
  license_expires_on: string | null;
  license: LicenseState;
  commission_type: "flat" | "percent" | null;
  commission_amount: number | null;
  compensation_description: string | null;
  show_reports: "all" | "favourites";
};
export type UserProfileInput = Partial<Omit<UserProfileExt, "user_id" | "license">>;
export type LicenseAlert = LicenseState & { user_id: string; full_name: string; license_number: string | null; license_expires_on: string };
export type ReportRow = { key: string; title: string; group: string; favourite: boolean; href: string };
export type ReportFavourites = { show_reports: "all" | "favourites"; favourites: ReportRow[]; catalogue: ReportRow[] };

/* ----------------------------------------------------------- #26 / #84 */
export type Opt = { value: string; label: string };
export type TodoMeta = {
  origins: Opt[];
  task_types: Opt[];
  target_types: Opt[];
  date_ranges: string[];
  templates: { id: string; name: string; kind: "email" | "letter"; category: string }[];
  users: { id: string; full_name: string }[];
};
export type SpTodo = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: "open" | "done";
  priority: string;
  job_id: string | null;
  completed_at: string | null;
  overdue: boolean;
  assignees: { id: string; full_name: string }[];
  origin: string;
  origin_label: string;
  task_type: string;
  target_type: string | null;
  target_id: string | null;
  target_name: string | null;
  template_id: string | null;
  template_name: string | null;
  template_kind: string | null;
  recipient_email: string | null;
  auto_send: boolean;
  send_status: string | null;
  sent_at: string | null;
  send_error: string | null;
  mktg_send_id: string | null;
  dismissed: boolean;
};
export type TodoFilters = {
  range?: string;
  start?: string;
  end?: string;
  origin?: string;
  task_type?: string;
  assignee?: string;
  hide_overdue?: boolean;
  status?: "open" | "done" | "all";
  target?: string;
  include_dismissed?: boolean;
  search?: string;
};
export type TodoExtInput = {
  origin?: string;
  task_type?: string;
  target_type?: string | null;
  target_id?: string | null;
  template_id?: string | null;
  recipient_email?: string | null;
  auto_send?: boolean;
};
export type TodoCreate = TodoExtInput & {
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority?: "low" | "normal" | "high";
  assignee_ids?: string[];
  job_id?: string | null;
};
export type SendResult = {
  send_id: string | null;
  total: number;
  sent?: number;
  held?: number;
  suppressed?: number;
  skipped?: number | { todo_id: string; title: string; error: string }[];
  failed?: number;
  queued?: number;
  generated?: number;
  pages?: number;
  document_id?: string | null;
  results?: { todo_id: string; title: string; to: string | null; status: string; error?: string; subject?: string }[];
};
export type DirContact = { target_type: string; id: string; name: string; company: string | null; email: string | null; phone: string | null };

/* --------------------------------------------------------------- #68 */
export type Salutation = { id: string; label: string; sort_order: number; is_active: boolean; used: number };
export type MergeTag = { tag: string; group: string; label: string; token: string };

/* --------------------------------------------------------------- #69 */
export type QType = "text" | "choice" | "yes_no" | "number";
export type Question = {
  id: string;
  question: string;
  qtype: QType;
  options: string[];
  help_text: string | null;
  is_required: boolean;
  is_active: boolean;
  sort_order: number;
  answers: number;
};
export type QuestionInput = Partial<Omit<Question, "id" | "sort_order" | "answers" | "options">> & { question?: string; options?: string[] | null };
export type LeadAnswers = {
  lead_id: string;
  lead_name: string;
  salutation: string | null;
  questions: (Question & { value: string | null; answered_at: string | null })[];
  missing_required: string[];
};
export type ImportField = { key: string; label: string };
export type CrmImport = {
  id: string;
  target: "leads" | "realtors";
  filename: string;
  source_system: string | null;
  status: "uploaded" | "mapped" | "committed" | "failed";
  headers: string[];
  row_count: number;
  mapping: Record<string, string>;
  dedupe_by: "email" | "phone" | "email_phone" | "none";
  on_duplicate: "skip" | "update" | "create";
  defaults: Record<string, string>;
  stats: Record<string, number> | null;
  created_at: string;
  committed_at: string | null;
  created_by?: string | null;
  sample?: Record<string, string>[];
  log?: Record<string, unknown>[];
  fields?: ImportField[];
};
export type ImportPreview = {
  summary: { total: number; create: number; update: number; skip: number; error: number };
  rows: { row: number; action: "create" | "update" | "skip" | "error"; detail: string | null; match_id: string | null; record: Record<string, string | null> }[];
};

/* --------------------------------------------------------------- #71 */
export type WCategory = {
  id: string;
  key: string;
  name: string;
  legacy_category: string | null;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  used: number;
  legacy_requests?: number;
};
export type WPackageItem = { category_id: string; category_name?: string; coverage_months: number; coverage_label: string | null };
export type WPackage = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  is_default: boolean;
  communities: string[];
  items: WPackageItem[];
};
export type CommunityPackage = {
  community_id: string;
  community_name: string;
  package_id: string | null;
  package_name: string | null;
  effective_package: string | null;
  uses_default: boolean;
};
export type CoverageItem = WPackageItem & { expires_on: string | null; in_coverage: boolean | null; days_left: number | null; suggestion: string };
export type RequestCoverage = {
  request_id: string;
  category_id: string | null;
  category_name: string | null;
  package_id: string | null;
  package_name: string | null;
  closing_date: string | null;
  coverage_months: number;
  coverage_label: string | null;
  source: "package" | "default_rules";
  current_coverage: string;
  expires_on: string | null;
  in_coverage: boolean | null;
  days_left: number | null;
  suggestion: string;
  package_items: CoverageItem[];
};
