// pkg_planbudget types. Owned by the pkg_planbudget agent (Buildtopia screens 11, 12, 73, 76, 79).

export type Mode = "merge" | "update" | "overwrite";
export type BudgetTab = "base" | "option" | "uom";

export interface PbLookups {
  trades: { id: string; code: string; name: string; category: string; cost_code_id: string | null }[];
  cost_codes: { id: string; code: string; name: string; division: string | null }[];
  uoms: { id: string; code: string; name: string; is_active: boolean }[];
  packages: { id: string; number: string; name: string; draws: { label: string; pct: number }[] }[];
  plans: { id: string; code: string; name: string; square_feet: number | null; is_active: boolean;
    elevations: { id: string; code: string; name: string }[] }[];
  options: { id: string; code: string; name: string; category: string }[];
  communities: { id: string; code: string | null; name: string }[];
  template_tasks: { id: string; name: string; template: string }[];
}

export interface ActivityTaskLink { id?: string; task_name: string; template_task_id: string | null }

export interface Activity {
  id: string; code: string; name: string; scope_of_work: string | null;
  uom_id: string | null; uom_code: string | null;
  cost_code_id: string | null; cost_code: string | null; cost_code_name: string | null; ledger_cost_code_id: string | null;
  trade_scope_id: string | null; trade_code: string | null; trade_name: string | null;
  package_id: string | null; package_number: string | null; package_name: string | null;
  pricing: "turnkey" | "uom"; taxable: boolean; is_active: boolean; sort_order: number;
  tasks: ActivityTaskLink[]; draw_pct: number | null; plan_count?: number;
}

export interface ActivityInput {
  code: string; name: string; scope_of_work?: string | null; uom_id?: string | null; cost_code_id?: string | null;
  trade_scope_id?: string | null; package_id?: string | null; pricing?: "turnkey" | "uom"; taxable?: boolean;
  is_active?: boolean; tasks?: { task_name: string; template_task_id?: string | null }[];
}

export interface Hierarchy {
  activity_count: number;
  trades: { id: string | null; code: string | null; name: string; category: string | null; cost_code_id: string | null;
    activity_count: number;
    cost_codes: { id: string | null; code: string | null; name: string;
      activities: { id: string; code: string; name: string; uom_code: string | null; taxable: boolean; is_active: boolean;
        package_number: string | null }[] }[] }[];
}

export interface PlanOverview {
  id: string; code: string; name: string; square_feet: number | null; is_active: boolean;
  activities: number; budget_lines: number; current: number; revised: number; per_sf: number | null;
}

export interface PlanActivityRow {
  id: string; activity_id: string; elevation_id: string | null; qty: number; uom_id: string | null; uom_code: string | null;
  notes: string | null; code: string; name: string; scope_of_work: string | null; trade_scope_id: string | null;
  trade_code: string | null; trade_name: string | null; package_id: string | null; package_number: string | null;
  package_name: string | null; is_active: boolean; pricing: string;
}
export interface PlanActivities {
  plan: { id: string; code: string; name: string; square_feet: number | null; bedrooms: number | null; bathrooms: number | null };
  elevation_id: string | null; items: PlanActivityRow[]; packages: [string, string][];
}

export interface BudgetLine {
  id: string; activity_id: string; activity_code: string; activity_name: string; scope_of_work: string | null;
  trade_scope_id: string | null; trade_code: string | null; trade_name: string | null;
  package_id: string | null; package_number: string | null; package_name: string | null;
  pricing: string; taxable: boolean; option_id: string | null; option_code: string | null; option_name: string | null;
  option_category: string | null; qty: number; uom_id: string | null; uom_code: string | null;
  current_amount: number; revised_amount: number; elevation_id: string | null; status: "active" | "inactive";
  source?: string; contract_id?: string | null; notes?: string | null; tab: BudgetTab; inherited?: boolean;
}
export interface Bucket { current: number; revised: number; variance: number; count: number }
export interface Rollup {
  totals: Bucket; by_tab: Record<BudgetTab, Bucket>;
  by_trade: (Bucket & { trade_scope_id: string | null; trade_code: string | null; trade_name: string })[];
}
export interface PlanBudget {
  plan: { id: string; code: string; name: string; square_feet: number | null };
  elevation_id: string | null; elevations: { id: string; code: string; name: string; lines: number }[];
  lines: BudgetLine[]; rollup: Rollup; per_sf: { current: number | null; revised: number | null };
  applied?: Record<string, unknown>;
}
export interface BudgetLineInput {
  id?: string; activity_id: string; option_id?: string | null; qty?: number; uom_id?: string | null;
  current_amount: number; revised_amount: number; status?: "active" | "inactive"; notes?: string | null;
}

export interface UwcChange {
  line_id: string; activity_id: string; activity_code: string; activity_name: string; contract_id: string;
  contract_number: string; basis: "activity" | "trade"; match: number; old_revised: number; new_revised: number; delta: number;
}
export interface UwcResult {
  changes: UwcChange[]; unpriced: { line_id: string; activity_code: string; revised_amount: number }[];
  changed: number; total_before: number; total_after: number; delta: number; committed: boolean;
}

export interface Template {
  id: string; name: string; description: string | null; is_active: boolean; source_plan_id: string | null;
  source_plan: string | null; lines: number; current: number; revised: number;
}
export interface TemplateView { template: Template; lines: BudgetLine[]; rollup: Rollup }

export interface CompareRow {
  trade_scope_id: string | null; trade_code: string | null; trade_name: string; category: string | null;
  budget_current: number; budget_revised: number; lines: number; taxable: boolean;
  bid: number | null; bidder: string | null; bid_kind: string | null;
  contract: number | null; contract_id: string | null; contract_number: string | null; contract_kind: string | null;
  contract_basis: "trade" | "activity" | null;
  bid_variance: number | null; bid_variance_pct: number | null; contract_variance: number | null; contract_variance_pct: number | null;
}
export interface Compare {
  rows: CompareRow[];
  totals: { budget_current: number; budget_revised: number; bid: number; contract: number; bid_variance: number;
    contract_variance: number; bid_variance_pct: number | null; contract_variance_pct: number | null };
  community: { id: string; name: string }; plan: { id: string; code: string; name: string; square_feet: number | null };
  elevation_id: string | null; elevation: string | null; tax_pct: number; on: string;
}
export interface ComparePlan { id: string; code: string; name: string; elevations: { id: string; code: string; name: string }[] }

export interface SeedResult {
  activities_created?: number; trade_level_activities?: number; plan_activities_created?: number; community?: string;
  templates_created?: number; template_lines_created?: number; proforma?: { plans: number; lines_created: number }; note?: string;
}
