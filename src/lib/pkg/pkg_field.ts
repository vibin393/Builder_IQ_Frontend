// Tasks/to-dos, daily logs, time clock — typed API client on the shared transport.
import { http } from "@/lib/api";
import type { Page } from "@/types/api";
import type {
  DailyLogByJobRow,
  DailyLogByUserRow,
  DailyLogInput,
  DailyLogSettings,
  FieldDailyLog,
  FieldUser,
  HoursRow,
  ImportResult,
  JobLabor,
  JobTimeClock,
  PortalDailyLog,
  RatesRead,
  RatesUpdate,
  TabFilters,
  TcShift,
  TemplateItem,
  TimeClockSettings,
  Todo,
  TodoInput,
  TodoSummary,
  TodoTab,
  TodoTemplate,
  WeatherPreview,
} from "@/types/pkg/pkg_field";

type Q = Record<string, string | number | boolean | undefined | null>;

export const fieldApi = {
  users: () => http.get<FieldUser[]>("/field-users"),

  /* ---------------------------------------------------------------- tasks */
  todos: (params: Q = {}) => http.get<Todo[]>(`/todos${http.qs(params)}`),
  todo: (id: string) => http.get<Todo>(`/todos/${id}`),
  todoSummary: (jobId?: string) => http.get<TodoSummary>(`/todos/summary${http.qs({ job_id: jobId })}`),
  createTodo: (body: TodoInput) => http.post<Todo>("/todos", body),
  updateTodo: (id: string, body: TodoInput) => http.patch<Todo>(`/todos/${id}`, body),
  deleteTodo: (id: string) => http.del<void>(`/todos/${id}`),
  restoreTodo: (id: string) => http.post<Todo>(`/todos/${id}/restore`),
  shareTodo: (id: string) => http.post<{ notified: number }>(`/todos/${id}/share`),
  addSubtask: (id: string, title: string) => http.post<Todo>(`/todos/${id}/subtasks`, { title }),
  updateSubtask: (id: string, body: { title?: string; is_done?: boolean }) =>
    http.patch<Todo>(`/todo-subtasks/${id}`, body),
  deleteSubtask: (id: string) => http.del<Todo>(`/todo-subtasks/${id}`),
  importTodos: (file: File, jobId?: string | null) => {
    const form = new FormData();
    form.append("file", file, file.name);
    if (jobId) form.append("job_id", jobId);
    return http.upload<ImportResult>("/todos/import", form);
  },
  tabs: () => http.get<{ tabs: TodoTab[]; default_tab: string }>("/todo-tabs"),
  createTab: (body: { name: string; filters: TabFilters; is_shared?: boolean }) =>
    http.post<TodoTab>("/todo-tabs", body),
  updateTab: (id: string, body: { name?: string; filters?: TabFilters; is_shared?: boolean }) =>
    http.patch<TodoTab>(`/todo-tabs/${id}`, body),
  deleteTab: (id: string) => http.del<void>(`/todo-tabs/${id}`),
  setDefaultTab: (key: string) => http.put<{ key: string }>("/todo-tabs/default", { key }),
  templates: () => http.get<TodoTemplate[]>("/todo-templates"),
  createTemplate: (body: {
    name: string;
    description?: string | null;
    items?: TemplateItem[];
    todo_ids?: string[];
    start_date?: string | null;
  }) => http.post<TodoTemplate>("/todo-templates", body),
  deleteTemplate: (id: string) => http.del<void>(`/todo-templates/${id}`),
  applyTemplate: (id: string, body: { job_id?: string | null; start_date: string; assignee_ids?: string[] }) =>
    http.post<Todo[]>(`/todo-templates/${id}/apply`, body),

  /* ----------------------------------------------------------- daily logs */
  logs: (params: Q = {}) => http.get<Page<FieldDailyLog>>(`/field/daily-logs${http.qs(params)}`),
  log: (id: string) => http.get<FieldDailyLog>(`/field/daily-logs/${id}`),
  createLog: (body: DailyLogInput) => http.post<FieldDailyLog>("/field/daily-logs", body),
  updateLog: (id: string, body: DailyLogInput) => http.patch<FieldDailyLog>(`/field/daily-logs/${id}`, body),
  deleteLog: (id: string) => http.del<void>(`/field/daily-logs/${id}`),
  restoreLog: (id: string) => http.post<FieldDailyLog>(`/field/daily-logs/${id}/restore`),
  refreshWeather: (id: string) => http.post<FieldDailyLog>(`/field/daily-logs/${id}/weather`),
  weather: (jobId: string, logDate: string) =>
    http.get<WeatherPreview>(`/daily-logs/weather${http.qs({ job_id: jobId, log_date: logDate })}`),
  logSettings: () => http.get<DailyLogSettings>("/daily-log-settings"),
  saveLogSettings: (body: Partial<DailyLogSettings>) => http.put<DailyLogSettings>("/daily-log-settings", body),
  homeownerLogs: () => http.get<PortalDailyLog[]>("/homeowner/daily-logs"),
  tradeLogs: () => http.get<PortalDailyLog[]>("/portal/daily-logs"),
  portalFileUrl: (portal: "homeowner" | "portal", fileId: string, variant: "content" | "thumb" = "thumb") =>
    http.objectUrl(`/${portal}/daily-logs/files/${fileId}/${variant}`),
  openPortalFile: (portal: "homeowner" | "portal", fileId: string) =>
    http.openInTab(`/${portal}/daily-logs/files/${fileId}/content`),

  /* ----------------------------------------------------------- time clock */
  shifts: (params: Q = {}) => http.get<Page<TcShift>>(`/shifts${http.qs(params)}`),
  activeShifts: (jobId?: string) => http.get<TcShift[]>(`/shifts/active${http.qs({ job_id: jobId })}`),
  clockIn: (body: {
    job_id: string | null;
    user_id?: string | null;
    worker_name?: string | null;
    cost_code_id?: string | null;
    shift_type?: string;
    lat?: number | null;
    lng?: number | null;
    notes?: string | null;
  }) => http.post<TcShift>("/shifts/clock-in", body),
  clockInUsers: (body: {
    job_id: string | null;
    user_ids: string[];
    cost_code_id?: string | null;
    lat?: number | null;
    lng?: number | null;
  }) => http.post<{ clocked_in: TcShift[]; skipped: { user_id: string; reason: string }[] }>("/shifts/clock-in-users", body),
  clockOut: (id: string) => http.post<TcShift>(`/shifts/${id}/clock-out`, {}),
  startBreak: (id: string) => http.post<TcShift>(`/shifts/${id}/breaks/start`),
  endBreak: (id: string) => http.post<TcShift>(`/shifts/${id}/breaks/end`),
  createShift: (body: {
    job_id: string | null;
    user_id?: string | null;
    worker_name?: string | null;
    cost_code_id?: string | null;
    shift_type?: string;
    clock_in_at: string;
    clock_out_at?: string | null;
    break_minutes?: number | null;
    notes?: string | null;
  }) => http.post<TcShift>("/shifts", body),
  updateShift: (
    id: string,
    body: {
      job_id?: string | null;
      cost_code_id?: string | null;
      shift_type?: string;
      clock_in_at?: string;
      clock_out_at?: string | null;
      notes?: string | null;
    },
  ) => http.patch<TcShift>(`/shifts/${id}`, body),
  unapprovedCount: (jobId?: string) =>
    http.get<{ job_id: string | null; count: number }>(`/shifts/unapproved-count${http.qs({ job_id: jobId })}`),
  timeClockSettings: () => http.get<TimeClockSettings>("/time-clock/settings"),
  saveTimeClockSettings: (body: Partial<TimeClockSettings>) =>
    http.put<TimeClockSettings>("/time-clock/settings", body),
  rates: () => http.get<RatesRead>("/time-clock/rates"),
  saveRates: (body: RatesUpdate) => http.put<RatesRead>("/time-clock/rates", body),
  jobTimeClock: (jobId: string) => http.get<JobTimeClock>(`/time-clock/jobs/${jobId}/settings`),
  saveJobTimeClock: (jobId: string, body: { geofence_enabled?: boolean | null; include_labor_in_budget?: boolean | null }) =>
    http.put<JobTimeClock>(`/time-clock/jobs/${jobId}/settings`, body),
  jobLabor: (jobId: string) => http.get<JobLabor>(`/time-clock/jobs/${jobId}/labor`),

  /* -------------------------------------------------------------- reports */
  logsByUser: (start?: string, end?: string) =>
    http.get<DailyLogByUserRow[]>(`/field-reports/daily-logs-by-user${http.qs({ start, end })}`),
  logsByJob: (start?: string, end?: string) =>
    http.get<DailyLogByJobRow[]>(`/field-reports/daily-logs-by-job${http.qs({ start, end })}`),
  hoursByEmployee: (start?: string, end?: string) =>
    http.get<HoursRow[]>(`/field-reports/hours-by-employee${http.qs({ start, end })}`),
  hoursByJob: (start?: string, end?: string) =>
    http.get<HoursRow[]>(`/field-reports/hours-by-job${http.qs({ start, end })}`),
};
