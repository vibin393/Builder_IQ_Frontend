// pkg_cpm — typed API client. Owned by the pkg_cpm agent.
// Every mutating call returns the full recalculated CPM result.
import { http } from "@/lib/api";
import type {
  CpmBaseline,
  CpmLinkInput,
  CpmLinkType,
  CpmPortfolioRow,
  CpmResult,
  CpmTaskPatch,
  CpmVariance,
} from "@/types/pkg/pkg_cpm";

export const cpmApi = {
  get: (jobId: string, baselineId?: string | null) =>
    http.get<CpmResult>(`/jobs/${jobId}/cpm${http.qs({ baseline_id: baselineId ?? undefined })}`),
  recalc: (jobId: string) => http.post<CpmResult>(`/jobs/${jobId}/cpm/recalc`),
  settings: (jobId: string, body: { project_start: string | null; work_days?: number[] }) =>
    http.patch<CpmResult>(`/jobs/${jobId}/cpm/settings`, body),
  portfolio: (criticalOnly = false) =>
    http.get<CpmPortfolioRow[]>(`/cpm/portfolio${http.qs({ critical_only: criticalOnly || undefined })}`),

  addTask: (jobId: string, body: { name: string; duration: number; after_task_id?: string | null; outline_level?: number }) =>
    http.post<CpmResult>(`/jobs/${jobId}/cpm/tasks`, body),
  patchTask: (taskId: string, body: CpmTaskPatch) => http.patch<CpmResult>(`/cpm/tasks/${taskId}`, body),
  deleteTask: (taskId: string) => http.del<CpmResult>(`/cpm/tasks/${taskId}`),
  outline: (taskId: string, action: "indent" | "outdent" | "up" | "down") =>
    http.post<CpmResult>(`/cpm/tasks/${taskId}/${action}`),

  setPredText: (taskId: string, text: string) => http.put<CpmResult>(`/cpm/tasks/${taskId}/predecessors`, { text }),
  setPredLinks: (taskId: string, links: CpmLinkInput[]) =>
    http.put<CpmResult>(`/cpm/tasks/${taskId}/predecessors`, { links }),
  setSuccText: (taskId: string, text: string) => http.put<CpmResult>(`/cpm/tasks/${taskId}/successors`, { text }),
  addLink: (jobId: string, body: { task_id: string; pred_id: string; type: CpmLinkType; lag: number; lag_units?: string }) =>
    http.post<CpmResult>(`/jobs/${jobId}/cpm/links`, body),
  deleteLink: (linkId: string) => http.del<CpmResult>(`/cpm/links/${linkId}`),
  linkChain: (jobId: string, taskIds: string[]) =>
    http.post<CpmResult>(`/jobs/${jobId}/cpm/link-chain`, { task_ids: taskIds }),

  baselines: (jobId: string) => http.get<CpmBaseline[]>(`/jobs/${jobId}/cpm/baselines`),
  addBaseline: (jobId: string, name: string, setPrimary = true) =>
    http.post<CpmBaseline>(`/jobs/${jobId}/cpm/baselines`, { name, set_primary: setPrimary }),
  deleteBaseline: (id: string) => http.del<void>(`/cpm/baselines/${id}`),
  variance: (jobId: string, baselineId?: string | null) =>
    http.get<CpmVariance>(`/jobs/${jobId}/cpm/variance${http.qs({ baseline_id: baselineId ?? undefined })}`),

  /** Downloads `<job>.xml` (MS Project XML). */
  exportXml: (jobId: string) => http.download(`/jobs/${jobId}/cpm/export.xml`),
  /** MS Project XML or PCP .schedule.json. */
  importFile: (jobId: string, file: File, mode: "append" | "replace") => {
    const form = new FormData();
    form.append("file", file);
    return http.upload<CpmResult>(`/jobs/${jobId}/cpm/import${http.qs({ mode })}`, form);
  },
};
