// pkg_salesdesk — typed API client for the sales desk (P6). Owned by the pkg_salesdesk agent.
import { http } from "@/lib/api";
import type {
  BuyerList, BuyerRow, ConvertInput, CostPlus, CostPlusInput, FollowUpStats, LoanOfficer, LoanProgram, LotScope,
  MortgageCompany, Nso, NsoCostLine, NsoInput, NsoList, NsoLotRow, OptionPlanRow, OptionPriceRow, OptionRelation,
  PlanLot, PriceLotsResult, PricePlans, ProspectType, SalesInfo, SdCommunity, SdLead, SdOption, SpecConversion,
  SpecList, SpecRow, TodoRow, ValidateResult,
} from "@/types/pkg/pkg_salesdesk";

const { get, post, patch, put, del, qs } = http;
const S = "/sales-desk";
const C = (cid: string) => `${S}/communities/${cid}`;

export const salesdesk = {
  communities: () => get<SdCommunity[]>(`${S}/communities`),

  /* price plans */
  pricePlans: (cid: string, scope: LotScope = "all") => get<PricePlans>(`${C(cid)}/price-plans${qs({ scope })}`),
  planLots: (cid: string, pid: string, scope: LotScope = "all") =>
    get<PlanLot[]>(`${C(cid)}/price-plans/${pid}/lots${qs({ scope })}`),
  setDefault: (cid: string, pid: string, price: number, reason?: string) =>
    put<{ current_default: number }>(`${C(cid)}/price-plans/${pid}/default`, { price, reason }),
  priceLots: (cid: string, pid: string, body: { price?: number | null; scope: LotScope; lot_ids?: string[]; include_contracted?: boolean }) =>
    post<PriceLotsResult>(`${C(cid)}/price-plans/${pid}/price-lots`, body),
  costPlus: (cid: string, body: CostPlusInput) => post<CostPlus>(`${C(cid)}/price-plans/cost-plus`, body),
  preTax: (total: number, tax_pct: number) =>
    get<{ base_price: number }>(`${S}/pre-tax-price${qs({ total, tax_pct })}`),

  /* price options */
  optionPlans: (cid: string) => get<OptionPlanRow[]>(`${C(cid)}/price-options/plans`),
  optionPrices: (cid: string, plan_id?: string | null) =>
    get<OptionPriceRow[]>(`${C(cid)}/price-options${qs({ plan_id: plan_id ?? undefined })}`),
  setOptionPrices: (cid: string, plan_id: string | null, prices: { option_id: string; price: number | null }[]) =>
    put<{ set: number; cleared: number }>(`${C(cid)}/price-options`, { plan_id, prices }),
  options: () => get<SdOption[]>(`${S}/options`),
  relations: (option_id?: string) => get<OptionRelation[]>(`${S}/option-relations${qs({ option_id })}`),
  addRelation: (body: { option_id: string; related_option_id: string; kind: "requires" | "excludes"; note?: string }) =>
    post<OptionRelation>(`${S}/option-relations`, body),
  deleteRelation: (id: string) => del(`${S}/option-relations/${id}`),
  validate: (body: { option_ids: string[]; job_id?: string; community_id?: string; plan_id?: string | null }) =>
    post<ValidateResult>(`${S}/options/validate`, body),

  /* SPECs */
  specs: (tab: string, community_id?: string) => get<SpecList>(`${S}/specs${qs({ tab, community_id })}`),
  specCandidates: (community_id: string) => get<PlanLot[]>(`${S}/spec-candidates${qs({ community_id })}`),
  createSpec: (body: { job_id?: string; lot_id?: string; base_price?: number | null; notes?: string; accept?: boolean }) =>
    post<SpecRow>(`${S}/specs`, body),
  patchSpec: (id: string, body: { base_price?: number | null; notes?: string | null; accepted_on?: string | null }) =>
    patch<SpecRow>(`${S}/specs/${id}`, body),
  acceptSpec: (id: string) => post<SpecRow>(`${S}/specs/${id}/accept`, {}),
  terminateSpec: (id: string, reason: string) => post<SpecRow>(`${S}/specs/${id}/terminate`, { reason }),
  convertSpec: (id: string, body: ConvertInput) =>
    post<{ contract_id: string; total_price: number }>(`${S}/specs/${id}/convert`, body),
  conversions: (community_id?: string) => get<SpecConversion[]>(`${S}/spec-conversions${qs({ community_id })}`),

  /* buyers */
  buyers: (tab: string, community_id?: string, q?: string) => get<BuyerList>(`${S}/buyers${qs({ tab, community_id, q })}`),
  patchBuyer: (contract_id: string, body: { projected_settlement_on?: string | null; settled_on?: string | null }) =>
    patch<BuyerRow>(`${S}/buyers/${contract_id}`, body),
  terminateBuyer: (contract_id: string, reason: string) =>
    post<BuyerRow>(`${S}/buyers/${contract_id}/terminate`, { reason }),
  settleBuyer: (contract_id: string, on?: string) => post<BuyerRow>(`${S}/buyers/${contract_id}/settle`, { on }),

  /* NSOs */
  nsos: (f: { status?: string; community_id?: string; q?: string; job_id?: string } = {}) => get<NsoList>(`${S}/nsos${qs(f)}`),
  nso: (id: string) => get<Nso>(`${S}/nsos/${id}`),
  createNso: (body: NsoInput) => post<Nso>(`${S}/nsos`, body),
  patchNso: (id: string, body: Partial<Pick<Nso, "category" | "requested_description" | "quoted_description" | "price" | "markup_pct" | "needed_by">>) =>
    patch<Nso>(`${S}/nsos/${id}`, body),
  deleteNso: (id: string) => del(`${S}/nsos/${id}`),
  transition: (id: string, to: string, note?: string) => post<Nso>(`${S}/nsos/${id}/transition`, { to, note }),
  costLines: (id: string, lines: NsoCostLine[], markup_pct: number | null, apply_price: boolean) =>
    put<Nso>(`${S}/nsos/${id}/cost-lines`, { lines, markup_pct, apply_price }),
  nsoEstimates: (id: string) => get<{ id: string; title: string; status: string }[]>(`${S}/nsos/${id}/estimates`),
  linkEstimate: (id: string, estimate_id: string | null) => post<Nso>(`${S}/nsos/${id}/estimate`, { estimate_id }),
  promote: (id: string, body: { code: string; name?: string; community_price?: boolean }) =>
    post<{ option_id: string; code: string }>(`${S}/nsos/${id}/promote`, body),
  nsoLotMatrix: (community_id: string) => get<NsoLotRow[]>(`${S}/nso-lot-matrix${qs({ community_id })}`),

  /* lenders */
  companies: (archived = false) => get<MortgageCompany[]>(`${S}/mortgage-companies${qs({ archived })}`),
  createCompany: (body: Partial<MortgageCompany> & { name: string }) => post<MortgageCompany>(`${S}/mortgage-companies`, body),
  patchCompany: (id: string, body: Partial<MortgageCompany>) => patch<MortgageCompany>(`${S}/mortgage-companies/${id}`, body),
  deleteCompany: (id: string) => del(`${S}/mortgage-companies/${id}`),
  createOfficer: (body: Partial<LoanOfficer> & { company_id: string; name: string }) => post<LoanOfficer>(`${S}/loan-officers`, body),
  deleteOfficer: (id: string) => del(`${S}/loan-officers/${id}`),
  programs: (company_id?: string) => get<LoanProgram[]>(`${S}/loan-programs${qs({ company_id })}`),
  createProgram: (body: Partial<LoanProgram> & { name: string }) => post<LoanProgram>(`${S}/loan-programs`, body),
  deleteProgram: (id: string) => del(`${S}/loan-programs/${id}`),

  /* prospects */
  types: () => get<ProspectType[]>(`${S}/prospect-types`),
  createType: (body: { code: string; label: string; description?: string; color?: string }) =>
    post<ProspectType>(`${S}/prospect-types`, body),
  patchType: (id: string, body: Partial<ProspectType>) => patch<ProspectType>(`${S}/prospect-types/${id}`, body),
  deleteType: (id: string) => del(`${S}/prospect-types/${id}`),
  leads: (f: { type_code?: string; community_id?: string; q?: string } = {}) => get<SdLead[]>(`${S}/leads${qs(f)}`),
  salesInfo: (lead_id: string) => get<SalesInfo>(`${S}/leads/${lead_id}/sales-info`),
  putSalesInfo: (lead_id: string, body: Partial<SalesInfo>) => put<SalesInfo>(`${S}/leads/${lead_id}/sales-info`, body),

  /* follow-up */
  followUpStats: (f: { start?: string; end?: string; rep_id?: string; origin?: string; community_id?: string }) =>
    get<FollowUpStats>(`${S}/follow-up-stats${qs(f)}`),
  todo: (f: { start?: string; end?: string; rep_id?: string; include_dismissed?: boolean }) => get<TodoRow[]>(`${S}/todo${qs(f)}`),
  dismiss: (id: string, undo = false, origin?: string) =>
    post<{ dismissed: boolean }>(`${S}/activities/${id}/dismiss`, { undo, origin }),
};
