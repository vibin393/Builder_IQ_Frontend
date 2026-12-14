// Tasks/to-dos, daily logs, time clock — types.

/* ------------------------------------------------------------------ tasks */

export type TodoStatus = "open" | "done";
export type TodoPriority = "low" | "normal" | "high";
export type TodoType = "task" | "call";

export interface FieldUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

export interface Todo {
  id: string;
  job_id: string | null;
  job_number: string | null;
  job_name: string | null;
  title: string;
  description: string | null;
  due_date: string | null;
  status: TodoStatus;
  priority: TodoPriority;
  task_type: TodoType;
  tags: string[];
  assignees: { id: string; full_name: string }[];
  subtasks: { id: string; title: string; is_done: boolean; sort_order: number }[];
  subtasks_done: number;
  is_past_due: boolean;
  completed_at: string | null;
  created_by_id: string | null;
  created_by_name: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TodoInput {
  title?: string;
  description?: string | null;
  due_date?: string | null;
  job_id?: string | null;
  status?: TodoStatus;
  priority?: TodoPriority;
  task_type?: TodoType;
  tags?: string[];
  assignee_ids?: string[];
  subtasks?: string[];
}

export interface TabFilters {
  assignee?: string | null; // "me" | "any" | user id
  status?: "open" | "done" | "all" | null;
  job_id?: string | null;
  tags?: string[] | null;
  priority?: TodoPriority | null;
  task_type?: TodoType | null;
  due?: "overdue" | "today" | "week" | "none" | null;
  search?: string | null;
}

export interface TodoTab {
  id: string;
  name: string;
  filters: TabFilters;
  is_shared: boolean;
  owner_id: string | null;
  sort_order: number;
}

export interface TodoSummary {
  job_id: string | null;
  open: number;
  past_due: number;
  mine_open: number;
  mine_past_due: number;
  calls_open: number;
}

export interface TemplateItem {
  title: string;
  description?: string | null;
  offset_days?: number | null;
  priority?: TodoPriority;
  task_type?: TodoType;
  tags?: string[];
  subtasks?: string[];
}

export interface TodoTemplate {
  id: string;
  name: string;
  description: string | null;
  items: TemplateItem[];
  created_at: string;
}

export interface ImportResult {
  created: number;
  errors: { row: number; error: string }[];
}

/* ------------------------------------------------------------- daily logs */

export interface WeatherData {
  temp_high_f: number | null;
  temp_low_f: number | null;
  weather_code: number | null;
  conditions: string | null;
  wind_mph: number | null;
  precip_in: number | null;
  source?: string;
  fetched_at?: string;
}

export interface LogFile {
  id: string;
  name: string;
  content_type: string | null;
  is_image: boolean;
}

export interface FieldDailyLog {
  id: string;
  job_id: string;
  log_date: string;
  author_id: string | null;
  author_name: string | null;
  job_number: string | null;
  job_name: string | null;
  title: string | null;
  tags: string[] | null;
  weather: string | null;
  crew_count: number | null;
  trades_on_site: string | null;
  work_performed: string | null;
  delays: string | null;
  notes: string | null;
  is_private: boolean;
  share_internal: boolean;
  notify_internal: boolean;
  share_subs: boolean;
  notify_subs: boolean;
  share_owner: boolean;
  notify_owner: boolean;
  location_lat: string | null;
  location_lng: string | null;
  location_accuracy_m: number | null;
  include_weather: boolean;
  weather_data: WeatherData | null;
  include_weather_notes: boolean;
  weather_notes: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  files: LogFile[];
}

export interface DailyLogInput {
  job_id?: string;
  log_date?: string;
  title?: string | null;
  tags?: string[] | null;
  weather?: string | null;
  crew_count?: number | null;
  trades_on_site?: string | null;
  work_performed?: string | null;
  delays?: string | null;
  notes?: string | null;
  is_private?: boolean;
  share_internal?: boolean;
  notify_internal?: boolean;
  share_subs?: boolean;
  notify_subs?: boolean;
  share_owner?: boolean;
  notify_owner?: boolean;
  location_lat?: number | null;
  location_lng?: number | null;
  location_accuracy_m?: number | null;
  include_weather?: boolean;
  include_weather_notes?: boolean;
  weather_notes?: string | null;
}

export interface DailyLogSettings {
  share_internal: boolean;
  notify_internal: boolean;
  share_subs: boolean;
  notify_subs: boolean;
  share_owner: boolean;
  notify_owner: boolean;
  stamp_location: boolean;
  default_notes: string | null;
  include_weather: boolean;
  include_weather_notes: boolean;
}

export interface WeatherPreview {
  job_id: string;
  log_date: string;
  available: boolean;
  weather: WeatherData | null;
  summary: string | null;
}

export interface PortalDailyLog {
  id: string;
  job_id: string;
  job_name: string | null;
  log_date: string;
  title: string | null;
  tags: string[] | null;
  weather: string | null;
  weather_data: WeatherData | null;
  weather_notes: string | null;
  work_performed: string | null;
  delays: string | null;
  notes: string | null;
  author_name: string | null;
  files: LogFile[];
}

/* ------------------------------------------------------------- time clock */

export interface ShiftBreak {
  id: string;
  start_at: string;
  end_at: string | null;
  auto_ended: boolean;
}

export interface TcShift {
  id: string;
  job_id: string | null;
  user_id: string | null;
  worker_name: string;
  cost_code_id: string | null;
  status: "active" | "completed" | "cancelled";
  shift_type: "regular" | "overtime" | "break" | "pto";
  clock_in_at: string;
  clock_out_at: string | null;
  clock_in_lat: string | null;
  clock_in_lng: string | null;
  out_of_bounds: "unknown" | "in_bounds" | "out_of_bounds";
  clock_in_distance_mi: string | null;
  notes: string | null;
  approved_at: string | null;
  invoiced_to_client: boolean;
  duration_minutes: number;
  total_hours: string;
  is_active: boolean;
  is_approved: boolean;
  breaks: ShiftBreak[];
  break_minutes: number;
  paid_minutes: number;
  on_break: boolean;
  regular_hours: string;
  overtime_hours: string;
  double_overtime_hours: string;
}

export interface TimeClockSettings {
  week_start: number;
  show_hhmm: boolean;
  prompt_on_job_delete: boolean;
  notify_long_shift: boolean;
  long_shift_hours: number;
  show_general_job: boolean;
  require_cost_code: boolean;
  timezone: string;
  auto_end_break: boolean;
  auto_end_break_minutes: number;
  ot_enabled: boolean;
  daily_ot_enabled: boolean;
  daily_ot_after: string;
  weekly_ot_enabled: boolean;
  weekly_ot_after: string;
  ot_days: number[];
  double_ot_enabled: boolean;
  double_ot_after: string;
  multiply_ot_cost: boolean;
  rounding_enabled: boolean;
  geofence_radius_miles: string;
  geofence_new_jobs: boolean;
  rate_mode: "user" | "cost_code";
  include_labor_in_budget: boolean;
}

export interface RatesRead {
  rate_mode: "user" | "cost_code";
  users: { user_id: string; full_name: string | null; role: string | null; labor_cost: string | null; billable_rate: string | null }[];
  cost_codes: { cost_code_id: string; code: string | null; name: string | null; labor_cost: string | null; billable_rate: string | null }[];
}

export interface RatesUpdate {
  rate_mode?: "user" | "cost_code";
  users?: { user_id: string; labor_cost: number | null; billable_rate: number | null }[];
  cost_codes?: { cost_code_id: string; labor_cost: number | null; billable_rate: number | null }[];
}

export interface JobTimeClock {
  job_id: string;
  geofence_enabled: boolean;
  geofence_override: boolean | null;
  geofence_radius_miles: string;
  has_site_location: boolean;
  site_lat: string | null;
  site_lng: string | null;
  include_labor_in_budget: boolean;
  include_labor_override: boolean | null;
}

export interface JobLabor {
  job_id: string;
  included_in_budget: boolean;
  total_cost: string;
  lines: {
    cost_code_id: string | null;
    cost_code: string | null;
    regular_hours: string;
    overtime_hours: string;
    double_overtime_hours: string;
    cost: string;
    shifts: number;
    unpriced_shifts: number;
  }[];
}

/* ---------------------------------------------------------------- reports */

export interface DailyLogByUserRow {
  user_id: string | null;
  user_name: string;
  job_id: string;
  job_name: string;
  job_status: string | null;
  daily_log_count: number;
  last_log_date: string | null;
}

export interface DailyLogByJobRow {
  job_id: string;
  job_name: string;
  job_status: string | null;
  project_manager: string | null;
  last_log_date: string | null;
  work_days_since_last_log: number | null;
  total_logs: number;
  total_work_days: number;
}

export interface HoursRow {
  employee: string | null;
  user_id: string | null;
  job_id: string | null;
  job_name: string | null;
  job_status: string | null;
  regular_hours: string;
  overtime_hours: string;
  double_overtime_hours: string;
  total_hours: string;
  shift_count: number;
  timecard_count: number;
}
