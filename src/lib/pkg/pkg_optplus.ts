// pkg_optplus API client. Owned by the pkg_optplus agent.
import { http } from "@/lib/api";
import type {
  OpAttribute, OpCategory, OpCheck, OpJobRules, OpOptionExtras, OpOptionMeta, OpOverride, OpPicker, OpPlanCodes,
  OpRelation, OpRoom, OpViolation, OptionStatus,
} from "@/types/pkg/pkg_optplus";

const { get, post, patch, put, del, qs } = http;
const P = "/optplus";

export const optplus = {
  /* categories (77) */
  categories: () => get<OpCategory[]>(`${P}/categories`),
  createCategory: (body: { name: string; maps_to?: string; description?: string | null; sort_order?: number }) =>
    post<OpCategory>(`${P}/categories`, body),
  updateCategory: (id: string, body: Partial<Pick<OpCategory, "name" | "maps_to" | "description" | "sort_order" | "is_active">>) =>
    patch<OpCategory>(`${P}/categories/${id}`, body),
  deleteCategory: (id: string) => del(`${P}/categories/${id}`),

  /* options (77) */
  meta: () => get<OpOptionMeta[]>(`${P}/options/meta`),
  extras: (id: string) => get<OpOptionExtras>(`${P}/options/${id}/extras`),
  setCategory: (id: string, category_id: string) => put<{ category_id: string }>(`${P}/options/${id}/category`, { category_id }),
  setAttributes: (id: string, items: OpAttribute[]) => put<OpAttribute[]>(`${P}/options/${id}/attributes`, { items }),
  setRooms: (id: string, room_ids: string[]) => put<{ room_ids: string[] }>(`${P}/options/${id}/rooms`, { room_ids }),
  bulkStatus: (body: { option_ids: string[]; status: OptionStatus; scope: "company" | "plan" | "community"; plan_id?: string; community_id?: string }) =>
    post<{ updated: number }>(`${P}/options/bulk-status`, body),

  /* rooms (78) */
  rooms: () => get<OpRoom[]>(`${P}/rooms`),
  createRoom: (body: { name: string; code?: string | null; description?: string | null; sort_order?: number }) =>
    post<OpRoom>(`${P}/rooms`, body),
  updateRoom: (id: string, body: Partial<Pick<OpRoom, "name" | "code" | "description" | "sort_order" | "is_active">>) =>
    patch<OpRoom>(`${P}/rooms/${id}`, body),
  deleteRoom: (id: string) => del(`${P}/rooms/${id}`),
  planRooms: (planId: string) => get<OpRoom[]>(`${P}/plans/${planId}/rooms`),
  setPlanRooms: (planId: string, room_ids: string[]) => put<OpRoom[]>(`${P}/plans/${planId}/rooms`, { room_ids }),

  /* plan option codes (74) */
  planCodes: (planId: string, community_id?: string) => get<OpPlanCodes>(`${P}/plans/${planId}/option-codes${qs({ community_id })}`),

  /* jobs: picker + rules (74/78) */
  picker: (jobId: string) => get<OpPicker>(`${P}/jobs/${jobId}/option-picker`),
  check: (jobId: string, option_ids: string[], selection_id?: string) =>
    post<OpCheck>(`${P}/jobs/${jobId}/rules/check`, { option_ids, selection_id }),
  jobRules: (jobId: string) => get<OpJobRules>(`${P}/jobs/${jobId}/rules`),
  addMany: (jobId: string, items: { option_id: string; quantity?: number; room_id?: string | null }[], override_reason?: string) =>
    post<{ created: { id: string; option_id: string }[]; overridden: number }>(`${P}/jobs/${jobId}/selections`, { items, override_reason }),
  /** Confirm a selection (cascade), with an audited rule override when a reason is given. */
  confirm: (jobId: string, selectionId: string, override_reason?: string) =>
    post<{ selection_id: string; price_delta: string }>(`/jobs/${jobId}/selections/${selectionId}/confirm${qs({ override_reason })}`, {}),
  overrides: (job_id?: string) => get<OpOverride[]>(`${P}/rule-overrides${qs({ job_id })}`),
};

/** Client-side mirror of the server rule check: violations among `selected` that involve `focus`. */
export function localViolations(selected: string[], focus: string[], relations: OpRelation[], label: (id: string) => string): OpViolation[] {
  const sel = new Set(selected);
  const f = new Set(focus);
  const out: OpViolation[] = [];
  const seen = new Set<string>();
  for (const r of relations) {
    const a = r.option_id;
    const b = r.related_option_id;
    if (!(f.has(a) || f.has(b))) continue;
    if (r.kind === "requires" && sel.has(a) && !sel.has(b)) {
      out.push({ kind: "requires", option_id: a, related_option_id: b, option: label(a), related_option: label(b), message: `${label(a)} requires ${label(b)}.` });
    } else if (r.kind === "excludes" && sel.has(a) && sel.has(b)) {
      const k = [a, b].sort().join("|");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ kind: "excludes", option_id: a, related_option_id: b, option: label(a), related_option: label(b), message: `${label(a)} cannot be combined with ${label(b)}.` });
    }
  }
  return out;
}

export const STATUS_LABEL: Record<OptionStatus, string> = { active: "Active", inactive: "Inactive", archived: "Archived" };
