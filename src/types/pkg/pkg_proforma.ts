// pkg_proforma — types. Owned by the pkg_proforma agent.
// A scenario's inputs are TractFormaIQ's project document (.tiq JSON); its keys are kept
// exactly (camelCase) so a client file round-trips unchanged.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Num = number | string | null;

export interface PfProduct { id: string; name: string; prodUnits: Num; modelUnits: Num; sqft: Num; basePrice: Num; dcPerSf: Num;
  feesPerUnit: Num; feesFixed?: Num; feesPerSf?: Num; optionRevPerUnit?: Num; optionExpPerUnit?: Num; planId?: string; [k: string]: any }
export interface PfCost { id: string; name: string; enabled?: boolean; group: "lot" | "construction" | "direct"; driver: "schedule" | "perStart" | "perClose";
  budgetMode: string; budget: Num; startMonth: Num; spread: Num[]; curve: Num[]; curveModel?: Num[]; override: (Num | undefined)[];
  notDrawable?: boolean; directExpense?: boolean; inflate?: boolean; subjectToContingency?: boolean; isLand?: boolean; pnlMisc?: boolean; [k: string]: any }
export interface PfSelling { id: string; name: string; mode: "%" | "$"; rate: Num; amount: Num; paidAtSalePctOfFee?: Num; kind: "deduction" | "reserve"; pnl: "direct" | "cos"; [k: string]: any }
export interface PfMiscRev { id: string; name: string; kind: "sales" | "other"; mode: "$" | "$/unit" | "%sales"; amount: Num; timing: "perClose" | "lastClosing" | "month"; month: Num }
export interface PfLoanFee { id: string; name: string; mode: "%" | "$"; basis?: "loan" | "cost"; amount: Num; financed: boolean; timing: "close" | "month"; month: Num }
export interface PfLoan { id: string; name: string; enabled?: boolean; group?: string; sizeMode: "%cost" | "$"; sizePct: Num; sizeAmt: Num; sizeAdd?: Num;
  phaseFunding?: boolean; assigned: string[]; feePct: Num; feeFinanced?: boolean; ratePct: Num; interestMode: "capitalize" | "payCash";
  drawMode: "disb" | "grid"; drawRate: Num; drawGrid: (Num | undefined)[]; repayMode: string; repayAmt: Num; repayPct: Num; repayCashPct: Num;
  repayGrid: (Num | undefined)[]; startMonth: Num; repayStartMonth?: Num; fees: PfLoanFee[]; balanceTest?: boolean; balanceBasis?: string; balanceRevolving?: boolean; [k: string]: any }
export interface PfTier { investorPct: Num; hurdleType: "irr" | "profit"; hurdle: Num }
export interface PfProject {
  _v?: number;
  meta: { name: string; heading1?: string; heading2?: string; isDraft?: boolean; [k: string]: any };
  general: { startYear: number; startMonth: number; months: number; period: "M" | "Q" | "Y"; discountRate: Num; discountRate2: Num;
    inflation: Num[]; assumedProfitPct: Num; contingencyPct?: Num };
  products: PfProduct[];
  premiums: { mode: "total" | "perUnit"; value: Num };
  modelRecovery: { total: Num; cashAt: string; cashMonth: Num; recogAt: string; recogMonth: Num; fixed?: Num[] };
  absorption: { salesMode: "grid" | "pace"; salesPace: Num; salesStart: Num; salesGrid: Num[]; seasonal?: Num[]; modelsLast?: boolean;
    modelSalesMonth: Num; modelStartMonth: Num; modelCompleteMonth: Num; modelClosingMonth: Num; startsMode: "grid" | "phase";
    phaseSize: Num; phaseInterval: Num; firstStart: Num; startsGrid: Num[]; buildMonths: Num; closingLag: Num; closingsMode: "grid" | "auto";
    closingsGrid: Num[]; maxCloses?: Num };
  costs: PfCost[]; selling: PfSelling[]; miscRev?: PfMiscRev[]; loans: PfLoan[];
  equity: { investorPct: Num; devPct?: Num; investorReturnPct: Num; devReturnPct: Num; retainMode: string; retainGrid: Num[];
    investorFundingGrid?: Num[]; investorFirstPctCash?: Num; minCash: Num; compound?: boolean; repayEquityFirst?: boolean;
    pariPassu?: boolean; holdForNegatives?: boolean; tiers: PfTier[]; [k: string]: any };
  setup?: PfSetup;
  [k: string]: any;
}
export interface PfSetupPlan { name: string; units: Num; models: Num; sqft: Num; price: Num; dcPerSf: Num; fees: Num; planId?: string }
export interface PfSetup { name: string; heading2?: string; startMonth: number; startYear: number; plans: PfSetupPlan[]; [k: string]: any }

export interface PfSummary { units: number; grossSales: number; totalCost: number; netProfit: number; profitPctSales: number; profitPctCost: number;
  irrAllCash: number | null; irrLeveraged: number | null; npvBefore: number; npvAfter: number; maxCostOutstanding: number; maxEquity: number;
  maxLoanExposure: number; loanAmtSum: number; residualCash: number; residualLev: number; equityMultiple: number | null;
  projectDuration: number; avgAbsorption: number | null; roa: number | null; errors: number; warnings: number; months: number; loans: number }

export interface PfScenario { id: string; proforma_id: string; name: string; notes: string | null; is_base: boolean; locked: boolean;
  sort_order: number; version: number; summary: PfSummary | null; computed_at: string | null; copied_from_id: string | null; has_setup: boolean;
  months: number; start: { year: number; month: number }; created_at: string; updated_at: string; project?: PfProject; setup?: PfSetup | null }

export interface Proforma { id: string; name: string; description: string | null; status: string; community_id: string | null;
  land_project_id: string | null; community_name: string | null; land_project_name: string | null; created_at: string; updated_at: string;
  scenarios?: PfScenario[]; base_scenario_id?: string | null; base_summary?: PfSummary | null; scenario_count?: number }

export interface PfReportRow { label: string; values: number[]; total: number | null; fmt: "money" | "int" | "pct" | "ratio"; bold: boolean; indent: number; section: boolean }
export interface PfBudgetRow { label: string; values?: number[]; total: number | null; perUnit?: number | null; perSf?: number | null; pctSales?: number | null; pctCost?: number | null; bold?: boolean; section?: boolean }
export interface PfReports { period: "M" | "Q" | "Y"; columns: { l1: string; l2: string; months: number[] }[]; exec: any;
  budget: { plans: { name: string; prodUnits: number; modelUnits: number; sqft: number; units: number }[]; rows: PfBudgetRow[] };
  cashflow: PfReportRow[]; loanflow: PfReportRow[]; pnl: PfReportRow[]; balance: PfReportRow[] }
export interface PfHealth { sev: "err" | "warn"; t: string; d: string }
export interface PfResult { M: number; months: string[]; kpis: Record<string, any>; health: PfHealth[]; [k: string]: any }
export interface PfComputeOut { result: PfResult; summary: PfSummary; reports?: PfReports; scenario?: PfScenario }
export interface PfVersion { version: number; note: string | null; summary: PfSummary | null; created_at: string; current: boolean }
export interface PfLever { id: string; name: string }
export interface PfMetricInfo { name: string; pct: boolean }
export interface PfCatalog { costDrivers: Record<string, string>; budgetModes: Record<string, string>; repayModes: Record<string, string>;
  drawModes: Record<string, string>; balanceBasis: Record<string, string>; retainModes: Record<string, string>;
  loanCatalog: any[]; loanFeeCatalog: any[]; metrics: Record<string, PfMetricInfo>; costCatalog: any[]; statuses: string[] }
export interface PfSetupIssues { block: string[]; warn: string[]; ready: boolean }
export interface PfSensitivity { base: number | null; metric: string; metricName: string; pct: boolean; lever1: string; values1: number[];
  lever2: string | null; values2: number[] | null; rows: { row: number | null; cells: { value: number | null; delta: number | null }[] }[] }
export interface PfCompareItem { scenario: PfScenario; proforma: { id: string; name: string }; kpis: Record<string, any>; summary: PfSummary;
  yearly: { year: string; cfBefore: number; cfAfter: number; revenue: number; closings: number }[]; cumCfAfter: number[]; months: number;
  startYear: number; startMonth: number; inputs: { products: number; costs: number; loans: number } }
