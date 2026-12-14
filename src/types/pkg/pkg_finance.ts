// Estimate, catalog, budget, POs, bills, invoices, bids, financial reports — types.
// Money fields from the /finance/* endpoints are numbers (not the "123.45" strings the
// older endpoints return).

export type CostType = "labor" | "material" | "subcontractor" | "equipment" | "other";
export const COST_TYPES: CostType[] = ["labor", "material", "subcontractor", "equipment", "other"];

export type FileRef = { id: string; name: string; content_type: string | null; size_bytes: number | null; created_at: string };

/* ---------------------------------------------------------------- catalog */
export type CatalogCategory = { id: string; name: string; sort_order: number };
export type CatalogItem = {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  cost_code_id: string | null;
  cost_code: string | null;
  cost_code_name: string | null;
  cost_type: CostType;
  unit: string | null;
  unit_cost: number;
  markup_percent: number;
  unit_price: number;
  vendor_id: string | null;
  vendor_name: string | null;
  is_active: boolean;
};
export type CatalogItemInput = Partial<Omit<CatalogItem, "id" | "unit_price" | "category_name" | "cost_code" | "cost_code_name" | "vendor_name">> & { name?: string };

/* -------------------------------------------------------------- estimates */
export type EstLine = {
  id: string;
  estimate_id: string;
  group_name: string;
  subgroup_name: string | null;
  description: string;
  cost_code_id: string | null;
  cost_code: string | null;
  cost_code_name: string | null;
  cost_type: CostType | null;
  internal_notes: string | null;
  unit: string | null;
  quantity: number;
  unit_cost: number;
  markup_percent: number;
  margin_percent: number;
  unit_price: number;
  builder_cost: number;
  client_price: number;
  catalog_item_id: string | null;
  sort_order: number;
};
export type EstimateDetail = {
  id: string;
  job_id: string;
  title: string;
  status: "draft" | "sent" | "accepted" | "declined";
  default_markup_percent: number;
  tax_percent: number;
  issued_on: string | null;
  notes: string | null;
  is_locked: boolean;
  locked_at: string | null;
  sent_to_budget_at: string | null;
  total_cost: number;
  subtotal: number;
  tax_amount: number;
  total_price: number;
  margin: number;
  margin_percent: number;
  items: EstLine[];
  imported?: number;
};
export type EstLineInput = {
  description?: string;
  group_name?: string;
  subgroup_name?: string | null;
  cost_code_id?: string | null;
  cost_type?: CostType | null;
  internal_notes?: string | null;
  unit?: string | null;
  quantity?: number;
  unit_cost?: number;
  markup_percent?: number;
  margin_percent?: number;
  client_price?: number;
};
export type BudgetChange = {
  cost_code_id: string;
  cost_code: string | null;
  cost_code_name: string | null;
  current: number | null;
  new: number;
  action: "add" | "update" | "unchanged";
  blocked: boolean;
};
export type BudgetPreview = {
  budget_exists: boolean;
  budget_status: string | null;
  changes: BudgetChange[];
  skipped: { item_id: string; description: string; builder_cost: number }[];
  can_send: boolean;
  reason: string | null;
  total: number;
};

/* ----------------------------------------------------------------- budget */
export type BudgetViewLine = {
  line_id: string | null;
  cost_code_id: string | null;
  cost_code: string | null;
  cost_code_name: string;
  description: string | null;
  vendor_id: string | null;
  vendor_name: string | null;
  budgeted_hours: number | null;
  on_budget: boolean;
  original: number;
  revised: number;
  committed: number;
  bills: number;
  time_clock: number;
  credits: number;
  actual: number;
  projected: number;
  variance: number;
  editable: boolean;
};
export type BudgetView = {
  job_id: string;
  has_budget: boolean;
  budget_id: string | null;
  status: string | null;
  include_time_clock: boolean;
  lines: BudgetViewLine[];
  totals: Record<"original" | "revised" | "committed" | "bills" | "time_clock" | "credits" | "actual" | "projected" | "variance", number>;
};

/* ------------------------------------------------------------- schedule */
export type ScheduleTaskOption = { id: string; name: string; sequence: number; scheduled_start: string | null; scheduled_finish: string | null; status: string };

/* ------------------------------------------------------- purchase orders */
export type VarianceCode = { id: string; code: string; name: string; is_active: boolean };
export type POLine = {
  id: string;
  cost_code_id: string;
  cost_code: string | null;
  cost_code_name: string | null;
  description: string | null;
  cost_type: CostType | null;
  quantity: number | null;
  unit: string | null;
  unit_cost: number | null;
  amount: number;
  catalog_item_id: string | null;
};
export type POLineInput = {
  cost_code_id: string;
  description?: string | null;
  cost_type?: CostType | null;
  quantity?: number | null;
  unit?: string | null;
  unit_cost?: number | null;
  amount?: number | null;
  catalog_item_id?: string | null;
};
export type POBillRef = {
  id: string;
  invoice_number: string;
  title: string | null;
  status: string;
  invoice_date: string | null;
  total: number;
  paid_date: string | null;
  submitted_via_portal: boolean;
  lien_waiver_received: boolean;
  lien_waiver_submitted_on: string | null;
  files?: FileRef[];
};
export type PODetail = {
  id: string;
  po_number: string;
  title: string | null;
  status: string;
  job_id: string;
  job_number: string | null;
  job_name: string | null;
  vendor_id: string;
  vendor_name: string | null;
  materials_only: boolean;
  required_by: string | null;
  schedule_task_id: string | null;
  schedule_task: { id: string; name: string; scheduled_finish: string | null } | null;
  scheduled_completion: string | null;
  scope_of_work: string | null;
  notes: string | null;
  issued_date: string | null;
  acknowledged_on: string | null;
  completed_on: string | null;
  work_complete_reported_on: string | null;
  retainage_percent: number;
  total: number;
  invoiced_total: number;
  billed_to_date: number;
  remaining_to_bill: number;
  paid_total: number;
  lines: POLine[];
  bills: POBillRef[];
  assigned_user_id?: string | null;
  assigned_user_name?: string | null;
  internal_notes?: string | null;
  is_variance?: boolean;
  variance_code_id?: string | null;
  variance_code?: string | null;
  po_files?: FileRef[];
};
export type POHeaderInput = {
  title?: string | null;
  assigned_user_id?: string | null;
  materials_only?: boolean;
  required_by?: string | null;
  schedule_task_id?: string | null;
  scope_of_work?: string | null;
  internal_notes?: string | null;
  notes?: string | null;
  is_variance?: boolean;
  variance_code_id?: string | null;
  retainage_percent?: number;
};
export type PORow = {
  id: string;
  po_number: string;
  title: string | null;
  status: string;
  job_id: string;
  vendor_id: string;
  is_variance: boolean;
  variance_code: string | null;
  materials_only: boolean;
  schedule_task_id: string | null;
  total: number;
  billed_to_date: number;
  required_by: string | null;
  work_complete_reported_on: string | null;
  files: number;
};

/* ------------------------------------------------------------------ bills */
export type BillTab = "inbox" | "review" | "ready" | "paid" | "all";
export const BILL_TABS: BillTab[] = ["inbox", "review", "ready", "paid", "all"];
export const BILL_TAB_LABEL: Record<BillTab, string> = { inbox: "Inbox", review: "In review", ready: "Ready for payment", paid: "Paid", all: "All bills" };
export type BillRow = {
  id: string;
  invoice_number: string;
  title: string | null;
  status: string;
  job_id: string;
  vendor_id: string;
  vendor_name: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  paid_date: string | null;
  total: number;
  net_payable: number;
  lines: number;
  submitted_via_portal: boolean;
  lien_waiver_received: boolean;
  lien_waiver_submitted_on: string | null;
  is_overdue: boolean;
  files: number;
};
export type BillPipeline = { tab: BillTab; default_tab: BillTab; counts: Record<BillTab, number>; rows: BillRow[] };
export type BillLine = {
  id: string;
  cost_code_id: string;
  cost_code: string | null;
  cost_code_name: string | null;
  description: string | null;
  cost_type: CostType | null;
  quantity: number | null;
  unit: string | null;
  unit_cost: number | null;
  amount: number;
  purchase_order_line_id: string | null;
};
export type BillDetail = Omit<BillRow, "lines" | "files"> & {
  job_number: string | null;
  approved_date: string | null;
  notes: string | null;
  retainage_amount: number;
  lines: BillLine[];
};
export type BillLineInput = {
  cost_code_id: string;
  description?: string | null;
  cost_type?: CostType | null;
  quantity?: number | null;
  unit?: string | null;
  unit_cost?: number | null;
  amount?: number | null;
  purchase_order_line_id?: string | null;
};
export type VendorCredit = {
  id: string;
  credit_number: string;
  vendor_id: string;
  vendor_name: string | null;
  job_id: string;
  cost_code_id: string;
  cost_code: string | null;
  amount: number;
  credit_date: string;
  reason: string | null;
  status: "open" | "applied" | "void";
  applied_invoice_id: string | null;
  applied_invoice_number: string | null;
};

/* ------------------------------------------------------------- cost inbox */
export type InboxLine = {
  id: string;
  description: string;
  cost_code_id: string | null;
  cost_code: string | null;
  cost_type: CostType | null;
  quantity: number;
  unit: string | null;
  unit_cost: number;
  amount: number;
  is_sales_tax: boolean;
};
export type InboxDetail = {
  id: string;
  title: string;
  status: string;
  amount: number;
  purchase_date: string | null;
  due_date: string | null;
  description: string | null;
  tags: string[];
  job_id: string | null;
  vendor_id: string | null;
  cost_code_id: string | null;
  notes: string | null;
  invoice_id: string | null;
  bill_number: string | null;
  files: FileRef[];
  subtotal: number;
  sales_tax: number;
  lines: InboxLine[];
};

/* ------------------------------------------------------- client invoices */
export type DisplaySettings = {
  hide_line_items: boolean;
  combine_by_cost_code: boolean;
  show_payment_code: boolean;
  columns: ("description" | "quantity" | "unit" | "unit_price" | "total")[];
};
export type ClientInvoiceLine = {
  id: string;
  description: string;
  unit: string | null;
  quantity: number;
  unit_cost: number;
  markup_percent: number;
  unit_price: number;
  extended_cost: number;
  extended_price: number;
  cost_code_id: string | null;
  cost_code: string | null;
  progress_percent: number | null;
  progress_base: number | null;
  sort_order: number;
};
export type ClientPaymentRow = { id: string; amount: number; paid_on: string; method: string; reference: string | null; notes: string | null };
export type ClientInvoiceDetail = {
  id: string;
  job_id: string;
  invoice_number: string;
  title: string;
  kind: string;
  status: string;
  issue_date: string | null;
  due_date: string | null;
  viewed_by_owner_on: string | null;
  payment_terms: string | null;
  invoice_description: string | null;
  closing_text: string | null;
  notes: string | null;
  schedule_task_id: string | null;
  schedule_task: { id: string; name: string; scheduled_finish: string | null } | null;
  tax_group_id: string | null;
  tax_rate_percent: number;
  billing_mode: "line_items" | "flat_fee";
  display_settings: DisplaySettings;
  has_own_display: boolean;
  subtotal: number;
  effective_subtotal: number;
  tax_amount: number;
  retainage_amount: number;
  total_price: number;
  amount_paid: number;
  balance_due: number;
  paid_on: string | null;
  lines: ClientInvoiceLine[];
  payments: ClientPaymentRow[];
  files: FileRef[];
  online_payments_enabled: boolean;
};
export type ClientInvoicePatch = {
  title?: string;
  issue_date?: string | null;
  due_date?: string | null;
  payment_terms_days?: number;
  schedule_task_id?: string | null;
  invoice_description?: string | null;
  closing_text?: string | null;
  notes?: string | null;
  tax_group_id?: string | null;
  billing_mode?: "line_items" | "flat_fee";
  subtotal?: number;
  retainage_amount?: number;
  display_settings?: Partial<DisplaySettings> | null;
};
export type ClientView = {
  id: string;
  invoice_number: string;
  title: string;
  status: string;
  kind: string;
  company_name: string | null;
  job_number: string | null;
  job_name: string | null;
  job_address: string | null;
  issue_date: string | null;
  due_date: string | null;
  payment_terms: string | null;
  schedule_item: string | null;
  invoice_description: string | null;
  closing_text: string | null;
  columns: DisplaySettings["columns"];
  hide_line_items: boolean;
  show_payment_code: boolean;
  lines: { description: string; quantity: number | null; unit: string | null; unit_price: number | null; total: number }[];
  subtotal: number;
  tax_amount: number;
  retainage_amount: number;
  total: number;
  amount_paid: number;
  balance_due: number;
  payments: { paid_on: string; amount: number; method: string }[];
  can_pay_online?: boolean;
};
export type ClientInvoiceRow = {
  id: string;
  job_id: string;
  job_number: string | null;
  invoice_number: string;
  title: string;
  kind: string;
  status: string;
  total_price: number;
  total_tax: number;
  retainage: number;
  amount_paid: number;
  balance_due: number;
  viewed_by_owner_on: string | null;
  issue_date: string | null;
  due_date: string | null;
  date_paid: string | null;
  files: number;
  comments: number;
  is_overdue: boolean;
};
export type JobStrip = {
  original_price: number;
  approved_change_orders: number;
  revised_price: number;
  source: string;
  invoiced: number;
  paid: number;
  credit_memos: number;
  unapplied_deposits: number;
  remaining_to_invoice: number;
  remaining_balance: number;
};
export type ClientPaymentListRow = {
  id: string;
  paid_on: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  invoice_id: string;
  invoice_number: string;
  invoice_title: string;
  job_id: string;
  job_number: string | null;
};
export type CreditMemo = {
  id: string;
  job_id: string;
  memo_number: string;
  title: string;
  amount: number;
  issue_date: string | null;
  reason: string | null;
  status: "draft" | "issued" | "applied" | "void";
  applied_invoice_id: string | null;
  applied_invoice_number: string | null;
};
export type Deposit = {
  id: string;
  job_id: string;
  deposit_number: string;
  title: string;
  amount: number;
  requested_on: string | null;
  due_date: string | null;
  status: "requested" | "received" | "applied" | "void";
  received_on: string | null;
  method: string | null;
  reference: string | null;
  notes: string | null;
  applied_invoice_id: string | null;
  applied_invoice_number: string | null;
};
export type TaxRate = { id: string; name: string; rate_percent: number; is_active: boolean };
export type TaxGroup = { id: string; name: string; is_default: boolean; is_active: boolean; rate_ids: string[]; rate_percent: number };
export type PaymentsConfig = { enabled: boolean; provider: string | null; webhook_configured: boolean; message: string | null };

/* ------------------------------------------------------------------- bids */
export type BidLine = { id: string; description: string; cost_code_id: string | null; cost_code: string | null; cost_type: CostType | null; quantity: number; unit: string | null };
export type BidDetailRow = {
  id: string;
  vendor_id: string;
  vendor_name: string | null;
  status: string;
  amount: number | null;
  submitted_date: string | null;
  notes: string | null;
  decline_reason: string | null;
  submitted_via_portal: boolean;
  stale: boolean;
  line_prices: { line_id: string; unit_cost: number; amount: number }[];
};
export type BidPackageDetail = {
  id: string;
  package_number: string;
  name: string;
  scope: string | null;
  cost_code_id: string;
  cost_code: string | null;
  job_id: string | null;
  status: string;
  bidding_state: "draft" | "open" | "closed" | "template";
  due_date: string | null;
  estimate: number | null;
  pricing_mode: "flat_fee" | "line_items";
  allow_multiple_awards: boolean;
  reminder_days_before: number | null;
  last_reminder_on: string | null;
  schedule_task_id: string | null;
  schedule_task: { id: string; name: string; scheduled_start: string | null } | null;
  released_on: string | null;
  is_open: boolean;
  is_template: boolean;
  document_revision: number;
  lines: BidLine[];
  bids: BidDetailRow[];
  invited: number;
  responses: number;
  approved: number;
  files: FileRef[];
  purchase_order_id?: string | null;
  po_number?: string | null;
};
export type BidBoardRow = { id: string; bidding_state: string; is_template: boolean; released_on: string | null; pricing_mode: string; job_id: string | null; invited: number; responses: number; approved: number };
export type PortalBid = {
  id: string;
  status: string;
  amount: number | null;
  notes: string | null;
  decline_reason: string | null;
  submitted_date: string | null;
  can_respond: boolean;
  package: {
    id: string;
    package_number: string;
    name: string;
    scope: string | null;
    due_date: string | null;
    released_on: string | null;
    pricing_mode: "flat_fee" | "line_items";
    bidding_state: string;
    job_name: string | null;
    schedule_item: string | null;
    scheduled_start: string | null;
  };
  lines: { id: string; description: string; cost_type: string | null; quantity: number; unit: string | null; unit_cost: number | null; amount: number | null }[];
  files: FileRef[];
  package_files: FileRef[];
};

/* ---------------------------------------------------------------- reports */
export type ReportResult<R> = { rows: R[]; totals: Record<string, number> };
export type WipRow = {
  job_id: string; job_number: string; job_name: string; job_status: string;
  contract_amount: number; estimated_cost: number; actual_cost: number; percent_complete: number;
  earned_revenue: number; billed_to_date: number; over_billing: number; under_billing: number;
  estimated_gross_profit: number; cost_to_complete: number;
};
export type CashFlowRow = {
  period_start: string; invoices_in: number; deposits_in: number; inflow: number;
  bills_out: number; po_out: number; outflow: number; net: number; cumulative: number;
};
export type InvoicingRow = {
  job_id: string; job_number: string; job_name: string; job_status: string;
  contract_amount: number; budget: number; invoiced: number; draft: number; paid: number;
  outstanding: number; overdue: number; unbilled: number; percent_billed: number; invoices: number;
};
export type BudgetProjRow = {
  job_id: string; job_number: string; job_name: string; job_status: string;
  original_budget: number; revised_budget: number; committed: number; actual: number; time_clock: number;
  projected: number; variance: number; variance_percent: number; over_budget_lines: number;
};
