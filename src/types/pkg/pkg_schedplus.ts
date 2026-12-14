// pkg_schedplus types. Owned by the pkg_schedplus agent.
// Across-project scheduler (#22/#23), Quick Schedule (#24), schedule templates with
// dependencies and option lockouts (#80).

export type SpLinkType = "FS" | "SS" | "FF" | "SF";
export type SpView = "day" | "week" | "month";

export type SpFilters = {
  communities: { id: string; name: string; code: string }[];
  vendors: { id: string; name: string }[];
  cost_codes: { id: string; code: string; name: string }[];
  jobs: { id: string; label: string; job_number: string; community_id: string | null; lot_number: string | null }[];
  templates: { id: string; code: string; name: string }[];
  phases: { id: string; name: string; color: string | null }[];
  statuses: string[];
};

export type SpAcrossTask = {
  id: string;
  job_id: string;
  job_number: string;
  job_label: string;
  community_id: string | null;
  community: string | null;
  lot_number: string | null;
  name: string;
  start: string;
  finish: string;
  duration_days: number;
  status: string;
  is_overdue: boolean;
  is_milestone: boolean;
  progress_pct: number;
  vendor_ids: string[];
  vendors: string[];
  cost_code_id: string | null;
  cost_code: string | null;
  stage: string | null;
  stage_color: string | null;
  is_critical: boolean;
  total_slack: number | null;
};

export type SpAcross = {
  view: SpView;
  start: string;
  end: string;
  count: number;
  critical_count: number;
  job_count: number;
  tasks: SpAcrossTask[];
};

export type SpAcrossQuery = {
  view: SpView;
  date: string;
  community_id?: string;
  vendor_id?: string;
  cost_code_id?: string;
  phase_id?: string;
  status?: string;
  critical_only?: boolean;
  include_completed?: boolean;
  job_ids?: string;
};

export type SpQuickCell = {
  task_id: string;
  start: string | null;
  finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  duration_days: number;
  status: string;
  is_critical: boolean;
} | null;

export type SpQuickGrid = {
  columns: string[];
  rows: { job_id: string; job_number: string; label: string; lot_number: string | null; cells: Record<string, SpQuickCell> }[];
};

export type SpQuickChange = { task_id: string; start?: string; finish?: string; complete?: boolean; actual_finish?: string };

export type SpQuickSaveResult = {
  saved: number;
  failed: number;
  results: { task_id: string; ok: boolean; error?: string; name?: string; start?: string; finish?: string; status?: string; shifted?: number }[];
};

export type SpTemplateRow = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  status: string;
  created_at: string;
  updated_at: string;
  template_type: string;
  update_type: string;
  task_count: number;
  link_count: number;
  lockout_count: number;
  source_job_id: string | null;
  imported_from: string | null;
};

export type SpTemplateTask = {
  id: string;
  row: number;
  sequence: number;
  name: string;
  offset_days: number;
  duration_days: number;
  cost_code_id: string | null;
  vendor_id: string | null;
  is_milestone: boolean;
  outline_level: number;
  phase_id: string | null;
  stage: string | null;
  preds: { id: string; predecessor_id: string; pred_row: number | null; type: SpLinkType; lag: number }[];
  pred_text: string;
  start_day: number | null;
  finish_day: number | null;
  is_critical: boolean;
  is_summary: boolean;
};

export type SpLockout = {
  id: string;
  option_id: string;
  option_code: string | null;
  option_name: string | null;
  task_id: string;
  task_row: number | null;
  task_name: string | null;
  mode: "skip" | "add";
};

export type SpTemplateDetail = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  template_type: string;
  update_type: string;
  description: string | null;
  source_job_id: string | null;
  imported_from: string | null;
  span_days: number;
  network_error: string | null;
  tasks: SpTemplateTask[];
  lockouts: SpLockout[];
  saved?: { tasks: number; links: number };
  imported?: { tasks: number; links: number; lockouts?: number };
};

export type SpApplyResult = {
  template_id: string;
  template: string;
  job_id: string;
  start: string;
  selected_options: { id: string; name: string | null }[];
  existing_items: number;
  tasks: { template_task_id: string; name: string; start: string; finish: string; critical: boolean }[];
  skipped: { id: string; name: string; reason: "skip" | "add"; option_ids: string[] }[];
  added: { id: string; name: string; option_ids: string[] }[];
  links: number;
  bridged: number;
  finish: string | null;
  created?: number;
  critical_count?: number;
};

export type SpLinkTypeRow = {
  link_id: string;
  task_id: string;
  task: string | null;
  predecessor_id: string;
  predecessor: string | null;
  type: SpLinkType;
  base_type: string;
  lag: number;
  lag_units: string;
};
