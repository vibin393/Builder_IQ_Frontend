// pkg_lotplus API client. Owned by the pkg_lotplus agent (screens 15, 56, 57, 58, 61).
import { http } from "@/lib/api";
import type {
  LpApprovalLog, LpApprovalResult, LpCandidate, LpFormatPreview, LpImportResult, LpIncentive, LpIncentiveInput,
  LpLot, LpLotExtFields, LpLotOptionInput, LpMemberKind, LpMembers, LpPaymentPrompt, LpPendingTask, LpProfile,
  LpSettings,
} from "@/types/pkg/pkg_lotplus";

const { get, post, patch, put, del, qs } = http;
const P = "/lotplus";
const C = (cid: string) => `${P}/communities/${cid}`;

export const lotplus = {
  /* #15 lot view */
  lot: (id: string) => get<LpLot>(`${P}/lots/${id}`),
  saveLot: (id: string, body: Partial<LpLotExtFields>) => put<LpLot>(`${P}/lots/${id}`, body),
  setAllowedPlans: (id: string, plan_ids: string[]) => put<LpLot>(`${P}/lots/${id}/allowed-plans`, { plan_ids }),
  setLotOptions: (id: string, options: LpLotOptionInput[]) => put<LpLot>(`${P}/lots/${id}/options`, { options }),

  /* #58 manage lots */
  lots: (cid: string) => get<LpLot[]>(`${C(cid)}/lots`),
  bulkPlans: (cid: string, body: { lot_ids: string[]; plan_ids: string[]; mode: "add" | "remove" | "replace" }) =>
    post<{ lots: number; changed: number }>(`${C(cid)}/allowed-plans`, body),
  bulkOption: (cid: string, body: { lot_ids: string[]; option_id: string; price?: number | null; remove?: boolean }) =>
    post<{ lots: number; changed: number }>(`${C(cid)}/lot-options`, body),
  exportLots: (cid: string, fmt: "csv" | "xlsx") => http.download(`${C(cid)}/lots/export.${fmt}`),
  importLots: (cid: string, file: File, opts: { dry_run?: boolean; create_missing?: boolean }) => {
    const form = new FormData();
    form.append("file", file);
    return http.upload<LpImportResult>(`${C(cid)}/lots/import${qs({ dry_run: opts.dry_run || undefined, create_missing: opts.create_missing || undefined })}`, form);
  },
  previewFormat: (cid: string, pattern: string) => post<LpFormatPreview>(`${C(cid)}/lot-number-format/preview`, { pattern }),
  applyFormat: (cid: string, pattern: string, rename_lots: boolean) =>
    post<{ applied: number; skipped_locked: number; renamed: boolean }>(`${C(cid)}/lot-number-format/apply`, { pattern, rename_lots }),

  /* #56 profile */
  profile: (cid: string) => get<LpProfile>(`${C(cid)}/profile`),
  saveProfile: (cid: string, body: Partial<LpProfile>) => put<LpProfile>(`${C(cid)}/profile`, body),

  /* #57 members */
  members: (cid: string) => get<LpMembers>(`${C(cid)}/members`),
  candidates: (cid: string, kind: LpMemberKind) => get<LpCandidate[]>(`${C(cid)}/member-candidates${qs({ kind })}`),
  addMember: (cid: string, body: { kind: LpMemberKind; ref_id: string; position?: string | null }) =>
    post<{ id: string }>(`${C(cid)}/members`, body),
  removeMember: (cid: string, mid: string) => del(`${C(cid)}/members/${mid}`),

  /* #61 settings */
  settings: (cid: string) => get<LpSettings>(`${C(cid)}/settings`),
  saveSettings: (cid: string, body: Partial<LpSettings>) => put<LpSettings>(`${C(cid)}/settings`, body),
  incentives: (community_id?: string) => get<LpIncentive[]>(`${P}/incentives${qs({ community_id })}`),
  createIncentive: (body: LpIncentiveInput) => post<LpIncentive>(`${P}/incentives`, body),
  patchIncentive: (id: string, body: Partial<LpIncentiveInput>) => patch<LpIncentive>(`${P}/incentives/${id}`, body),
  deleteIncentive: (id: string) => del(`${P}/incentives/${id}`),
  communityIncentives: (cid: string, base_price?: number) =>
    get<LpIncentive[]>(`${C(cid)}/incentives${qs({ base_price })}`),

  /* payment approval on task completion */
  paymentPrompt: (taskId: string) => get<LpPaymentPrompt>(`${P}/tasks/${taskId}/payment-prompt`),
  approvePayments: (taskId: string, body: { po_ids?: string[]; auto?: boolean }) =>
    post<LpApprovalResult>(`${P}/tasks/${taskId}/payment-approval`, body),
  paymentPending: (cid: string) => get<LpPendingTask[]>(`${C(cid)}/payment-pending`),
  paymentLog: (cid: string) => get<LpApprovalLog[]>(`${C(cid)}/payment-approvals`),
};
