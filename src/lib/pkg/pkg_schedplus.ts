// pkg_schedplus API client. Owned by the pkg_schedplus agent.
import { http } from "@/lib/api";
import type {
  SpAcross,
  SpAcrossQuery,
  SpApplyResult,
  SpFilters,
  SpLinkType,
  SpLinkTypeRow,
  SpQuickChange,
  SpQuickGrid,
  SpQuickSaveResult,
  SpTemplateDetail,
  SpTemplateRow,
} from "@/types/pkg/pkg_schedplus";

export const schedplusApi = {
  filters: () => http.get<SpFilters>("/schedplus/filters"),
  across: (q: SpAcrossQuery) =>
    http.get<SpAcross>(
      `/schedplus/across${http.qs({
        ...q,
        critical_only: q.critical_only || undefined,
        include_completed: q.include_completed === false ? false : undefined,
      })}`,
    ),

  quickTaskNames: (jobIds: string[]) =>
    http.get<{ name: string; jobs: number; first_sequence: number }[]>(`/schedplus/quick/task-names${http.qs({ job_ids: jobIds.join(",") })}`),
  quickGrid: (jobIds: string[], opts: { templateId?: string; names?: string[] }) => {
    const names = (opts.names ?? []).map((n) => `&names=${encodeURIComponent(n)}`).join("");
    return http.get<SpQuickGrid>(
      `/schedplus/quick/grid${http.qs({ job_ids: jobIds.join(","), template_id: opts.templateId || undefined })}${names}`,
    );
  },
  quickSave: (changes: SpQuickChange[]) => http.post<SpQuickSaveResult>("/schedplus/quick/save", { changes }),

  templates: () => http.get<SpTemplateRow[]>("/schedplus/templates"),
  template: (id: string) => http.get<SpTemplateDetail>(`/schedplus/templates/${id}`),
  patchTemplate: (id: string, body: Partial<{ name: string; template_type: string; update_type: string; description: string | null; is_active: boolean }>) =>
    http.patch<SpTemplateDetail>(`/schedplus/templates/${id}`, body),
  patchTask: (taskId: string, body: { outline_level?: number; phase_id?: string | null }) =>
    http.patch<SpTemplateDetail>(`/schedplus/template-tasks/${taskId}`, body),
  setPredText: (taskId: string, text: string) =>
    http.put<SpTemplateDetail>(`/schedplus/template-tasks/${taskId}/predecessors`, { text }),
  setPredLinks: (taskId: string, links: { predecessor_id: string; type: SpLinkType; lag: number }[]) =>
    http.put<SpTemplateDetail>(`/schedplus/template-tasks/${taskId}/predecessors`, { links }),
  chain: (id: string) => http.post<SpTemplateDetail>(`/schedplus/templates/${id}/chain`),
  addLockout: (id: string, body: { option_id: string; task_id: string; mode: "skip" | "add" }) =>
    http.post<SpTemplateDetail>(`/schedplus/templates/${id}/lockouts`, body),
  deleteLockout: (lockoutId: string) => http.del<SpTemplateDetail>(`/schedplus/lockouts/${lockoutId}`),
  fromJob: (body: { job_id: string; code: string; name: string }) =>
    http.post<SpTemplateDetail>("/schedplus/templates/from-job", body),
  exportXml: (id: string) => http.download(`/schedplus/templates/${id}/export.xml`),
  exportXlsx: (id: string) => http.download(`/schedplus/templates/${id}/export.xlsx`),
  importFile: (file: File, code?: string, name?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (code) form.append("code", code);
    if (name) form.append("name", name);
    return http.upload<SpTemplateDetail>("/schedplus/templates/import", form);
  },
  apply: (id: string, body: { job_id: string; start?: string; option_ids?: string[] | null; replace?: boolean; dry_run?: boolean }) =>
    http.post<SpApplyResult>(`/schedplus/templates/${id}/apply`, body),
  applies: (jobId: string) =>
    http.get<{ id: string; template_id: string | null; applied_at: string; detail: Record<string, unknown> }[]>(`/schedplus/jobs/${jobId}/template-applies`),
  linkTypes: (jobId: string) => http.get<SpLinkTypeRow[]>(`/schedplus/jobs/${jobId}/link-types`),
};
