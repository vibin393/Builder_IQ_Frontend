// pkg_cpm — types. Owned by the pkg_cpm agent.
// Critical-path scheduling (P3) over a job's schedule items. Dates are ISO yyyy-mm-dd;
// slack and lag are working days.

export type CpmLinkType = "FS" | "SS" | "FF" | "SF";
export type CpmLagUnits = "d" | "w" | "h";
export type CpmConstraint = "ASAP" | "ALAP" | "SNET" | "SNLT" | "FNET" | "FNLT" | "MSO" | "MFO";

export interface CpmLink {
  link_id: string;
  pred_id: string;
  pred_row: number | null;
  type: CpmLinkType;
  lag: number;
  lag_units: CpmLagUnits;
}

export interface CpmTask {
  id: string;
  row: number;
  sequence: number;
  name: string;
  level: number;
  parent_id: string | null;
  is_summary: boolean;
  is_milestone: boolean;
  collapsed: boolean;
  duration: number;
  pct: number;
  status: string;
  start: string;
  finish: string;
  late_start: string;
  late_finish: string;
  total_slack: number;
  free_slack: number;
  is_critical: boolean;
  constraint_type: CpmConstraint;
  constraint_date: string | null;
  is_manual: boolean;
  manual_start: string | null;
  manual_finish: string | null;
  is_actual: boolean;
  actual_start: string | null;
  actual_finish: string | null;
  resource: string;
  notes: string;
  preds: CpmLink[];
  pred_text: string;
  succ_text: string;
  baseline_start: string | null;
  baseline_finish: string | null;
  baseline_duration: number | null;
  start_variance: number | null;
  finish_variance: number | null;
  duration_variance: number | null;
}

export interface CpmResult {
  job_id: string;
  job_name: string;
  project_start: string;
  project_finish: string;
  configured_start: string;
  working_days: number;
  critical_count: number;
  task_count: number;
  last_calc_at: string | null;
  work_days: number[];
  holidays: string[];
  baseline: { id: string; name: string; project_finish: string | null } | null;
  tasks: CpmTask[];
  imported?: { tasks: number; links: number; holidays: number; mode: string };
}

export interface CpmTaskPatch {
  name?: string;
  duration?: number;
  pct?: number;
  outline_level?: number;
  collapsed?: boolean;
  resource?: string | null;
  notes?: string | null;
  constraint_type?: CpmConstraint;
  constraint_date?: string | null;
  is_manual?: boolean;
  manual_start?: string | null;
  manual_finish?: string | null;
}

export interface CpmLinkInput {
  pred_id: string;
  type: CpmLinkType;
  lag: number;
  lag_units: CpmLagUnits;
}

export interface CpmBaseline {
  id: string;
  name: string;
  project_finish: string | null;
  created_at: string;
}

export interface CpmVariance {
  job_id: string;
  baseline: CpmResult["baseline"];
  project_finish: string;
  baseline_finish: string | null;
  finish_variance: number | null;
  late_count: number;
  tasks: Pick<
    CpmTask,
    | "id" | "row" | "name" | "level" | "is_summary" | "start" | "finish" | "baseline_start"
    | "baseline_finish" | "start_variance" | "finish_variance" | "duration_variance" | "is_critical"
  >[];
}

export interface CpmPortfolioRow {
  job_id: string;
  job_name: string;
  project_finish: string | null;
  working_days: number | null;
  critical_count: number | null;
  last_calc_at: string | null;
}
