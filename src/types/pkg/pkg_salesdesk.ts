// pkg_salesdesk — types for the sales desk (P6). Owned by the pkg_salesdesk agent.

export type LotScope = "all" | "pending" | "production" | "completed";

export interface SdCommunity { id: string; code: string; name: string; city: string | null }

export interface PricePlanRow {
  plan_id: string; code: string; name: string; square_feet: number | null; description: string | null;
  is_active: boolean; current_default: number | null; community_price_set: boolean;
  lowest: number | null; highest: number | null; lots: number; priced_lots: number;
}
export interface PricePlans {
  community: { id: string; name: string; code: string }; scope: LotScope;
  scope_counts: Record<"pending" | "production" | "completed", number>; plans: PricePlanRow[];
}
export interface PlanLot {
  lot_id: string; lot_number: string; address: string | null; lot_status: string; plan_id: string | null;
  elevation: string | null; premium: number | null; scope: string; job_id: string | null; job_number: string | null;
  job_status: string | null; contract_status: string | null; locked: boolean; price: number | null; priced_on: string | null;
  plan?: string | null;
}
export interface PriceLotsResult { price: number; updated: number; skipped: { lot_number: string; reason: string }[] }
export interface CostPlusInput {
  margin_pct: number; basis: "margin" | "markup"; include_contingency: boolean;
  extra_per_home: number; tax_pct: number; round_step: number;
}
export interface CostPlusRow {
  key: string; plan_id: string; elevation_id: string | null; plan_code: string; elev_code: string | null;
  sqft: number | null; lots: number; current_default: number | null; hard_cost: number; contingency: number;
  extra_per_home: number; total_cost: number; price: number; profit: number; margin_pct: number; markup_pct: number;
  tax: number; price_with_tax: number; price_per_sqft: number | null;
}
export interface CostPlus {
  has_budget: boolean; contingency_pct: number; basis: string; margin_pct: number; rows: CostPlusRow[];
  plans: { plan_id: string; plan_code: string; min_price: number; max_price: number; current_default: number | null }[];
}

export interface OptionPlanRow {
  plan_id: string | null; code: string; name: string; square_feet: number | null; description: string | null;
  is_active: boolean; overrides: number;
}
export interface OptionPriceRow {
  option_id: string; code: string; name: string; category: string; catalog_price: number;
  community_price: number | null; plan_price: number | null; price: number; source: "catalog" | "community" | "community_plan";
  is_active: boolean;
}
export interface SdOption { id: string; code: string; name: string; category: string; price: number; is_active: boolean }
export interface OptionRelation {
  id: string; option_id: string; related_option_id: string; kind: "requires" | "excludes"; note: string | null;
  option: string | null; related_option: string | null;
}
export interface ValidateResult {
  ok: boolean; errors: { kind: string; message: string }[]; warnings: { message: string }[];
  lines: { option_id: string; code: string; name: string; price: number; source: string }[]; total: number;
}

export interface SpecRow {
  id: string; job_id: string; job_number: string | null; lot_id: string | null; lot_number: string | null;
  address: string | null; community_id: string | null; plan_id: string | null; plan: string | null; elevation: string | null;
  status: string; accepted_on: string | null; construction_status: string | null; base_price: number; base_price_set: boolean;
  premium: number; options: number; nsos: number; total: number; completion_date: string | null; notes: string | null;
  terminated_on: string | null; termination_reason: string | null; converted_on: string | null; contract_id: string | null;
}
export interface SpecList {
  rows: SpecRow[]; totals: Record<"base_price" | "premium" | "options" | "nsos" | "total", number>;
  counts: Record<"current" | "sold" | "terminated", number>;
}
export interface SpecConversion {
  id: string; job_id: string; job_number: string; lot_number: string | null; buyer: string | null;
  contract_id: string | null; converted_on: string; total_price: number | null;
}
export interface ConvertInput {
  lead_id?: string | null; buyer?: { first_name: string; last_name: string; email?: string | null; phone?: string | null };
  base_price?: number | null; signed_date?: string | null; projected_settlement_on?: string | null;
}

export interface BuyerRow {
  contract_id: string; job_id: string; job_number: string; buyer_id: string; buyer: string; email: string | null;
  phone: string | null; community_id: string | null; lot_number: string | null; address: string | null;
  plan_id: string | null; plan: string | null; sales_status: string; construction_status: string; total_price: number;
  signed_date: string | null; completion_date: string | null; projected_settlement_on: string | null;
  settled_on: string | null; terminated_on: string | null; termination_reason: string | null;
  tab: "current" | "settled" | "terminated";
}
export interface BuyerList { rows: BuyerRow[]; counts: Record<"current" | "settled" | "terminated", number>; total_amount: number }

export type NsoStatus = "pending" | "estimating" | "pricing" | "buyer_acceptance" | "production" | "termination_requested" | "terminated";
export interface NsoCostLine {
  id?: string; cost_code_id: string | null; vendor_id: string | null; description: string | null;
  quantity: number; unit_cost: number; amount?: number;
}
export interface Nso {
  id: string; number: number; status: NsoStatus; category: string; origin: string; job_id: string | null;
  job_number: string | null; lot_id: string | null; lot_number: string | null; address: string | null;
  community_id: string | null; lead_id: string | null; buyer_id: string | null; prospect_buyer: string | null;
  requested_description: string; quoted_description: string | null; price: number | null; markup_pct: number | null;
  cost: number; suggested_price: number | null; estimate_id: string | null; option_id: string | null;
  needed_by: string | null; termination_reason: string | null; created_at: string; allowed: NsoStatus[];
  cost_lines?: NsoCostLine[]; events?: { from: string | null; to: string; note: string | null; at: string }[];
  estimate?: { id: string; title: string; status: string } | null;
}
export interface NsoList { rows: Nso[]; counts: Record<NsoStatus, number> }
export interface NsoInput {
  job_id?: string | null; lot_id?: string | null; lead_id?: string | null; category: string;
  requested_description: string; needed_by?: string | null;
}
export interface NsoLotRow {
  lot_id: string; lot_number: string; address: string | null; job_number: string | null; job_status: string | null;
  lot_status: string; spec_status: string | null; nso_counts: Record<string, number>; nso_total: number;
}

export interface LoanOfficer {
  id: string; company_id: string; name: string; phone: string | null; mobile: string | null; email: string | null;
  nmls: string | null; is_active: boolean;
}
export interface LoanProgram {
  id: string; company_id: string | null; name: string; loan_type: string | null; term_months: number | null;
  rate_pct: number | null; min_down_pct: number | null; notes: string | null; is_active: boolean;
}
export interface MortgageCompany {
  id: string; name: string; phone: string | null; fax: string | null; email: string | null; website: string | null;
  address: string | null; notes: string | null; is_active: boolean; leads: number;
  officers: LoanOfficer[]; programs: LoanProgram[];
}

export interface ProspectType {
  id: string; code: string; label: string; description: string | null; color: string | null;
  sort_order: number; is_active: boolean; leads?: number;
}
export interface SdLead {
  lead_id: string; name: string; email: string | null; status: string; community_id: string | null;
  date_entered: string; source: string | null; prospect_type_id: string | null; type_code: string | null;
  mortgage_company_id: string | null; mortgage_company: string | null; loan_officer_id: string | null;
  lender_name: string | null;
}
export interface SalesInfo {
  lead_id: string; prospect_type_id: string | null; type_code: string | null; type_label: string | null;
  mortgage_company_id: string | null; mortgage_company: string | null; loan_officer_id: string | null;
  loan_officer: string | null; loan_program_id: string | null; loan_program: string | null;
  prequalified_on: string | null; prequal_amount: number | null; lender_name: string | null;
}

export interface FollowUpStats {
  rows: { task_type: string; open: number; past_due: number; dismissed: number; completed: number }[];
  totals: { open: number; past_due: number; dismissed: number; completed: number };
  new_prospects_visited: number; be_back_visits: number;
  reps: { id: string; name: string }[]; origins: string[];
}
export interface TodoRow {
  id: string; lead_id: string; lead: string; task_type: string; summary: string; due: string | null;
  past_due: boolean; dismissed: boolean; origin: string;
}
