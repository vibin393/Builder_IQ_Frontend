// pkg_contracts — typed API client (P5 trade contracts, PO generation, accounting export). Owned by the pkg_contracts agent.
import { http } from "@/lib/api";
import type {
  AcctSettings, ActivityList, ActivityPackage, CommunitySettings, Compare, Contract, ContractInput, ContractPrice,
  ContractStatus, Draw, ExportBatch, ExportInput, ExportPreview, Generation, Lookups, PORow, POKind, SeedResult,
  TradeListRow, Uom, VarianceLog, WizardResult,
} from "@/types/pkg/pkg_contracts";

const { get, post, patch, put, del, qs } = http;
const TC = "/contracts/trade-contracts";

export const contracts = {
  lookups: (community_id?: string) => get<Lookups>(`/contracts/lookups${qs({ community_id })}`),

  /* setup */
  uoms: () => get<Uom[]>("/contracts/uoms"),
  createUom: (body: { code: string; name: string }) => post<Uom>("/contracts/uoms", body),
  updateUom: (id: string, body: Partial<Uom>) => patch<Uom>(`/contracts/uoms/${id}`, body),
  deleteUom: (id: string) => del(`/contracts/uoms/${id}`),
  packages: () => get<ActivityPackage[]>("/contracts/activity-packages"),
  createPackage: (body: { number: string; name: string; description?: string; draws?: Draw[] }) =>
    post<ActivityPackage>("/contracts/activity-packages", body),
  updatePackage: (id: string, body: Partial<{ number: string; name: string; description: string; draws: Draw[]; is_active: boolean }>) =>
    patch<ActivityPackage>(`/contracts/activity-packages/${id}`, body),
  deletePackage: (id: string) => del(`/contracts/activity-packages/${id}`),
  settings: (cid: string) => get<CommunitySettings>(`/contracts/communities/${cid}/settings`),
  saveSettings: (cid: string, body: { po_prefix?: string | null; use_package_retention?: boolean }) =>
    put<CommunitySettings>(`/contracts/communities/${cid}/settings`, body),

  /* contracts */
  list: (f: { community_id?: string; vendor_id?: string; status?: string; kind?: string } = {}) => get<Contract[]>(`${TC}${qs(f)}`),
  get: (id: string) => get<Contract>(`${TC}/${id}`),
  create: (body: ContractInput) => post<Contract>(TC, body),
  update: (id: string, body: Partial<ContractInput>) => patch<Contract>(`${TC}/${id}`, body),
  remove: (id: string) => del(`${TC}/${id}`),
  savePrices: (id: string, prices: Partial<ContractPrice>[]) => put<Contract>(`${TC}/${id}/prices`, { prices }),
  setStatus: (id: string, status: Exclude<ContractStatus, "terminated">) => post<Contract>(`${TC}/${id}/status`, { status }),
  terminate: (id: string, reason: string, effective?: string) => post<Contract>(`${TC}/${id}/terminate`, { reason, effective }),
  compare: (ids: string[]) => get<Compare>(`${TC}/compare${qs({ ids: ids.join(",") })}`),
  tradeList: (community_id: string) => get<TradeListRow[]>(`${TC}/trade-list${qs({ community_id })}`),
  seedFromBudget: (body: { community_id: string; scope_ids?: string[]; vendor_map?: Record<string, string>; status?: "draft" | "accepted"; effective_on?: string; dry_run?: boolean }) =>
    post<SeedResult>(`${TC}/seed-from-budget`, body),
  fromBid: (bid_id: string, community_id?: string) => post<Contract>(`${TC}/from-bid`, { bid_id, community_id }),
  exportPricing: (id: string, fmt: "xlsx" | "csv") => http.download(`${TC}/${id}/pricing.${fmt}`),
  importPricing: (id: string, file: File, replace = false) => {
    const form = new FormData();
    form.append("file", file);
    return http.upload<{ rows: number; created: number; updated: number; total_prices: number }>(`${TC}/${id}/pricing/import${qs({ replace })}`, form);
  },
  wizardPreview: (id: string) => get<WizardResult>(`${TC}/${id}/update-wizard`),
  wizardCommit: (id: string, body: { reprice_pos: boolean; update_budget: boolean }) => post<WizardResult>(`${TC}/${id}/update-wizard`, body),

  /* lot / job */
  activityList: (jobOrLotId: string) => get<ActivityList>(`/contracts/activity-list/${jobOrLotId}`),
  generatePOs: (jobId: string, commit: boolean) => post<Generation>(`/contracts/jobs/${jobId}/generate-pos`, { commit }),
  varianceLog: (jobOrLotId: string) => get<VarianceLog>(`/contracts/variance-log/${jobOrLotId}`),

  /* purchase orders */
  purchaseOrders: (f: { community_id?: string; lot_id?: string; job_id?: string; vendor_id?: string; contract_id?: string; kind?: string; status?: string; viewed?: boolean } = {}) =>
    get<PORow[]>(`/contracts/purchase-orders${qs(f)}`),
  setPOMeta: (id: string, body: { kind?: POKind; lot_id?: string | null; contract_id?: string | null }) =>
    patch<{ id: string; kind: POKind }>(`/contracts/purchase-orders/${id}/meta`, body),
  markViewed: (id: string) => post<{ id: string; viewed_at: string | null }>(`/contracts/purchase-orders/${id}/viewed`),

  /* accounting export */
  acctSettings: () => get<AcctSettings>("/contracts/accounting/settings"),
  saveAcctSettings: (body: Partial<Omit<AcctSettings, "formats" | "groupings">>) => put<AcctSettings>("/contracts/accounting/settings", body),
  candidates: (f: { community_id?: string; lot_ids?: string; vendor_ids?: string; include_exported?: boolean }) =>
    get<PORow[]>(`/contracts/accounting/po-candidates${qs(f)}`),
  previewExport: (body: ExportInput) => post<ExportPreview>("/contracts/accounting/po-exports/preview", body),
  createExport: (body: ExportInput) => post<ExportBatch>("/contracts/accounting/po-exports", body),
  exports: () => get<ExportBatch[]>("/contracts/accounting/po-exports"),
  downloadExport: (id: string) => http.download(`/contracts/accounting/po-exports/${id}/download`),
  voidExport: (id: string, reason: string) => post<ExportBatch>(`/contracts/accounting/po-exports/${id}/void`, { reason }),
};
