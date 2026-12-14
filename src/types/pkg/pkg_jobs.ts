// Jobs, job dashboard, company settings, localisation — types (pkg_jobs).
import type { Job } from "@/types/api";

export type ContractType = "fixed_price" | "open_book";
export type MarkupMode = "markup" | "margin";

/* ------------------------------------------------------------- summary */

export interface DashItem {
  key: string;
  label: string;
  count: number;
  /** Job tab to open, or null when `href` is a page. */
  tab: string | null;
  href: string | null;
}

export interface AgendaItem {
  kind: "schedule_item" | "task";
  id: string;
  title: string;
  status: string;
  milestone?: boolean;
  color?: string | null;
  starts?: boolean;
  ends?: boolean;
  task_type?: string;
}

export interface AgendaDay {
  date: string;
  is_workday: boolean;
  note: string | null;
  items: AgendaItem[];
}

export interface ActivityItem {
  kind: string;
  id: string;
  title: string;
  at: string;
  who: string | null;
  verb: string;
  status: string | null;
  tab: string | null;
}

export interface JobSummaryData {
  job: { id: string; job_number: string; display_name: string; display_address: string | null; status: string };
  clients: { name: string; email: string | null; phone: string | null; source: string }[];
  project_managers: { id: string; full_name: string }[];
  superintendent: { id: string; full_name: string } | null;
  past_due_for_you: DashItem[];
  past_due_for_team: DashItem[];
  due_today: DashItem[];
  action_items: DashItem[];
  clocked_in: { count: number; names: string[] };
  shared_this_month: { total: number; client_updates: number; daily_logs: number };
  agenda: AgendaDay[];
  activity: ActivityItem[];
  activity_kinds: string[];
  generated_at: string;
}

/* ------------------------------------------------------- price summary */

export interface PriceSummary {
  job_id: string;
  job_name: string;
  job_address: string | null;
  contract_type: ContractType;
  source: string;
  original_price: number;
  approved_change_orders: number;
  pending_change_orders: number;
  selections_total: number;
  contract_price: number;
  payments_received: number;
  remaining_to_pay: number;
  percent_paid: number;
  open_book: {
    markup_mode: MarkupMode;
    markup_pct: number;
    actual_cost: number;
    actual_markup: number;
    actual_price: number;
    projected_cost: number;
    projected_price: number;
  };
  change_orders: { id: string; number: string; title: string; status: string; amount: number; date: string | null; responsible_party: string }[];
  selections: { id: string; title: string; amount: number; date: string | null }[];
  payments: { id: string; invoice_number: string; amount: number; date: string | null; method: string | null; reference: string | null }[];
}

/* ------------------------------------------------------------- details */

export interface MemberRef {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

export interface JobDetails {
  job_id: string;
  job_number: string;
  display_name: string;
  status: string;
  name: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  permit_number: string | null;
  superintendent_id: string | null;
  contract_type: ContractType;
  prefix: string | null;
  external_ref: string | null;
  job_group: string | null;
  funded_by_loan: boolean;
  square_feet: number | null;
  lot_info: string | null;
  notes_internal: string | null;
  notes_subs: string | null;
  schedule_color: string | null;
  projected_start: string | null;
  actual_start: string | null;
  projected_completion: string | null;
  forecast_completion: string | null;
  actual_completion: string | null;
  update_actual_from_schedule: boolean;
  access_restricted: boolean;
  allow_allowances: boolean;
  markup_mode: MarkupMode;
  markup_pct: string | number | null;
  projection_reference: "system" | "budget" | "estimate";
  po_limit_each: string | number | null;
  po_limit_total: string | number | null;
  is_template: boolean;
  template_description: string | null;
  created_from_template: string | null;
  project_managers: MemberRef[];
  internal_users: MemberRef[];
  bill_approvers: MemberRef[];
}

export type JobDetailsPatch = Partial<
  Omit<JobDetails, "job_id" | "job_number" | "display_name" | "status" | "project_managers" | "internal_users" | "bill_approvers" | "created_from_template" | "forecast_completion" | "actual_completion" | "name" | "street" | "city" | "state" | "zip" | "permit_number" | "superintendent_id">
> & {
  project_manager_ids?: string[];
  internal_user_ids?: string[];
  bill_approver_ids?: string[];
};

export interface VendorAccessRow {
  id: string;
  vendor_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  contact_name: string | null;
  invited_at: string | null;
  purchase_orders: number;
  schedule_items: number;
}

export interface JobAccess {
  job_id: string;
  restricted: boolean;
  internal_users: MemberRef[];
  project_managers: MemberRef[];
  superintendent_id: string | null;
  vendors: VendorAccessRow[];
}

export interface StaffUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

/* ---------------------------------------------------------- list extras */

export interface JobListExtra {
  job_id: string;
  schedule_color: string | null;
  square_feet: number | null;
  contract_type: ContractType;
  is_template: boolean;
  job_group: string | null;
  external_ref: string | null;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  map_status: "mapped" | "not_mapped";
}

/* ------------------------------------------------------------ templates */

export interface TemplateCounts {
  schedule_items: number;
  selections: number;
  budget_lines: number;
  tasks: number;
  folders: number;
}

export interface JobTemplate {
  key: string;
  kind: "job" | "recommended";
  job_id: string | null;
  name: string;
  description: string | null;
  job_type: string | null;
  counts: TemplateCounts;
  selected: boolean;
}

export interface TemplateLists {
  selected: JobTemplate[];
  mine: JobTemplate[];
  recommended: JobTemplate[];
}

export type TemplatePart = "schedule" | "selections" | "budget" | "tasks" | "folders";

export interface TemplateCopyResult {
  schedule_items: number;
  dependencies: number;
  selections: number;
  budget_lines: number;
  tasks: number;
  folders: number;
  skipped: string[];
}

/* ------------------------------------------------------------- company */

export interface CompanyJobSettings {
  default_contract_type: ContractType;
  default_markup_pct: string | number | null;
  continuous_numbering: boolean;
  job_number_prefix: string;
  default_cost_setting: "line_items" | "flat";
  client_invite_subject: string | null;
  client_invite_body: string | null;
  selected_templates: string[];
  next_job_number: string;
}

export interface CompanyProfile {
  id: string;
  name: string;
  legal_name: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  license_number: string | null;
  currency: string;
  timezone: string;
  date_format: "MM/DD/YYYY" | "DD/MM/YYYY" | "YYYY-MM-DD";
  units: "imperial" | "metric";
  has_logo: boolean;
  logo_url: string | null;
  logo_updated_at: string | null;
}

/* --------------------------------------------------------------- search */

export interface SearchHit {
  id: string;
  type: string;
  title: string;
  subtitle: string | null;
  href: string;
}

export interface SearchResults {
  query: string;
  total: number;
  groups: { type: string; label: string; items: SearchHit[] }[];
}

export interface NewJobFromTemplateResult {
  job: Job;
  copied: TemplateCopyResult;
}
