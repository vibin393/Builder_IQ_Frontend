// Schedule: views, dependencies, baseline, items — types (pkg_schedule).

export type TaskStatus = "not_started" | "ready" | "in_progress" | "complete" | "blocked" | "skipped";
export type LinkType = "fs" | "ss" | "ff";
export type ExceptionCategory = "holiday" | "weather" | "company_event" | "other";

export type Phase = { id: string; name: string; color: string | null; sort_order: number };
export type Tag = { id: string; name: string };
export type Assignable = { kind: "user" | "vendor"; id: string; name: string; detail: string | null };
export type Assignee = { kind: "user" | "vendor"; id: string; name: string };

export type Predecessor = {
  id: string;
  predecessor_id: string;
  predecessor_name: string;
  link_type: LinkType;
  lag_days: number;
};

export type PredecessorInput = { predecessor_id: string; link_type: LinkType; lag_days: number };

export type ScheduleItem = {
  id: string;
  job_id: string;
  sequence: number;
  title: string;
  status: TaskStatus;
  start_date: string | null;
  end_date: string | null;
  duration_days: number;
  actual_start: string | null;
  actual_finish: string | null;
  is_hourly: boolean;
  start_time: string | null;
  end_time: string | null;
  progress_pct: number;
  color: string | null;
  display_color: string;
  reminder_days: number | null;
  phase_id: string | null;
  phase_name: string | null;
  tags: Tag[];
  assignees: Assignee[];
  predecessors: Predecessor[];
  visible_internal: boolean;
  visible_to_subs: boolean;
  visible_to_client: boolean;
  notes: string | null;
  shared_notes: string | null;
  is_milestone: boolean;
  blocked_reason: string | null;
  is_overdue: boolean;
  baseline_start: string | null;
  baseline_finish: string | null;
  baseline_duration: number | null;
  variance_days: number | null;
  vendor_id: string | null;
};

export type ScheduleItemInput = {
  title?: string;
  start_date?: string;
  duration_days?: number;
  end_date?: string;
  is_hourly?: boolean;
  start_time?: string | null;
  end_time?: string | null;
  assignee_user_ids?: string[];
  assignee_vendor_ids?: string[];
  progress_pct?: number;
  reminder_days?: number | null;
  color?: string | null;
  phase_id?: string | null;
  tag_ids?: string[];
  visible_internal?: boolean;
  visible_to_subs?: boolean;
  visible_to_client?: boolean;
  notes?: string | null;
  shared_notes?: string | null;
  predecessors?: PredecessorInput[];
  is_milestone?: boolean;
};

export type JobScheduleInfo = {
  job_id: string;
  job_name: string;
  is_published: boolean;
  published_at: string | null;
  work_days: number[];
  baseline_set_at: string | null;
  item_count: number;
  percent_complete: number;
  start_date: string | null;
  end_date: string | null;
  baseline_end: string | null;
  non_workdays: string[];
  extra_workdays: string[];
};

export type ScheduleStatusRow = {
  job_id: string;
  is_published: boolean;
  status: "online" | "offline";
  item_count: number;
  percent_complete: number;
};

export type BaselineRow = {
  id: string;
  title: string;
  baseline_start: string | null;
  baseline_finish: string | null;
  baseline_duration: number | null;
  start_date: string | null;
  end_date: string | null;
  duration_days: number;
  start_variance: number | null;
  finish_variance: number | null;
  duration_variance: number | null;
};

export type BaselineSummary = {
  baseline_set_at: string | null;
  rows: BaselineRow[];
  baseline_end: string | null;
  current_end: string | null;
  finish_variance: number | null;
};

export type ConflictRow = {
  assignee_kind: "user" | "vendor";
  assignee_id: string;
  assignee_name: string;
  item_id: string;
  item_title: string;
  item_start: string | null;
  item_end: string | null;
  other_id: string;
  other_title: string;
  other_job_id: string;
  other_job_name: string;
  other_start: string | null;
  other_end: string | null;
  overlap_start: string;
  overlap_end: string;
};

export type WorkdayException = {
  id: string;
  job_id: string | null;
  title: string;
  category: ExceptionCategory;
  start_date: string;
  end_date: string;
  is_workday: boolean;
  notes: string | null;
};

export type WorkdayExceptionInput = {
  title: string;
  category: ExceptionCategory;
  start_date: string;
  end_date?: string;
  is_workday: boolean;
  notes?: string;
  all_jobs: boolean;
};

export type ScheduleReportRow = {
  job_id: string;
  job_number: string;
  job_name: string;
  job_status: string;
  project_type: string | null;
  is_published: boolean;
  item_count: number;
  percent_complete: number;
  start_date: string | null;
  projected_completion: string | null;
  baseline_completion: string | null;
  baseline_duration: number | null;
  current_duration: number | null;
  workdays_behind: number | null;
  actual_end_date: string | null;
};

export type PortalScheduleItem = {
  id: string;
  job_id: string;
  job_name: string;
  title: string;
  status: TaskStatus;
  start_date: string | null;
  end_date: string | null;
  duration_days: number;
  is_hourly: boolean;
  start_time: string | null;
  end_time: string | null;
  progress_pct: number;
  display_color: string;
  is_milestone: boolean;
  shared_notes: string | null;
  assigned_to_me: boolean;
};
