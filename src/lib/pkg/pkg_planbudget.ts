// pkg_planbudget API client. Owned by the pkg_planbudget agent (Buildtopia screens 11, 12, 73, 76, 79).
import { http } from "@/lib/api";
import type {
  Activity, ActivityInput, BudgetLineInput, Compare, ComparePlan, Hierarchy, Mode, PbLookups, PlanActivities,
  PlanBudget, PlanOverview, SeedResult, Template, TemplateView, UwcResult,
} from "@/types/pkg/pkg_planbudget";

const { get, post, patch, put, del, qs } = http;
const PB = "/planbudget";
type CopyResult = Record<string, { created?: number; updated?: number; removed?: number; skipped?: string }>;

export const planbudget = {
  lookups: () => get<PbLookups>(`${PB}/lookups`),
  hierarchy: () => get<Hierarchy>(`${PB}/hierarchy`),
  seed: (body: { community_id?: string } = {}) => post<SeedResult>(`${PB}/seed`, body),

  /* #76 activity library */
  activities: (f: { trade_scope_id?: string; cost_code_id?: string; package_id?: string; search?: string; active?: boolean } = {}) =>
    get<Activity[]>(`${PB}/activities${qs(f)}`),
  createActivity: (body: ActivityInput) => post<Activity>(`${PB}/activities`, body),
  updateActivity: (id: string, body: Partial<ActivityInput>) => patch<Activity>(`${PB}/activities/${id}`, body),
  deleteActivity: (id: string) => del(`${PB}/activities/${id}`),
  setTasks: (id: string, tasks: { task_name: string; template_task_id?: string | null }[]) =>
    put<Activity>(`${PB}/activities/${id}/tasks`, { tasks }),
  exportActivities: (fmt: "csv" | "xlsx") => http.download(`${PB}/activities.${fmt}`),
  importActivities: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return http.upload<{ created: number; updated: number; warnings: string[] }>(`${PB}/activities/import`, form);
  },
  /* trades are the P2 trade scopes (existing /budget/scopes endpoints) */
  createTrade: (body: { code: string; name: string; category: string; cost_code_id?: string | null }) => post(`/budget/scopes`, body),
  updateTrade: (id: string, body: { code?: string; name?: string; category?: string; cost_code_id?: string | null }) =>
    patch(`/budget/scopes/${id}`, body),

  /* #73 plan activities */
  plans: () => get<PlanOverview[]>(`${PB}/plans`),
  planActivities: (pid: string, elevation_id?: string | null) =>
    get<PlanActivities>(`${PB}/plans/${pid}/activities${qs({ elevation_id })}`),
  addPlanActivities: (pid: string, body: { activity_ids?: string[]; package_ids?: string[]; elevation_id?: string | null;
    qty?: number; uom_id?: string | null; also_plan_ids?: string[] }) =>
    post<{ added: Record<string, number>; total: number }>(`${PB}/plans/${pid}/activities`, body),
  updatePlanActivity: (id: string, body: { qty?: number; uom_id?: string | null; notes?: string | null }) =>
    patch(`${PB}/plan-activities/${id}`, body),
  deletePlanActivities: (pid: string, ids: string[], also_plan_ids: string[] = []) =>
    post<{ removed: Record<string, number>; total: number }>(`${PB}/plans/${pid}/activities/delete`, { ids, also_plan_ids }),
  copyPlanActivities: (pid: string, body: { target_plan_ids: string[]; elevation_id?: string | null; mode: Mode }) =>
    post<CopyResult>(`${PB}/plans/${pid}/activities/copy`, body),

  /* #11 proforma budgets */
  budget: (pid: string, elevation_id?: string | null) => get<PlanBudget>(`${PB}/plans/${pid}/budget${qs({ elevation_id })}`),
  saveBudget: (pid: string, body: { elevation_id?: string | null; lines: BudgetLineInput[]; delete_ids?: string[]; apply_plan_ids?: string[] }) =>
    put<PlanBudget>(`${PB}/plans/${pid}/budget`, body),
  budgetFromActivities: (pid: string, elevation_id?: string | null) =>
    post<{ created: number }>(`${PB}/plans/${pid}/budget/from-activities`, { elevation_id }),
  copyBudget: (pid: string, body: { target_plan_ids: string[]; elevation_id?: string | null; mode: Mode }) =>
    post<CopyResult>(`${PB}/plans/${pid}/budget/copy`, body),
  updateWithContracts: (pid: string, body: { community_id: string; elevation_id?: string | null; commit: boolean }) =>
    post<UwcResult>(`${PB}/plans/${pid}/budget/update-with-contracts`, body),
  exportBudget: (pid: string, fmt: "csv" | "xlsx", elevation_id?: string | null) =>
    http.download(`${PB}/plans/${pid}/budget.${fmt}${qs({ elevation_id })}`),

  /* #79 template budgets */
  templates: () => get<Template[]>(`${PB}/templates`),
  createTemplate: (body: { name: string; description?: string | null }) => post<Template>(`${PB}/templates`, body),
  updateTemplate: (id: string, body: { name?: string; description?: string | null; is_active?: boolean }) =>
    patch<Template>(`${PB}/templates/${id}`, body),
  deleteTemplate: (id: string) => del(`${PB}/templates/${id}`),
  templateLines: (id: string) => get<TemplateView>(`${PB}/templates/${id}/lines`),
  saveTemplateLines: (id: string, body: { lines: BudgetLineInput[]; delete_ids?: string[] }) =>
    put<TemplateView>(`${PB}/templates/${id}/lines`, body),
  copyTemplate: (id: string, body: { plan_ids: string[]; elevation_code?: string | null; mode: Mode }) =>
    post<CopyResult>(`${PB}/templates/${id}/copy-to-plans`, body),
  templateFromPlan: (id: string, body: { plan_id: string; elevation_id?: string | null; mode: Mode }) =>
    post<{ created: number; updated: number; removed: number }>(`${PB}/templates/${id}/update-from-plan`, body),

  /* #12 compare */
  comparePlans: (community_id: string) => get<ComparePlan[]>(`${PB}/compare/plans${qs({ community_id })}`),
  compare: (f: { community_id: string; plan_id: string; elevation_id?: string | null; scope_id?: string | null; tax_pct?: number }) =>
    get<Compare>(`${PB}/compare${qs(f)}`),
  exportCompare: (fmt: "csv" | "xlsx", f: { community_id: string; plan_id: string; elevation_id?: string | null; scope_id?: string | null; tax_pct?: number }) =>
    http.download(`${PB}/compare.${fmt}${qs(f)}`),
};
