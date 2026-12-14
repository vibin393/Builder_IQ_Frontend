// pkg_contracts types (P5 trade contracts, PO generation, accounting export). Owned by the pkg_contracts agent.

export type ContractKind = "turnkey" | "uom";
export type ContractStatus = "draft" | "sent" | "accepted" | "terminated";
export type POKind = "system" | "manual" | "back_charge" | "warranty";
export type ExportFormat = "qb_iif" | "qb_csv" | "sage300_jce" | "po_csv";
export type FileGrouping = "single" | "community" | "vendor";

export interface Ref { id: string; code: string; name: string }
export interface Lookups {
  communities: Ref[];
  vendors: Ref[];
  cost_codes: Ref[];
  scopes: (Ref & { cost_code_id: string | null })[];
  uoms: Ref[];
  plans: (Ref & { square_feet: number | null; elevations: Ref[] })[];
  phases: { id: string; community_id: string; name: string }[];
}

export interface Uom { id: string; code: string; name: string; is_active: boolean }
export interface Draw { label: string; pct: number }
export interface ActivityPackage {
  id: string; number: string; name: string; description: string | null; kind: string; is_active: boolean;
  draws: Draw[]; draws_total: number; retention_pct: number | null; cost_code_id: string | null;
}
export interface CommunitySettings { community_id: string; po_prefix: string | null; default_prefix: string; use_package_retention: boolean }

export interface ContractPrice {
  id?: string; plan_id: string | null; elevation_id: string | null; cost_code_id: string | null; uom_id: string | null;
  uom_code?: string | null; description: string | null; amount: number | null; unit_price: number | null; quantity: number | null;
}
export interface Contract {
  id: string; contract_number: string; community_id: string; community_name: string | null;
  phase_id: string | null; phase_name: string | null; vendor_id: string; vendor_name: string | null;
  scope_id: string | null; scope_name: string | null; cost_code_id: string | null; cost_code: string | null;
  trade_name: string | null; kind: ContractKind; status: ContractStatus; effective_on: string | null; expires_on: string | null;
  order_rank: number; order_label: string; source_bid_id: string | null; source_quote_id: string | null;
  terms_document_id: string | null; terms: string | null; notes: string | null; sent_at: string | null;
  accepted_at: string | null; terminated_at: string | null; terminated_reason: string | null; is_active: boolean;
  price_count?: number; prices?: ContractPrice[]; log?: { action: string; detail: Record<string, unknown> | null; at: string }[];
}
export interface ContractInput {
  community_id: string; phase_id?: string | null; vendor_id: string; scope_id?: string | null; cost_code_id?: string | null;
  trade_name?: string | null; kind: ContractKind; effective_on?: string | null; expires_on?: string | null; order_rank?: number;
  terms?: string | null; notes?: string | null; prices?: Partial<ContractPrice>[];
}
export interface Compare {
  contracts: Contract[];
  rows: { plan: string; elevation: string; activity: string; values: (number | null)[]; low: number | null; spread: number | null }[];
  totals: number[];
}
export interface TradeListRow { trade: string; turnkey_final: number; turnkey_open: number; uom_final: number; uom_open: number; terminated: number }
export interface SeedResult {
  created: { scope: string; bidder: string; vendor_id: string; prices: number; id?: string; contract_number?: string }[];
  skipped: { scope: string; reason: string; bidder?: string; scope_id?: string }[];
  dry_run: boolean;
}

export interface LotCtx {
  id: string | null; lot_number: string | null; address: string | null; community_id: string | null; community_name: string | null;
  community_code: string | null; phase_id: string | null; phase_name: string | null; plan_id: string | null; plan_code: string | null;
  plan_name: string | null; plan_sqft: number | null; elevation_id: string | null; elev_code: string | null; square_feet: number | null;
  job_id: string | null; job_number: string | null; job_name: string | null;
}
export interface ActivityRow {
  key: string; source: "budget" | "plan" | "option" | "lot_add"; description: string | null; cost_code_id: string | null;
  cost_code: string | null; cost_code_name: string | null; scope_id: string | null; scope_code: string | null;
  option_code: string | null; package: string | null; quantity: number | null; budget: number; carried: string | null;
  contract_id: string | null; contract_number: string | null; vendor_id: string | null; vendor_name: string | null;
  trade: string | null; contract_amount: number | null; uom: string | null; po_numbers: string[]; po_amount: number;
  variance_budget_contract: number | null; variance_budget_po: number | null;
}
export interface ActivityList {
  lot: LotCtx; lines: ActivityRow[];
  totals: { budget: number; contract: number; po: number; lines: number; covered: number; budget_covered: number };
}
export interface GenPO {
  contract_id: string; contract_number: string; vendor_id: string; vendor_name: string | null; trade_name: string | null;
  total: number; budget: number; retainage_percent: number | null; package: string | null; generation_key: string;
  action: "create" | "update" | "unchanged" | "locked"; po_id?: string; po_number?: string; old_total: number | null;
  lines: { activity_key: string; cost_code_id: string; description: string; quantity: number; unit: string; unit_cost: number; amount: number; budget: number }[];
}
export interface Generation {
  lot: LotCtx; on: string; committed: boolean; pos: GenPO[];
  uncovered: { key: string; description: string | null; cost_code_id: string | null; budget: number }[];
  counts: Record<"create" | "update" | "unchanged" | "locked", number>; total: number;
}
export interface VarianceLog {
  lot: LotCtx; activities: ActivityRow[];
  entries: { date: string; po_id: string; po_number: string; status: string; vendor_name: string | null; activity: string | null; variance_code: string | null; amount: number }[];
  totals: ActivityList["totals"] & { variance_pos: number };
}
export interface WizardResult {
  contract_id: string; committed: boolean;
  po_changes: { po_id: string | null; po_number: string | null; action: string; old_total: number | null; new_total: number; job_number?: string; lot_number?: string | null }[];
  budget_quote: { id: string; bidder: string } | null;
  budget_changes: { plan_id: string; elevation_id: string | null; old: number | null; new: number }[];
}

export interface PORow {
  id: string; po_number: string; title: string | null; vendor_id: string; vendor_name: string; vendor_code: string;
  job_id: string; job_number: string; community_id: string | null; community_name: string; lot_id: string | null;
  lot_number: string | null; issued_date: string | null; kind: POKind | null; status: string; contract_number: string | null;
  total: number; exported: boolean; line_count: number; viewed_at?: string | null; contract_id?: string | null;
}
export interface AcctSettings {
  po_export_format: ExportFormat; file_grouping: FileGrouping; use_pay_date: boolean; ap_account: string; po_account: string;
  default_expense_account: string; sage_category: string;
  formats: { id: ExportFormat; label: string }[]; groupings: FileGrouping[];
}
export interface ExportPreview {
  format: ExportFormat; file_grouping: FileGrouping; po_count: number; total: number;
  files: { name: string; lines: number; head: string }[];
}
export interface ExportBatch {
  id: string; batch_number: string; format: ExportFormat; file_grouping: FileGrouping; pay_date: string | null;
  status: "exported" | "void"; po_count: number; total: number; notes: string | null; created_at: string;
  voided_at: string | null; void_reason: string | null; download_count: number;
}
export interface ExportInput {
  po_ids: string[]; format?: ExportFormat; file_grouping?: FileGrouping; pay_date?: string | null; notes?: string; allow_reexport?: boolean;
}
