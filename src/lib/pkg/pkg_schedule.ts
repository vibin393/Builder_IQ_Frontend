// Schedule: views, dependencies, baseline, items — typed API client (pkg_schedule).
import { http } from "@/lib/api";
import type {
  Assignable,
  BaselineSummary,
  ConflictRow,
  JobScheduleInfo,
  Phase,
  PortalScheduleItem,
  ScheduleItem,
  ScheduleItemInput,
  ScheduleReportRow,
  ScheduleStatusRow,
  Tag,
  WorkdayException,
  WorkdayExceptionInput,
} from "@/types/pkg/pkg_schedule";

export const scheduleApi = {
  /* lists */
  assignables: () => http.get<Assignable[]>("/schedule/assignables"),
  phases: () => http.get<Phase[]>("/schedule/phases"),
  addPhase: (body: { name: string; color?: string | null }) => http.post<Phase>("/schedule/phases", body),
  updatePhase: (id: string, body: { name?: string; color?: string | null }) =>
    http.patch<Phase>(`/schedule/phases/${id}`, body),
  deletePhase: (id: string) => http.del<void>(`/schedule/phases/${id}`),
  tags: () => http.get<Tag[]>("/schedule/tags"),
  addTag: (name: string) => http.post<Tag>("/schedule/tags", { name }),
  deleteTag: (id: string) => http.del<void>(`/schedule/tags/${id}`),
  /** ONLINE/OFFLINE per job — for the jobs list (SCH-05). */
  jobStatus: (jobIds?: string[]) =>
    http.get<ScheduleStatusRow[]>(`/schedule/job-status${http.qs({ job_ids: jobIds?.join(",") })}`),

  /* job level */
  info: (jobId: string) => http.get<JobScheduleInfo>(`/jobs/${jobId}/schedule-info`),
  setWorkDays: (jobId: string, work_days: number[]) =>
    http.patch<JobScheduleInfo>(`/jobs/${jobId}/schedule-settings`, { work_days }),
  publish: (jobId: string, is_published: boolean) =>
    http.post<JobScheduleInfo>(`/jobs/${jobId}/schedule-publish`, { is_published }),
  items: (jobId: string) => http.get<ScheduleItem[]>(`/jobs/${jobId}/schedule-items`),
  createItem: (jobId: string, body: ScheduleItemInput) =>
    http.post<ScheduleItem>(`/jobs/${jobId}/schedule-items`, body),
  deleteAll: (jobId: string) =>
    http.del<{ deleted: number }>(`/jobs/${jobId}/schedule-items?confirm=true`),
  baseline: (jobId: string) => http.get<BaselineSummary>(`/jobs/${jobId}/schedule-baseline`),
  setBaseline: (jobId: string) => http.post<BaselineSummary>(`/jobs/${jobId}/schedule-baseline`),
  clearBaseline: (jobId: string) => http.del<BaselineSummary>(`/jobs/${jobId}/schedule-baseline`),
  conflicts: (jobId: string) => http.get<ConflictRow[]>(`/jobs/${jobId}/schedule-conflicts`),
  notify: (jobId: string) =>
    http.post<{ users_notified: number; vendors_notified: number; note: string }>(
      `/jobs/${jobId}/schedule-notify`,
    ),
  exceptions: (jobId: string, category?: string) =>
    http.get<WorkdayException[]>(`/jobs/${jobId}/workday-exceptions${http.qs({ category })}`),
  addException: (jobId: string, body: WorkdayExceptionInput) =>
    http.post<WorkdayException>(`/jobs/${jobId}/workday-exceptions`, body),
  deleteException: (jobId: string, id: string) =>
    http.del<void>(`/jobs/${jobId}/workday-exceptions/${id}`),

  /* items */
  item: (id: string) => http.get<ScheduleItem>(`/schedule-items/${id}`),
  updateItem: (id: string, body: ScheduleItemInput) => http.patch<ScheduleItem>(`/schedule-items/${id}`, body),
  moveItem: (id: string, body: { start_date: string; duration_days?: number }) =>
    http.post<{ item: ScheduleItem; shifted: string[] }>(`/schedule-items/${id}/move`, body),
  deleteItem: (id: string) => http.del<void>(`/schedule-items/${id}`),

  /* reports + portals */
  report: (params: { job_status?: string; job_type_id?: string; published?: boolean } = {}) =>
    http.get<ScheduleReportRow[]>(`/reports/schedule${http.qs(params)}`),
  homeowner: () => http.get<PortalScheduleItem[]>("/homeowner/schedule"),
  trade: (days: number) => http.get<PortalScheduleItem[]>(`/portal/schedule${http.qs({ days })}`),
};
