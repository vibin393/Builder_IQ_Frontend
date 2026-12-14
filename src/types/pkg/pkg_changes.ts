// Change orders, selections, warranty — types (pkg_changes).

export type COStatus = "draft" | "pending_approval" | "approved" | "rejected" | "void";
export type ResponsibleParty = "buyer" | "builder" | "trade";
export type PricingMode = "manual" | "lines" | "flat";
export type CostType = "labor" | "material" | "subcontractor" | "equipment" | "other";
export type DisplayOption = "code" | "description" | "price" | "total" | "item_title";
export type LinkType = "purchase_order" | "rfi" | "drawing" | "specification" | "selection";

export const DISPLAY_OPTIONS: { key: DisplayOption; label: string }[] = [
  { key: "code", label: "Code" },
  { key: "description", label: "Description" },
  { key: "price", label: "Price" },
  { key: "total", label: "Total price" },
  { key: "item_title", label: "Item title" },
];

export interface COLineIn {
  cost_code_id: string;
  title?: string | null;
  description?: string | null;
  cost_type?: CostType | null;
  group_name?: string | null;
  quantity: string;
  unit?: string | null;
  unit_cost: string;
  markup_percent: string;
  vendor_id?: string | null;
}

export interface COLine extends COLineIn {
  id: string;
  cost_code: string | null;
  cost_code_name: string | null;
  amount: string;
  client_price: string;
  sort_order: number;
}

export interface ApproverIn {
  buyer_id?: string | null;
  name: string;
  email?: string | null;
}

export interface Approver extends ApproverIn {
  id: string;
  status: "pending" | "approved" | "declined";
  signature: string | null;
  comment: string | null;
  decided_at: string | null;
  decided_via: "portal" | "link" | null;
  viewed_at: string | null;
  share_path: string;
}

export interface COLink {
  id: string;
  entity_type: LinkType;
  entity_id: string;
  label: string;
  status: string | null;
  amount: string | null;
}

export interface ChangeOrderFull {
  id: string;
  co_number: string;
  job_id: string;
  job_name: string;
  job_address: string | null;
  status: COStatus;
  responsible_party: ResponsibleParty;
  title: string | null;
  description: string;
  reason: string | null;
  pricing_mode: PricingMode;
  flat_fee: string | null;
  price_delta: string;
  cost_delta: string;
  margin_impact: string;
  schedule_days: number;
  approval_deadline: string | null;
  approval_overdue: boolean;
  client_notes: string | null;
  internal_notes: string | null;
  subs_only_notes: string | null;
  scope_of_work: string | null;
  terms: string | null;
  invoice_on_approval: boolean;
  owner_invoice_id: string | null;
  display_options: DisplayOption[];
  sent_at: string | null;
  status_changed_at: string | null;
  approved_date: string | null;
  created_at: string;
  lines: COLine[];
  approvers: Approver[];
  subs: { vendor_id: string; name: string; email: string | null }[];
  links: COLink[];
  counts: { comments: number; files: number; rfis: number; purchase_orders: number };
}

export interface COPayload {
  job_id?: string;
  title?: string | null;
  description?: string;
  reason?: string | null;
  responsible_party?: ResponsibleParty;
  pricing_mode?: PricingMode;
  flat_fee?: string | null;
  price_delta?: string | null;
  schedule_days?: number;
  approval_deadline?: string | null;
  client_notes?: string | null;
  internal_notes?: string | null;
  subs_only_notes?: string | null;
  scope_of_work?: string | null;
  terms?: string | null;
  invoice_on_approval?: boolean;
  display_options?: DisplayOption[];
  lines?: COLineIn[];
  approvers?: ApproverIn[];
  sub_vendor_ids?: string[];
}

export interface CORow {
  id: string;
  co_number: string;
  job_id: string;
  job_name: string;
  title: string | null;
  description: string;
  status: COStatus;
  responsible_party: ResponsibleParty;
  builder_cost: string;
  client_price: string;
  profit: string;
  approval_deadline: string | null;
  approval_overdue: boolean;
  status_changed_at: string | null;
  created_at: string;
  related_pos: string[];
  approvers_total: number;
  approvers_approved: number;
  rfis: number;
  comments: number;
  files: number;
}

export interface ClientLine {
  group_name: string | null;
  code: string | null;
  item_title: string | null;
  description: string | null;
  quantity: string | null;
  unit: string | null;
  unit_price: string | null;
  total: string | null;
}

export interface ClientView {
  id: string;
  co_number: string;
  title: string | null;
  description: string;
  status: COStatus;
  job_name: string;
  job_address: string | null;
  client_names: string[];
  company_name: string;
  company_address: string | null;
  company_phone: string | null;
  license_number: string | null;
  logo_url: string | null;
  scope_of_work: string | null;
  client_notes: string | null;
  terms: string | null;
  approval_wording: string;
  display_options: DisplayOption[];
  flat_fee: boolean;
  lines: ClientLine[];
  total_price: string;
  schedule_days: number;
  approval_deadline: string | null;
  approval_overdue: boolean;
  sent_at: string | null;
  approvers: { name: string; status: string; decided_at: string | null; signature: string | null }[];
  me: { id: string; name: string; status: string; signature: string | null; comment: string | null; decided_at: string | null } | null;
  can_decide: boolean;
}

export interface DecisionResult {
  outcome: "approved" | "declined" | "partially_approved";
  status: COStatus;
  change_order: ClientView;
}

export interface COSettings {
  company_name: string;
  default_terms: string | null;
  approval_wording: string;
  default_display_options: DisplayOption[];
  company_address: string | null;
  company_phone: string | null;
  license_number: string | null;
}

export interface Linkable {
  id: string;
  label: string;
  group: string | null;
}

export interface ReportRow {
  job_id: string;
  job_name: string;
  job_status: string;
  change_orders: number;
  builder_cost: string;
  client_price: string;
  profit: string;
  margin_percent: number | null;
}

/* ------------------------------------------------------------ selections */

export interface Named {
  id: string;
  name: string;
  sort_order: number;
}

export interface SelVendor {
  id: string;
  vendor_id: string;
  name: string;
  role: "installer" | "vendor";
  price_request_status: "none" | "requested" | "received";
  requested_at: string | null;
  quoted_price: string | null;
  note: string | null;
}

export interface BoardChoice {
  id: string;
  description: string;
  price: string;
  is_selected: boolean;
  sort_order: number;
  vendor_id: string | null;
  vendor_name: string | null;
  model_sku: string | null;
  product_url: string | null;
  details: string | null;
  image_ids: string[];
  builder_cost?: string | null;
}

export interface BoardSelection {
  id: string;
  job_id: string;
  job_name: string | null;
  option_id: string | null;
  is_adhoc: boolean;
  title: string;
  code: string | null;
  description: string | null;
  category_id?: string | null;
  category: string | null;
  location_id?: string | null;
  location: string | null;
  allowance_id?: string | null;
  allowance_title: string | null;
  allowance_amount: string | null;
  price: string;
  remaining: string | null;
  quantity: number;
  status: "pending" | "confirmed" | "cancelled";
  approval_status: "not_submitted" | "awaiting" | "approved" | "declined";
  released_at: string | null;
  due_date: string | null;
  approval_deadline: string | null;
  requires_client_selection: boolean;
  buyer_signature: string | null;
  decided_at: string | null;
  decline_reason: string | null;
  comments: number;
  installers?: SelVendor[];
  vendors?: SelVendor[];
  choices: BoardChoice[];
  cost_code_id?: string | null;
  cost?: string;
  sort_order?: number;
}

export interface AllowanceRow {
  id: string;
  job_id: string;
  title: string;
  amount: string;
  notes: string | null;
  selections: number;
  price: string;
  difference: string;
}

export interface Board {
  selections: BoardSelection[];
  allowances: AllowanceRow[];
}

export interface AdhocSelectionIn {
  job_id?: string;
  title?: string;
  description?: string | null;
  category_id?: string | null;
  location_id?: string | null;
  allowance_id?: string | null;
  allowance_amount?: string | null;
  due_date?: string | null;
  cost_code_id?: string | null;
  quantity?: number;
  requires_client_selection?: boolean;
  sort_order?: number;
}

export interface ChoiceIn {
  description?: string;
  price?: string;
  builder_cost?: string | null;
  vendor_id?: string | null;
  model_sku?: string | null;
  product_url?: string | null;
  details?: string | null;
  sort_order?: number;
}

/* --------------------------------------------------------------- warranty */

export interface ClaimDetails {
  request_id: string;
  service_coordinator_id: string | null;
  service_coordinator_name: string | null;
  added_cost: string | null;
  show_to_client: boolean;
  follow_up_date: string | null;
  follow_up_due: boolean;
  original_item: string | null;
  created_by_id: string | null;
  created_by_name: string | null;
  file_count: number;
}

export interface HomeFile {
  id: string;
  name: string;
  content_type: string | null;
  size_bytes: number | null;
}

export interface HomeClaim {
  id: string;
  request_number: string;
  job_id: string;
  title: string;
  description: string | null;
  location: string | null;
  original_item: string | null;
  status: string;
  priority: string;
  submitted_date: string | null;
  resolved_date: string | null;
  notes: { body: string; created_at: string }[];
  files: HomeFile[];
}
