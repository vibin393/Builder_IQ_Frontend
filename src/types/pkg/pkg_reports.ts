// P8 reports, admin and portal extras — types.

export type ColType = "text" | "money" | "number" | "int" | "pct" | "date" | "bool";
export interface ReportColumn { key: string; label: string; type: ColType }
export type ReportRow = Record<string, unknown> & { _kind?: "row" | "group" | "subtotal" | "total" };
export interface ReportResult {
  key?: string;
  title: string;
  subtitle?: string | null;
  columns: ReportColumn[];
  rows: ReportRow[];
  totals?: Record<string, unknown> | null;
  matched?: number;
  truncated?: boolean;
}

export interface ReportParam {
  key: string;
  label: string;
  type: "community" | "plan" | "text" | "bool" | "select" | "number";
  options?: string[];
}
export interface CatalogueReport { key: string; group: string; title: string; params: ReportParam[] }
export interface AdhocEntity { key: string; label: string; columns: ReportColumn[]; default_columns: string[] }
export interface Catalogue { reports: CatalogueReport[]; entities: AdhocEntity[]; operators: string[] }

export interface Lookups {
  communities: { id: string; code: string; name: string; has_budget: boolean; lots: number }[];
  plans: { id: string; code: string; name: string }[];
  users: { id: string; full_name: string; email: string; role: string }[];
  vendors: { id: string; code: string; name: string; email: string | null }[];
}

export interface AdhocFilter { field: string; op: string; value?: string }
export interface AdhocConfig {
  columns: string[];
  filters: AdhocFilter[];
  group_by: string[];
  sort: { key: string; dir: "asc" | "desc" }[];
  limit?: number;
}
export interface SavedReport { id: string; name: string; entity: string; config: AdhocConfig; is_shared: boolean; mine: boolean; updated_at: string | null }

/* import wizard */
export type ImportEntity = "lots" | "plans" | "cost_codes" | "vendors" | "owners";
export interface ImportField { key: string; label: string; required: boolean }
export interface ImportRowResult { row: number; action: "create" | "update" | "error" | "skip"; key: string; errors: string[] }
export interface ImportValidation {
  counts: { create: number; update: number; error: number; skip: number } | null;
  rows: ImportRowResult[];
  errors: ImportRowResult[];
  total?: number;
  message?: string;
}
export interface ImportJob {
  id: string;
  entity: ImportEntity;
  filename: string;
  status: string;
  headers: string[];
  row_count: number;
  mapping: Record<string, string | null>;
  options: Record<string, unknown> | null;
  fields: ImportField[];
  preview: Record<string, unknown>[];
  validation: ImportValidation;
}

/* approval limits */
export type ApprovalKind = "po" | "change_order" | "addenda" | "delta";
export interface LimitValue { min_amount: number | null; max_amount: number | null; notes?: string | null }
export interface LimitUser {
  user_id: string; full_name: string; email: string; role: string; unlimited: boolean;
  limits: Partial<Record<ApprovalKind, LimitValue>>;
}
export interface ApprovalCheck { allowed: boolean; reason: string; min_amount: number | null; max_amount: number | null; amount: number; kind: string }

export interface PriorityKind { kind: string; module: string; is_priority: boolean }

export interface CopyResult { community_id: string; code: string; name: string; copied: Record<string, number> }

export interface AgingRow {
  rep_id: string | null; rep: string; open_urgent: number; open: number;
  b1_7: number; b8_14: number; b15_30: number; b31_45: number; b46_365: number; b365p: number; closed: number;
}
export interface AgingResult extends ReportResult { buckets: { key: string; label: string }[] }
export interface AgingRequest {
  id: string; request_number: string; title: string; status: string; priority: string; submitted_date: string | null;
  rep: string | null; job_number: string | null; community: string | null; age_days: number;
}

export interface OwnerRow {
  id: string; first_name: string | null; last_name: string; email: string | null; phone: string | null;
  community_id: string | null; community: string | null; lot_id: string | null; lot_number: string | null;
  job_number: string | null; address: string | null; city: string | null; state: string | null; zip: string | null;
  settlement_date: string | null; requests: number;
}
export type OwnerInput = Partial<Omit<OwnerRow, "id" | "community" | "lot_number" | "job_number" | "requests">> & { last_name: string };

/* view as trade */
export interface VatVendor { id: string; code: string; name: string; email: string | null; vendor_type: string; pos: number; has_login: boolean }
export interface VatSnapshot {
  read_only: true;
  viewed_by: string;
  vendor: { id: string; code: string; name: string; email: string | null };
  me: { vendor_name: string; open_purchase_orders: number; upcoming_tasks: number; open_service_orders: number };
  purchase_orders: { id: string; po_number: string; title: string | null; status: string; issued_date: string | null; required_by: string | null; job_number: string | null; amount: number }[];
  schedule: Record<string, unknown>[];
  service_orders: { id: string; status: string; scheduled_date: string | null; request_number: string | null; title: string | null }[];
  bids: { id: string; package_number: string; package: string; status: string; amount: number | null; due_date: string | null }[];
}
export interface VatAudit { created_at: string; action: string; path: string; ip: string | null; viewed_by: string; email: string; vendor: string }

export interface VendorInviteRow {
  id: string; code: string; name: string; email: string | null; contact_name: string | null;
  portal_status: "active" | "invited" | "no_email" | "none"; invited_at: string | null; last_login_at: string | null;
}
export interface BulkInviteResult {
  invited: number; skipped: number;
  results: { vendor_id: string; vendor?: string; ok: boolean; email?: string; email_status?: string | null; detail?: unknown }[];
}
