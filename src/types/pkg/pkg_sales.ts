// Sales: leads, activities, proposals — types for the pkg_sales package.

export type ProposalColumn = "item_title" | "description" | "cost_code" | "qty_unit" | "unit_price" | "price";
export type WorksheetColumn =
  | "description"
  | "quantity"
  | "unit"
  | "unit_cost"
  | "cost_type"
  | "builder_cost"
  | "markup"
  | "client_price"
  | "margin"
  | "profit"
  | "internal_notes"
  | "cost_code";

export interface SalesSettings {
  header_layout: "centered" | "left";
  content_layout: "column" | "table";
  show_contact: boolean;
  show_address: boolean;
  show_company_info: boolean;
  display_columns: ProposalColumn[];
  default_title: string | null;
  intro_text: string | null;
  closing_text: string | null;
  release_text: string | null;
  disclaimer_text: string;
  link_valid_days: number;
  company_name: string;
  company_phone: string | null;
  company_email: string | null;
  company_address: string | null;
  company_website: string | null;
  company_license: string | null;
  company_logo_url: string | null;
  worksheet_grouping: "custom" | "cost_code" | "cost_type" | "none";
  worksheet_columns: WorksheetColumn[];
  activity_calendar_view: "week" | "day";
}

export type ActivityKind = "call" | "email" | "text" | "visit" | "appointment" | "note";

export interface LeadActivityType {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: ActivityKind;
  sort_order: number;
  is_active: boolean;
}

export interface ActivityRow {
  id: string;
  lead_id: string;
  lead_name: string;
  lead_status: string;
  activity_type_id: string | null;
  type_name: string;
  type_icon: string;
  type_color: string;
  activity_type: string;
  summary: string;
  occurred_on: string | null;
  start_time: string | null;
  end_time: string | null;
  assigned_to_id: string | null;
  assigned_to_name: string | null;
  attendee_ids: string[];
  reminder_minutes: number | null;
  location: string | null;
  is_completed: boolean;
  is_overdue: boolean;
  is_system: boolean;
  user_id: string | null;
  completed_at: string | null;
}

export interface ActivityInput {
  lead_id: string;
  activity_type_id?: string | null;
  summary: string;
  occurred_on: string;
  start_time?: string | null;
  end_time?: string | null;
  assigned_to_id?: string | null;
  attendee_ids?: string[];
  reminder_minutes?: number | null;
  location?: string | null;
  is_completed?: boolean;
}

export interface ActivityTemplateItem {
  id?: string;
  title: string;
  activity_type_id: string | null;
  day_offset: number;
  start_time: string | null;
  duration_minutes: number | null;
  reminder_minutes: number | null;
  sort_order?: number;
}

export interface ActivityTemplate {
  id: string;
  name: string;
  description: string | null;
  items: ActivityTemplateItem[];
}

export interface ClientContact {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  company: string | null;
  email: string | null;
  secondary_email: string | null;
  phone: string | null;
  cell_phone: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  notes: string | null;
  lead_count: number;
  job_count: number;
}

export type ContactInput = Partial<Omit<ClientContact, "id" | "full_name" | "lead_count" | "job_count">> & {
  first_name: string;
};

export interface JobContactLink {
  id: string;
  job_id: string;
  role: string;
  contact: ClientContact;
}

export interface LeadGridRow {
  id: string;
  title: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  status: string;
  status_label: string;
  source: string;
  rating: string | null;
  confidence: number | null;
  price_min: string | null;
  price_max: string | null;
  project_type: string | null;
  tags: string[];
  assigned_to_id: string | null;
  salesperson_ids: string[];
  salesperson_names: string[];
  created_at: string;
  age_days: number;
  last_contacted_on: string | null;
  next_follow_up: string | null;
  follow_up_overdue: boolean;
  next_activity_on: string | null;
  next_activity_title: string | null;
  proposal_status: string | null;
  proposal_last_viewed: string | null;
  projected_sales_date: string | null;
  sold_on: string | null;
  job_id: string | null;
  job_name: string | null;
  files_count: number;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  opp_street: string | null;
  opp_city: string | null;
  opp_state: string | null;
  opp_zip: string | null;
  external_ref: string | null;
  contact_id: string | null;
  is_open: boolean;
  is_archived: boolean;
  is_prequalified: boolean;
  has_home_to_sell: boolean;
  realtor_id: string | null;
  campaign: string | null;
  notes: string | null;
}

export interface LeadGridQuery {
  search?: string;
  status?: string;
  source?: string;
  tag?: string;
  salesperson_id?: string;
  include_archived?: boolean;
  open_only?: boolean;
}

export type ImportField =
  | "title" | "first_name" | "last_name" | "full_name" | "email" | "phone" | "mobile"
  | "street" | "city" | "state" | "zip" | "opp_street" | "opp_city" | "opp_state" | "opp_zip"
  | "project_type" | "source" | "confidence" | "price_min" | "price_max" | "projected_sales_date"
  | "tags" | "external_ref" | "notes";

export interface ImportRowResult {
  row: number;
  name: string;
  email: string | null;
  outcome: "new" | "duplicate" | "error" | "created" | "skipped";
  detail: string | null;
  lead_id: string | null;
}

export interface ImportResult {
  headers: string[];
  total: number;
  new: number;
  duplicates: number;
  errors: number;
  created: number;
  rows: ImportRowResult[];
}

export interface CreateJobResult {
  lead_id: string;
  job_id: string;
  job_number: string;
  job_name: string;
  contract_price: string | null;
  buyer_id: string | null;
}

export type FormFieldKey =
  | "first_name" | "last_name" | "email" | "phone" | "street" | "city" | "state" | "zip"
  | "project_type" | "budget" | "timeline" | "message";

export interface FormField {
  key: FormFieldKey;
  label: string;
  enabled: boolean;
  required: boolean;
}

export interface WebForm {
  id: string;
  name: string;
  heading: string;
  intro_text: string | null;
  submit_label: string;
  thank_you_text: string;
  fields: FormField[];
  project_types: string[] | null;
  public_token: string;
  accent_color: string;
  is_active: boolean;
  submission_count: number;
  intake_source_id: string | null;
  created_at: string;
}

export interface PublicForm {
  company_name: string;
  heading: string;
  intro_text: string | null;
  submit_label: string;
  thank_you_text: string;
  fields: FormField[];
  project_types: string[] | null;
  accent_color: string;
  honeypot_field: string;
}

export interface PublicProposalLine {
  group_name: string;
  title: string;
  description: string | null;
  cost_code: string | null;
  quantity: string;
  unit: string | null;
  unit_price: string;
  price: string;
}

export interface PublicProposal {
  title: string;
  status: string;
  is_expired: boolean;
  can_respond: boolean;
  sent_on: string | null;
  valid_until: string | null;
  total: string;
  intro_text: string | null;
  closing_text: string | null;
  release_text: string | null;
  disclaimer_text: string;
  columns: ProposalColumn[];
  header_layout: "centered" | "left" | string;
  content_layout: "column" | "table" | string;
  lines: PublicProposalLine[];
  client_name: string | null;
  client_phone: string | null;
  client_email: string | null;
  client_address: string | null;
  company_name: string;
  company_phone: string | null;
  company_email: string | null;
  company_address: string | null;
  company_website: string | null;
  company_license: string | null;
  company_logo_url: string | null;
  accepted_by_name: string | null;
  accepted_at: string | null;
  decided_on: string | null;
  decline_reason: string | null;
}

/** Proposal fields added by this package (on top of the core LeadProposal). */
export interface ProposalExtras {
  intro_text: string | null;
  closing_text: string | null;
  release_text: string | null;
  display_columns: ProposalColumn[] | null;
  total_cost: string;
  total_profit: string;
  margin_percent: string;
  sent_to_email: string | null;
  last_viewed_at: string | null;
  view_count: number;
  accepted_by_name: string | null;
  accepted_ip: string | null;
  accepted_at: string | null;
  decline_reason: string | null;
  disclaimer_text: string | null;
  share_expires_at: string | null;
  has_client_link: boolean;
  client_token: string | null;
}

export interface ProposalItemExtras {
  cost_code_id: string | null;
  cost_type: string | null;
  internal_notes: string | null;
  profit: string;
  margin_percent: string;
}

export interface SalespersonActivityRow {
  salesperson_id: string | null;
  salesperson: string;
  phone_calls: number;
  emails: number;
  follow_ups: number;
  meetings: number;
  website_forms: number;
  other: number;
  total: number;
}

export interface StatusCountRow {
  key: string;
  label: string;
  open: number;
  in_progress: number;
  on_hold: number;
  pending: number;
  lost: number;
  sold: number;
  no_opportunity: number;
  total: number;
}

export interface LeadReports {
  start: string | null;
  end: string | null;
  activities_by_salesperson: SalespersonActivityRow[];
  count_by_salesperson: StatusCountRow[];
  status_by_source: StatusCountRow[];
}
