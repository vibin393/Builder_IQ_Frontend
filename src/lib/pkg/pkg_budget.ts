// pkg_budget — typed API client. Owned by the pkg_budget agent.
import { http } from "@/lib/api";
import type {
  BidScope, Bids, BudgetCommunityRow, BudgetSettings, Construction, FeeInput, Fees, ImportResult, LineInput,
  LotBudget, LotMix, LotRowPatch, MixSummary, PlotInput, PriceInput, ProjectBudget, QuoteInput, Scope,
} from "@/types/pkg/pkg_budget";

const { get, post, patch, put, del } = http;
const C = (cid: string) => `/budget/communities/${cid}`;

function uploadXlsx<T>(path: string, file: File, onProgress?: (f: number) => void) {
  const form = new FormData();
  form.append("file", file);
  return http.upload<T>(path, form, onProgress);
}

export const budget = {
  communities: () => get<BudgetCommunityRow[]>("/budget/communities"),

  /* P1 lot mix */
  lotMix: (cid: string) => get<LotMix>(`${C(cid)}/lot-mix`),
  saveLotRows: (cid: string, rows: LotRowPatch[]) => put<LotMix>(`${C(cid)}/lot-mix`, { rows }),
  plot: (cid: string, body: PlotInput) => post<{ updated: number }>(`${C(cid)}/lot-mix/plot`, body),
  mixSummary: (cid: string) => get<MixSummary>(`${C(cid)}/lot-mix/summary`),
  importLotMix: (cid: string, file: File) =>
    uploadXlsx<{ rows: number; lots_created: number; lots_updated: number; phases_created: number }>(`${C(cid)}/lot-mix/import`, file),

  /* P2 bids & selection */
  bids: (cid: string) => get<Bids>(`${C(cid)}/bids`),
  createQuote: (cid: string, body: QuoteInput) => post<{ id: string }>(`${C(cid)}/quotes`, body),
  updateQuote: (qid: string, body: Partial<QuoteInput>) => patch<{ id: string }>(`/budget/quotes/${qid}`, body),
  putPrices: (qid: string, prices: PriceInput[]) => put<{ id: string }>(`/budget/quotes/${qid}/prices`, { prices }),
  deleteQuote: (qid: string) => del(`/budget/quotes/${qid}`),
  select: (cid: string, scopeId: string, quote_id: string | null, notes?: string | null) =>
    put<{ scope_total: number; construction_total: number; project_total: number }>(
      `${C(cid)}/selections/${scopeId}`, notes === undefined ? { quote_id } : { quote_id, notes }),
  scopes: () => get<Scope[]>("/budget/scopes"),
  createScope: (body: Omit<Scope, "id" | "cost_code_id" | "sort_order"> & { sort_order?: number }) => post<Scope>("/budget/scopes", body),

  /* construction budget */
  construction: (cid: string) => get<Construction>(`${C(cid)}/construction`),
  lotBudget: (cid: string, lotId: string) => get<LotBudget>(`${C(cid)}/lots/${lotId}`),
  lotAdds: (cid: string) => get<{ id: string; lot_id: string; lot_number: string; code: string | null; label: string; amount: number }[]>(`${C(cid)}/lot-adds`),
  createLotAdd: (cid: string, body: { lot_id: string; label: string; code?: string; amount: number }) => post<{ id: string }>(`${C(cid)}/lot-adds`, body),
  deleteLotAdd: (id: string) => del(`/budget/lot-adds/${id}`),
  settings: (cid: string) => get<BudgetSettings>(`${C(cid)}/settings`),
  saveSettings: (cid: string, body: Partial<Omit<BudgetSettings, "fee_inputs">>) => put<BudgetSettings>(`${C(cid)}/settings`, body),

  /* fees */
  fees: (cid: string) => get<Fees>(`${C(cid)}/fees`),
  createFee: (cid: string, body: FeeInput) => post<{ id: string }>(`${C(cid)}/fee-items`, body),
  updateFee: (id: string, body: Partial<FeeInput>) => patch<{ id: string }>(`/budget/fee-items/${id}`, body),
  deleteFee: (id: string) => del(`/budget/fee-items/${id}`),

  /* project budget */
  projectBudget: (cid: string) => get<ProjectBudget>(`${C(cid)}/project-budget`),
  createLine: (cid: string, body: LineInput) => post<{ id: string }>(`${C(cid)}/budget-lines`, body),
  updateLine: (id: string, body: Partial<LineInput>) => patch<{ id: string }>(`/budget/budget-lines/${id}`, body),
  deleteLine: (id: string) => del(`/budget/budget-lines/${id}`),

  importWorkbook: (cid: string, file: File) => uploadXlsx<ImportResult>(`${C(cid)}/import`, file),
};

export type { BidScope };
