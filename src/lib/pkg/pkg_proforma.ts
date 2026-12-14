// pkg_proforma — typed API client. Owned by the pkg_proforma agent.
import { http } from "@/lib/api";
import type {
  PfCatalog, PfCompareItem, PfComputeOut, PfLever, PfMetricInfo, PfProject, PfReports, PfScenario, PfSensitivity,
  PfSetup, PfSetupIssues, PfSummary, PfVersion, Proforma,
} from "@/types/pkg/pkg_proforma";

export type PfStart = "blank" | "tutorial" | "setup" | "project" | "community";

export const proformaApi = {
  list: (q: { community_id?: string; land_project_id?: string; status?: string } = {}) =>
    http.get<Proforma[]>(`/proformas${http.qs(q)}`),
  create: (body: { name: string; description?: string | null; community_id?: string | null; land_project_id?: string | null;
    start?: PfStart; setup?: PfSetup; project?: PfProject; scenario_name?: string }) => http.post<Proforma>("/proformas", body),
  get: (id: string) => http.get<Proforma>(`/proformas/${id}`),
  patch: (id: string, body: Partial<Pick<Proforma, "name" | "description" | "status" | "community_id" | "land_project_id">>) =>
    http.patch<Proforma>(`/proformas/${id}`, body),
  remove: (id: string) => http.del(`/proformas/${id}`),
  catalog: () => http.get<PfCatalog>("/proformas/catalog"),
  sampleSetup: () => http.get<{ setup: PfSetup; checkpoints: Record<string, number> }>("/proformas/sample-setup"),
  seedCommunity: (communityId: string) =>
    http.get<{ setup: PfSetup; premiumsTotal: number; source: Record<string, unknown>; issues: PfSetupIssues }>(`/proformas/seed/community/${communityId}`),
  quickSetup: (setup: PfSetup, premiums_total?: number) =>
    http.post<{ issues: PfSetupIssues; project: PfProject | null; summary: PfSummary | null }>("/proformas/quick-setup", { setup, premiums_total }),
  computeDraft: (project: PfProject, period?: "M" | "Q" | "Y", include_reports = true) =>
    http.post<PfComputeOut>("/proformas/compute", { project, period, include_reports }),
  compare: (ids: string[]) => http.get<{ scenarios: PfCompareItem[] }>(`/proformas/compare?ids=${ids.join(",")}`),

  addScenario: (proformaId: string, body: { name: string; notes?: string; start?: "blank" | "tutorial" | "setup" | "project" | "copy";
    setup?: PfSetup; project?: PfProject; copy_from?: string }) => http.post<PfScenario>(`/proformas/${proformaId}/scenarios`, body),
  importTiq: (proformaId: string, file: File) => {
    const f = new FormData();
    f.append("file", file);
    return http.upload<PfScenario>(`/proformas/${proformaId}/import-tiq`, f);
  },
  scenario: (sid: string) => http.get<PfScenario>(`/proformas/scenarios/${sid}`),
  save: (sid: string, project: PfProject, note?: string, setup?: PfSetup | null) =>
    http.put<PfScenario>(`/proformas/scenarios/${sid}`, { project, note, setup: setup ?? undefined }),
  patchScenario: (sid: string, body: { name?: string; notes?: string | null; is_base?: boolean; locked?: boolean; sort_order?: number }) =>
    http.patch<PfScenario>(`/proformas/scenarios/${sid}`, body),
  removeScenario: (sid: string) => http.del(`/proformas/scenarios/${sid}`),
  copy: (sid: string, name?: string) => http.post<PfScenario>(`/proformas/scenarios/${sid}/copy`, { name }),
  rebuild: (sid: string, setup: PfSetup, premiums_total?: number) =>
    http.post<PfScenario>(`/proformas/scenarios/${sid}/rebuild`, { setup, premiums_total }),
  versions: (sid: string) => http.get<PfVersion[]>(`/proformas/scenarios/${sid}/versions`),
  restore: (sid: string, n: number) => http.post<PfScenario>(`/proformas/scenarios/${sid}/versions/${n}/restore`),
  compute: (sid: string, period?: "M" | "Q" | "Y") => http.post<PfComputeOut>(`/proformas/scenarios/${sid}/compute`, { period }),
  reports: (sid: string, period?: "M" | "Q" | "Y") => http.get<PfReports>(`/proformas/scenarios/${sid}/reports${http.qs({ period })}`),
  levers: (sid: string) => http.get<{ levers: PfLever[]; metrics: Record<string, PfMetricInfo> }>(`/proformas/scenarios/${sid}/levers`),
  goalSeek: (sid: string, body: { lever: string; metric: string; target: number; lo: number; hi: number; apply?: boolean }) =>
    http.post<{ found: boolean; result: number | null; achieved?: number; scenario?: PfScenario }>(`/proformas/scenarios/${sid}/goal-seek`, body),
  sensitivity: (sid: string, body: { lever1: string; values1: number[]; lever2?: string | null; values2?: number[] | null; metric: string }) =>
    http.post<PfSensitivity>(`/proformas/scenarios/${sid}/sensitivity`, body),
  exportXlsx: (sid: string, period?: "M" | "Q" | "Y") => http.download(`/proformas/scenarios/${sid}/export.xlsx${http.qs({ period })}`),
  exportTiq: (sid: string) => http.download(`/proformas/scenarios/${sid}/export.tiq`),
};
