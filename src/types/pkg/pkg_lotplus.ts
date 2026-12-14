// pkg_lotplus types. Owned by the pkg_lotplus agent (screens 15, 56, 57, 58, 61).

export type LpAllowedPlan = { plan_id: string; code: string; name: string };
export type LpLotOption = {
  id: string; option_id: string; code: string; name: string; price: number | null;
  catalog_price: number | null; notes: string | null; is_required: boolean;
};

export type LpLotExtFields = {
  block: string | null; building: string | null; section: string | null; floor: string | null;
  accounting_code: string | null; sub_accounting_code: string | null;
  takedown_conditions: string | null; order_memo: string | null;
  requested_elevation: string | null; requested_color: string | null;
  custom_lot_number: string | null; lot_url: string | null;
  permit_applied_on: string | null; permit_received_on: string | null;
  construction_manager_id: string | null;
};

export type LpLot = LpLotExtFields & {
  id: string; community_id: string; lot_number: string; address: string | null; postcode: string | null;
  state: string | null; status: string; premium: number | null; phase_id: string | null; phase: string | null;
  plan_id: string | null; plan: string | null; is_reversed: boolean; swing: "Left" | "Right";
  color_scheme: string | null; permit_number: string | null; job_id: string | null; job_number: string | null;
  allowed_plans: LpAllowedPlan[]; options: LpLotOption[];
};

export type LpLotOptionInput = { option_id: string; price: number | null; notes?: string | null; is_required?: boolean };

export type LpImportResult = {
  rows: number; created: number; updated: number; errors: { row: number; error: string }[];
  dry_run: boolean; applied: boolean; columns: string[];
};

export type LpFormatRow = {
  lot_id: string; lot_number: string; formatted: string; duplicate: boolean; current: string | null;
  status: string; locked: boolean;
};
export type LpFormatPreview = { pattern: string; rows: LpFormatRow[]; duplicates: number; locked: number };

export type LpProfile = {
  community_id: string; name: string; code: string; status: string;
  legal_entity_name: string | null; accounting_code: string | null; accounting_code_2: string | null;
  company_account_code: string | null;
  administrator_id: string | null; project_manager_id: string | null; construction_manager_id: string | null;
  assistant_cm_id: string | null; purchasing_manager_id: string | null; sales_manager_id: string | null;
  sales_phone: string | null; sales_fax: string | null; sales_email: string | null;
  construction_phone: string | null; construction_email: string | null;
  warranty_phone: string | null; warranty_fax: string | null; warranty_email: string | null;
  accounting_phone: string | null; accounting_fax: string | null; accounting_email: string | null;
  website: string | null; secondary_company_name: string | null; secondary_address: string | null;
  secondary_city: string | null; secondary_state: string | null; secondary_zip: string | null;
  construction_type: "detached" | "attached" | "stacked" | null; core_lot_price: number | null;
  role_names: Record<string, string | null>;
};

export type LpMemberKind = "user" | "trade" | "broker" | "mortgage";
export type LpMembers = {
  users: { member_id: string | null; user_id: string; name: string; email: string; role: string; position: string | null;
    project_roles: string[]; is_active: boolean; source: string }[];
  trade_partners: { member_id: string | null; vendor_id: string; name: string; email: string | null; phone: string | null;
    trades: string[]; contracts: number; active_contracts: number; position: string | null; source: string }[];
  brokers: { member_id: string; realtor_id: string; name: string; brokerage: string | null; email: string | null;
    phone: string | null; position: string | null }[];
  mortgage_companies: { member_id: string; mortgage_company_id: string; name: string; phone: string | null;
    email: string | null; position: string | null }[];
};
export type LpCandidate = { id: string; name: string; detail: string | null };

export type LpSettings = {
  community_id: string;
  payment_approval_mode: "off" | "prompt" | "auto";
  payment_approval_scope: "task" | "trade";
  stage_payment_prompt: boolean;
  use_company_name_on_forms: boolean;
  warranty_package: string | null;
  co_deposit_required: boolean;
  co_deposit_min_pct: number | null;
  co_deposit_min_amount: number | null;
  custom_lot_number_editable_on_sold: boolean;
  allow_activity_list_edits: boolean;
  default_tax_rate: number | null;
  core_lot_price: number | null;
  construction_type: "detached" | "attached" | "stacked" | null;
  lot_number_format: string | null;
};

export type LpIncentive = {
  id: string; name: string; description: string | null; kind: "amount" | "percent"; value: number;
  starts_on: string | null; ends_on: string | null; is_active: boolean; community_ids: string[]; amount?: number | null;
};
export type LpIncentiveInput = Omit<LpIncentive, "id" | "amount">;

export type LpPaymentPo = {
  id: string; po_number: string; title: string | null; vendor: string | null; status: string; total: number | null;
  linked_to_task: boolean; work_complete_reported_on: string | null;
};
export type LpPaymentPrompt = {
  task_id: string; task_name: string; task_complete: boolean; community_id: string | null;
  mode: "off" | "prompt" | "auto"; scope: "task" | "trade"; show: boolean; pos: LpPaymentPo[];
};
export type LpApprovalResult = { approved: number; po_numbers: string[]; total: number | null };
export type LpPendingTask = {
  task_id: string; task_name: string; job_id: string; job_number: string; finished_on: string | null;
  po_count: number; total: number | null;
};
export type LpApprovalLog = {
  id: string; at: string; mode: string; amount: number | null; po_number: string | null; task: string | null;
  approved_by: string | null;
};
