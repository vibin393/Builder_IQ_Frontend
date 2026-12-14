// pkg_budget — types. Owned by the pkg_budget agent.
// P1 lot mix (plotting) + P2 community budget (Wayne's workbook layout).

export type Money = number;
export type ByRelease = Record<string, Money>;

export interface Release { key: string; name: string }

export interface BudgetCommunityRow {
  id: string; code: string; name: string; city: string | null; lots: number; plotted: number; scopes: number;
  construction_total: Money; fees_gross: Money; project_total: Money; has_budget: boolean;
}

/* ------------------------------------------------------------------ lot mix */
export interface Elevation { id: string; code: string; name: string }
export interface PlanOpt { id: string; code: string; name: string; square_feet: number | null; elevations: Elevation[] }
export interface PhaseOpt { id: string; name: string; sequence: number }
export interface MixLot {
  id: string; lot_number: string; address: string | null; status: string;
  phase_id: string | null; phase_name: string | null; release_key: string; release: string;
  plan_id: string | null; plan_code: string | null; plan_sqft: number | null;
  elevation_id: string | null; elev_code: string | null; plan_elev: string;
  is_reversed: boolean; color_scheme: string | null; is_model: boolean;
  square_feet: number | null; effective_sqft: number | null; permit_number: string | null;
}
export interface LotMix { lots: MixLot[]; phases: PhaseOpt[]; plans: PlanOpt[] }
export interface LotRowPatch {
  id: string; phase_id?: string | null; plan_id?: string | null; elevation_id?: string | null; is_reversed?: boolean;
  color_scheme?: string | null; is_model?: boolean; square_feet?: number | null; permit_number?: string | null;
  status?: string; address?: string | null;
}
export interface PlotInput {
  lot_ids: string[]; plan_id?: string | null; elevation_id?: string | null; is_reversed?: boolean;
  color_scheme?: string; is_model?: boolean; phase_id?: string; status?: string; clear_plan?: boolean;
}
export interface MixSummary {
  releases: Release[];
  by_plan: { plan_id: string; plan_code: string; plan_sqft: number | null; by_release: Record<string, number>; units: number; total_sqft: number }[];
  elevations: string[];
  by_elevation: { plan_code: string; counts: Record<string, number>; total: number }[];
  by_plan_elevation: { key: string; count: number }[];
  by_release: { key: string; name: string; homes: number; plotted: number; sqft: number }[];
  total_homes: number; plotted: number; models: number; reversed: number; total_sqft: number;
}

/* ------------------------------------------------------------- construction */
export interface Ratios { avg_per_home: number; per_sqft: number; pct_of_total: number }
export interface ScopeRow extends Ratios {
  scope_id: string; code: string; name: string; category: string; quote_id: string | null; bidder: string | null;
  by_release: ByRelease; total: Money;
}
export interface Totals extends Ratios { by_release: ByRelease; total: Money }
export interface ReleaseDetail {
  key: string; name: string; homes: number; sqft: number; direct: Money; contingency: Money; total: Money;
  per_home: Money; per_sqft: Money;
  lots: { lot_id: string; lot_number: string; plan_elev: string; sqft: number; costs: Record<string, Money>; adds: Money; total: Money; per_sqft: number | null }[];
}
export interface PlanBudget {
  key: string; plan_id: string; elevation_id: string | null; plan_code: string; elev_code: string | null; sqft: number | null;
  by_scope: Record<string, Money>; total: Money; per_sqft: number | null; lots: number;
}
export interface Scope { id: string; code: string; name: string; category: string; cost_code_id: string | null; sort_order: number }
export interface Construction {
  community: { id: string; name: string }; project_name: string | null; scopes: Scope[];
  releases: Release[]; homes: Record<string, number>; sqft: Record<string, number>;
  categories: { category: string; scopes: ScopeRow[]; subtotal: Totals }[];
  lot_adds: Totals; direct: Totals; contingency_pct: number; contingency: Totals; total: Totals;
  cost_per_home: Record<string, Money>; cost_per_sqft: Record<string, Money>;
  release_detail: ReleaseDetail[]; plan_budgets: PlanBudget[];
}
export interface LotBudget {
  lot: MixLot; release: string; scopes: { scope_id: string; code: string; name: string; category: string; amount: Money }[];
  adds: { id: string; code: string | null; label: string; amount: Money }[];
  construction_total: Money; per_sqft: number | null; fees: { fee_id: string; name: string; amount: Money }[];
  fees_total: Money; all_in: Money;
}

/* ------------------------------------------------------------------- bids */
export interface BidColumn { key: string; plan_id: string; elevation_id: string | null; plan_code: string; elev_code: string | null; sqft: number | null }
export type QuoteKind = "bid" | "allowance" | "none" | "included";
export interface QuoteRow {
  id: string; bidder: string; kind: QuoteKind; vendor_id: string | null; vendor_name: string | null; is_preferred: boolean;
  source: string | null; notes: string | null; prices: Record<string, Money>; priced: Record<string, boolean>; selected: boolean;
}
export interface BidScope extends Scope {
  quotes: QuoteRow[]; selected_quote_id: string | null; selection_notes: string | null;
  carried_prices: Record<string, Money>; low: Record<string, Money | null>;
}
export interface Bids { columns: BidColumn[]; scopes: BidScope[] }
export interface PriceInput { plan_id: string; elevation_id?: string | null; amount: number }
export interface QuoteInput {
  scope_id: string; bidder: string; kind?: QuoteKind; vendor_id?: string | null; is_preferred?: boolean;
  source?: string | null; notes?: string | null; prices?: PriceInput[]; lump_sum?: number | null;
}

/* ------------------------------------------------------------------- fees */
export type FeeRuleKind = "per_unit" | "per_sqft" | "base_plus_sqft" | "per_unique_plan_per_phase" | "sqft_bracket";
export interface FeeRule {
  rule: FeeRuleKind; amount?: string | number; rate?: string | number; base?: string | number;
  brackets?: { max_sqft: string | number; amount: string | number }[]; else_amount?: string | number;
}
export type CreditMode = "none" | "full" | "switch" | "refund_cap" | "percent";
export interface FeeItem {
  id: string; name: string; category: string; params: { model?: FeeRule; production?: FeeRule; all?: FeeRule };
  credit_mode: CreditMode; credit_pct: number | null; cap_per_phase: number | null; treatment: string | null;
  source_note: string | null; sort_order: number;
}
export interface Fees {
  items: { id: string; name: string; category: string }[];
  lots: { lot_id: string; lot_number: string; release: string; release_key: string; plan_code: string | null; elev_code: string; sqft: number; address: string | null; fees: Record<string, Money>; total: Money }[];
  releases: { key: string; name: string; lots: number; unique_plans: number; sqft: number; fees: Record<string, Money>; total: Money }[];
  summary: { fee_id: string; name: string; category: string; credit_mode: CreditMode; gross: Money; credit: Money; net: Money; treatment: string | null }[];
  totals: { gross: Money; credit: Money; net: Money; avg_per_lot: Money; lots: number };
  fee_items: FeeItem[]; cfd_switch: number; fee_inputs: { row: number; label: string; value: string; source: string | null }[];
}
export interface FeeInput {
  name: string; category?: string; model?: FeeRule | null; production: FeeRule; credit_mode?: CreditMode;
  credit_pct?: number | null; cap_per_phase?: number | null; treatment?: string | null; source_note?: string | null;
}

/* --------------------------------------------------------- project budget */
export type LineSource = "manual" | "scope" | "contingency" | "lot_adds" | "fee_gross" | "fee_credit" | "percent";
export interface BudgetLineRow {
  id: string; code: string | null; description: string; cost_code_name: string | null; source: LineSource;
  source_ref: Record<string, unknown> | null; amount: Money | null; value: Money | null; linked: boolean;
}
export interface ProjectBudget {
  community: { id: string; name: string }; project_name: string; budget_date: string | null;
  construction_total: Money; fees: Fees["totals"];
  sections: { section_no: number; section: string; lines: BudgetLineRow[]; total: Money }[];
  total: Money; checks: { name: string; value: number; ok: boolean; detail?: string[] }[];
  by_cost_code: { code: string; name: string; section: string; lines: number; total: Money; linked: boolean }[];
  scopes: { code: string; name: string }[]; fee_items: { id: string; name: string }[];
}
export interface LineInput {
  section_no: number; section: string; code?: string | null; description: string; amount?: number | null;
  source?: LineSource; source_ref?: Record<string, unknown> | null; sort_order?: number;
}
export interface BudgetSettings {
  project_name: string | null; budget_date: string | null; contingency_pct: number; cfd_switch: number;
  fee_inputs: Fees["fee_inputs"]; notes: string | null;
}
export interface ImportResult {
  lots_created: number; lots_updated: number; phases_created: number; scopes: number; quotes: number; prices: number;
  fee_items: number; budget_lines: number; cost_codes_created: number; lot_adds: number; warnings: string[];
  check: Record<string, { computed: number; workbook: number | null; match: boolean }>;
}
