// Estimate, catalog, budget, POs, bills, invoices, bids, financial reports — typed API client.
import { http } from "@/lib/api";
import type {
  BidBoardRow, BidPackageDetail, BillDetail, BillLineInput, BillPipeline, BillTab, BudgetPreview, BudgetView,
  CashFlowRow, CatalogCategory, CatalogItem, CatalogItemInput, ClientInvoiceDetail, ClientInvoicePatch, ClientInvoiceRow,
  ClientPaymentListRow, ClientView, CostType, CreditMemo, Deposit, EstimateDetail, EstLineInput, InboxDetail, InvoicingRow,
  JobStrip, PaymentsConfig, PODetail, POHeaderInput, POLineInput, PORow, PortalBid, ReportResult, ScheduleTaskOption,
  TaxGroup, TaxRate, VarianceCode, VendorCredit, WipRow, BudgetProjRow,
} from "@/types/pkg/pkg_finance";

const { get, post, patch, put, del, qs } = http;

export const fin = {
  /* prefs */
  getPref: <T,>(key: string, scope: "user" | "company" = "user") =>
    get<{ key: string; value: T | null }>(`/finance/prefs/${key}${qs({ scope })}`),
  setPref: <T,>(key: string, value: T, scope: "user" | "company" = "user") =>
    put<{ key: string; value: T }>(`/finance/prefs/${key}${qs({ scope })}`, { value }),

  /* catalog (EST-01) */
  categories: () => get<CatalogCategory[]>("/finance/catalog/categories"),
  createCategory: (name: string) => post<CatalogCategory>("/finance/catalog/categories", { name }),
  deleteCategory: (id: string) => del(`/finance/catalog/categories/${id}`),
  catalog: (f: { q?: string; category_id?: string; cost_code_id?: string; include_inactive?: boolean } = {}) =>
    get<CatalogItem[]>(`/finance/catalog/items${qs(f)}`),
  createCatalogItem: (body: CatalogItemInput) => post<CatalogItem>("/finance/catalog/items", body),
  updateCatalogItem: (id: string, body: CatalogItemInput) => patch<CatalogItem>(`/finance/catalog/items/${id}`, body),
  deleteCatalogItem: (id: string) => del(`/finance/catalog/items/${id}`),

  /* estimates (EST-02/03/04) */
  estimate: (id: string) => get<EstimateDetail>(`/finance/estimates/${id}`),
  addEstLine: (id: string, body: EstLineInput) => post<EstimateDetail>(`/finance/estimates/${id}/items`, body),
  updateEstLine: (itemId: string, body: EstLineInput) => patch<EstimateDetail>(`/finance/estimate-items/${itemId}`, body),
  deleteEstLine: (itemId: string) => del<EstimateDetail>(`/finance/estimate-items/${itemId}`),
  estFromCatalog: (id: string, catalog_item_ids: string[], quantity = 1, group_name?: string) =>
    post<EstimateDetail>(`/finance/estimates/${id}/items/from-catalog`, { catalog_item_ids, quantity, group_name }),
  estFromCostCodes: (id: string, cost_code_ids: string[], group_name?: string) =>
    post<EstimateDetail>(`/finance/estimates/${id}/items/from-cost-codes`, { cost_code_ids, group_name }),
  lockEstimate: (id: string) => post<EstimateDetail>(`/finance/estimates/${id}/lock`),
  unlockEstimate: (id: string) => post<EstimateDetail>(`/finance/estimates/${id}/unlock`),
  setProfitAndTax: (id: string, body: { markup_percent?: number; margin_percent?: number; tax_percent?: number; item_ids?: string[] }) =>
    post<EstimateDetail>(`/finance/estimates/${id}/set-profit-and-tax`, body),
  importEstimate: (id: string, file: File) => {
    const f = new FormData();
    f.append("file", file, file.name);
    return http.upload<EstimateDetail>(`/finance/estimates/${id}/import`, f);
  },
  exportEstimate: (id: string) => http.download(`/finance/estimates/${id}/export.csv`),
  importTemplate: () => http.download("/finance/estimate-import-template.csv"),
  budgetPreview: (id: string) => get<BudgetPreview>(`/finance/estimates/${id}/budget-preview`),
  sendToBudget: (id: string) => post<{ added: number; updated: number; view: BudgetView }>(`/finance/estimates/${id}/send-to-budget`),

  /* budget */
  budgetView: (jobId: string) => get<BudgetView>(`/finance/jobs/${jobId}/budget-view`),
  editBudgetLine: (jobId: string, lineId: string, body: { amount?: number; description?: string | null; vendor_id?: string | null }) =>
    patch<BudgetView>(`/finance/jobs/${jobId}/budget/lines/${lineId}`, body),
  addBudgetLine: (jobId: string, body: { cost_code_id: string; amount: string | number; description?: string; vendor_id?: string }) =>
    post(`/jobs/${jobId}/budget/lines`, body),
  removeBudgetLine: (jobId: string, lineId: string) => del(`/jobs/${jobId}/budget/lines/${lineId}`),

  /* schedule links (SCH-09) */
  scheduleTasks: (jobId: string) => get<ScheduleTaskOption[]>(`/finance/jobs/${jobId}/schedule-tasks`),

  /* POs (PO-01/02/03) */
  varianceCodes: () => get<VarianceCode[]>("/finance/variance-codes"),
  createVarianceCode: (code: string, name: string) => post<VarianceCode>("/finance/variance-codes", { code, name }),
  deleteVarianceCode: (id: string) => del(`/finance/variance-codes/${id}`),
  poRows: (f: { job_id?: string; variance_only?: boolean } = {}) => get<PORow[]>(`/finance/purchase-orders${qs(f)}`),
  createPO: (body: POHeaderInput & { job_id: string; vendor_id: string; lines?: POLineInput[] }) =>
    post<PODetail>("/finance/purchase-orders", body),
  po: (id: string) => get<PODetail>(`/finance/purchase-orders/${id}`),
  updatePO: (id: string, body: POHeaderInput) => patch<PODetail>(`/finance/purchase-orders/${id}`, body),
  setPOLines: (id: string, lines: POLineInput[]) => put<PODetail>(`/finance/purchase-orders/${id}/lines`, { lines }),
  poFromEstimate: (id: string, estimate_item_ids: string[]) =>
    post<PODetail>(`/finance/purchase-orders/${id}/lines/from-estimate`, { estimate_item_ids }),
  poFromCatalog: (id: string, catalog_item_ids: string[], quantity = 1) =>
    post<PODetail>(`/finance/purchase-orders/${id}/lines/from-catalog`, { catalog_item_ids, quantity }),

  /* bills (PO-04/05/06) */
  bills: (f: { tab?: BillTab; job_id?: string; vendor_id?: string } = {}) => get<BillPipeline>(`/finance/bills${qs(f)}`),
  setBillDefaultTab: (tab: BillTab) => put<{ default_tab: BillTab }>("/finance/bills/default-tab", { value: tab }),
  bill: (id: string) => get<BillDetail>(`/finance/bills/${id}`),
  createBill: (body: { job_id: string; vendor_id: string; purchase_order_id?: string | null; invoice_number?: string; title?: string;
    invoice_date?: string; due_date?: string; notes?: string; lines: BillLineInput[]; save_as_draft?: boolean }) =>
    post<BillDetail>("/finance/bills", body),
  updateBill: (id: string, body: { invoice_number?: string; title?: string | null; invoice_date?: string | null; due_date?: string | null;
    notes?: string | null; job_id?: string; vendor_id?: string; lines?: BillLineInput[] }) => patch<BillDetail>(`/finance/bills/${id}`, body),
  submitBill: (id: string) => post<BillDetail>(`/finance/bills/${id}/submit`),
  deleteBill: (id: string) => del(`/finance/bills/${id}`),
  bulkUploadBills: (files: File[], jobId: string, vendorId: string, onProgress?: (f: number) => void) => {
    const f = new FormData();
    f.append("job_id", jobId);
    f.append("vendor_id", vendorId);
    for (const file of files) f.append("files", file, file.name);
    return http.upload<{ created: number; ids: string[] }>("/finance/bills/bulk-upload", f, onProgress);
  },
  vendorCredits: (f: { job_id?: string; vendor_id?: string } = {}) => get<VendorCredit[]>(`/finance/vendor-credits${qs(f)}`),
  createVendorCredit: (body: { vendor_id: string; job_id: string; cost_code_id: string; amount: number; credit_date?: string; reason?: string; credit_number?: string }) =>
    post<VendorCredit>("/finance/vendor-credits", body),
  applyVendorCredit: (id: string, invoice_id: string) => post<VendorCredit>(`/finance/vendor-credits/${id}/apply`, { invoice_id }),
  voidVendorCredit: (id: string) => post<VendorCredit>(`/finance/vendor-credits/${id}/void`),

  /* cost inbox (CIN-01/02) */
  inboxItem: (id: string) => get<InboxDetail>(`/finance/cost-inbox/${id}`),
  updateInbox: (id: string, body: Partial<Pick<InboxDetail, "title" | "purchase_date" | "due_date" | "description" | "tags" | "job_id" | "vendor_id" | "cost_code_id" | "notes">>) =>
    patch<InboxDetail>(`/finance/cost-inbox/${id}`, body),
  setInboxLines: (id: string, lines: { description: string; cost_code_id?: string | null; cost_type?: CostType | null; quantity: number; unit?: string | null; unit_cost: number; is_sales_tax?: boolean }[]) =>
    put<InboxDetail>(`/finance/cost-inbox/${id}/lines`, { lines }),
  pushInboxToBill: (id: string) => post<InboxDetail>(`/finance/cost-inbox/${id}/push-to-bill`),

  /* client invoices (INV-*) */
  clientInvoices: (f: { job_id?: string; status?: string } = {}) =>
    get<{ rows: ClientInvoiceRow[]; strip: JobStrip | null }>(`/finance/client-invoices${qs(f)}`),
  clientInvoice: (id: string) => get<ClientInvoiceDetail>(`/finance/client-invoices/${id}`),
  clientPreview: (id: string) => get<ClientView>(`/finance/client-invoices/${id}/preview`),
  updateClientInvoice: (id: string, body: ClientInvoicePatch) => patch<ClientInvoiceDetail>(`/finance/client-invoices/${id}`, body),
  setDisplayDefault: (id: string) => post(`/finance/client-invoices/${id}/display-default`),
  adjustMarkup: (id: string, markup_percent: number) => post<ClientInvoiceDetail>(`/finance/client-invoices/${id}/adjust-markup`, { markup_percent }),
  createProgressInvoice: (body: { job_id: string; title?: string; basis: "budget" | "estimate"; estimate_id?: string; percent: number; markup_percent: number; due_date?: string }) =>
    post<ClientInvoiceDetail>("/finance/client-invoices/progress", body),
  progressContext: (id: string) => get<{ previously_billed: { cost_code_id: string | null; percent: number }[] }>(`/finance/client-invoices/${id}/progress-context`),
  setProgress: (id: string, lines: { line_id: string; progress_percent: number }[]) =>
    put<ClientInvoiceDetail>(`/finance/client-invoices/${id}/progress-lines`, { lines }),
  clientPayments: (f: { job_id?: string } = {}) => get<ClientPaymentListRow[]>(`/finance/client-payments${qs(f)}`),
  creditMemos: (f: { job_id?: string } = {}) => get<CreditMemo[]>(`/finance/credit-memos${qs(f)}`),
  createCreditMemo: (body: { job_id: string; title: string; amount: number; issue_date?: string; reason?: string }) => post<CreditMemo>("/finance/credit-memos", body),
  issueCreditMemo: (id: string) => post<CreditMemo>(`/finance/credit-memos/${id}/issue`),
  applyCreditMemo: (id: string, invoice_id: string) => post<CreditMemo>(`/finance/credit-memos/${id}/apply`, { invoice_id }),
  voidCreditMemo: (id: string) => post<CreditMemo>(`/finance/credit-memos/${id}/void`),
  deleteCreditMemo: (id: string) => del(`/finance/credit-memos/${id}`),
  deposits: (f: { job_id?: string } = {}) => get<Deposit[]>(`/finance/deposits${qs(f)}`),
  createDeposit: (body: { job_id: string; title: string; amount: number; due_date?: string; notes?: string }) => post<Deposit>("/finance/deposits", body),
  receiveDeposit: (id: string, body: { method: string; reference?: string; received_on?: string }) => post<Deposit>(`/finance/deposits/${id}/receive`, body),
  applyDeposit: (id: string, invoice_id: string) => post<Deposit>(`/finance/deposits/${id}/apply`, { invoice_id }),
  voidDeposit: (id: string) => post<Deposit>(`/finance/deposits/${id}/void`),

  /* taxes (INV-04) + online payments (EXT-01) */
  taxRates: () => get<TaxRate[]>("/finance/tax-rates"),
  createTaxRate: (name: string, rate_percent: number) => post<TaxRate>("/finance/tax-rates", { name, rate_percent }),
  updateTaxRate: (id: string, body: Partial<TaxRate>) => patch<TaxRate>(`/finance/tax-rates/${id}`, body),
  deleteTaxRate: (id: string) => del(`/finance/tax-rates/${id}`),
  taxGroups: () => get<TaxGroup[]>("/finance/tax-groups"),
  createTaxGroup: (body: { name: string; rate_ids: string[]; is_default?: boolean }) => post<TaxGroup>("/finance/tax-groups", body),
  updateTaxGroup: (id: string, body: { name?: string; rate_ids?: string[]; is_default?: boolean; is_active?: boolean }) => patch<TaxGroup>(`/finance/tax-groups/${id}`, body),
  deleteTaxGroup: (id: string) => del(`/finance/tax-groups/${id}`),
  jobFinanceSettings: (jobId: string) => get<{ job_id: string; default_tax_group_id: string | null; explicit: boolean }>(`/finance/jobs/${jobId}/finance-settings`),
  setJobFinanceSettings: (jobId: string, default_tax_group_id: string | null) =>
    put<{ default_tax_group_id: string | null }>(`/finance/jobs/${jobId}/finance-settings`, { default_tax_group_id }),
  paymentsConfig: () => get<PaymentsConfig>("/finance/payments/config"),

  /* homeowner */
  homeInvoices: () => get<{ online_payments_enabled: boolean; invoices: ClientView[] }>("/homeowner/fin/invoices"),
  homeCheckout: (id: string) => post<{ url: string }>(`/homeowner/fin/invoices/${id}/checkout`),

  /* bids (BID-01/02/03) */
  bidPackage: (id: string) => get<BidPackageDetail>(`/finance/bid-packages/${id}`),
  updateBidPackage: (id: string, body: Partial<Pick<BidPackageDetail, "name" | "scope" | "job_id" | "due_date" | "estimate" | "pricing_mode" | "allow_multiple_awards" | "reminder_days_before" | "schedule_task_id" | "is_template">>) =>
    patch<BidPackageDetail>(`/finance/bid-packages/${id}`, body),
  setBidLines: (id: string, lines: { description: string; cost_code_id?: string | null; cost_type?: CostType | null; quantity: number; unit?: string | null }[]) =>
    put<BidPackageDetail>(`/finance/bid-packages/${id}/lines`, { lines }),
  releaseBidPackage: (id: string) => post<BidPackageDetail>(`/finance/bid-packages/${id}/release`),
  closeBidding: (id: string) => post<BidPackageDetail>(`/finance/bid-packages/${id}/close`),
  reopenBidding: (id: string) => post<BidPackageDetail>(`/finance/bid-packages/${id}/reopen`),
  approveBid: (pkgId: string, bidId: string, job_id?: string | null) =>
    post<BidPackageDetail>(`/finance/bid-packages/${pkgId}/bids/${bidId}/approve`, job_id ? { job_id } : {}),
  sendBidReminders: () => post<{ reminded_packages: number }>("/finance/bid-packages/send-reminders"),
  bidTemplates: () => get<{ id: string; package_number: string; name: string; pricing_mode: string }[]>("/finance/bid-templates"),
  bidFromTemplate: (body: { template_id: string; name?: string; job_id?: string; due_date?: string }) =>
    post<BidPackageDetail>("/finance/bid-packages/from-template", body),
  bidBoard: () => get<BidBoardRow[]>("/finance/bid-packages-board"),

  /* trade portal (BID-01, POR-06) */
  portalBids: () => get<PortalBid[]>("/portal/fin/bids"),
  portalSubmitBid: (id: string, body: { amount?: number; line_prices?: { line_id: string; unit_cost: number }[]; notes?: string }) =>
    post<PortalBid>(`/portal/fin/bids/${id}/submit`, body),
  portalDeclineBid: (id: string, reason?: string) => post<PortalBid>(`/portal/fin/bids/${id}/decline`, { reason }),
  portalBidFiles: (id: string, files: File[]) => {
    const f = new FormData();
    for (const file of files) f.append("files", file, file.name);
    return http.upload<PortalBid>(`/portal/fin/bids/${id}/files`, f);
  },
  portalPO: (id: string) => get<PODetail>(`/portal/fin/purchase-orders/${id}`),
  portalSubmitBill: (id: string, body: { invoice_number: string; invoice_date?: string; notes?: string; lines: { purchase_order_line_id?: string; description?: string; amount: number }[] }) =>
    post<PODetail>(`/portal/fin/purchase-orders/${id}/bills`, body),
  portalBillFiles: (billId: string, files: File[], kind: "invoice" | "lien_waiver") => {
    const f = new FormData();
    f.append("kind", kind);
    for (const file of files) f.append("files", file, file.name);
    return http.upload(`/portal/fin/bills/${billId}/files`, f);
  },
  portalCompletePO: (id: string) => post<PODetail>(`/portal/fin/purchase-orders/${id}/complete`),
  portalOpenFile: (docId: string) => http.openInTab(`/portal/fin/files/${docId}`),

  /* reports (RPT-01..04) */
  wip: (f: { job_id?: string; status?: string } = {}) => get<ReportResult<WipRow>>(`/reports/wip${qs(f)}`),
  cashFlow: (f: { start?: string; end?: string; interval?: "week" | "month"; job_id?: string } = {}) =>
    get<ReportResult<CashFlowRow> & { start: string; end: string; interval: string }>(`/reports/cash-flow${qs(f)}`),
  invoicing: (f: { job_id?: string; status?: string; start?: string; end?: string } = {}) => get<ReportResult<InvoicingRow>>(`/reports/invoicing${qs(f)}`),
  budgetVsProjected: (f: { job_id?: string; status?: string } = {}) => get<ReportResult<BudgetProjRow>>(`/reports/budget-vs-projected${qs(f)}`),
};
