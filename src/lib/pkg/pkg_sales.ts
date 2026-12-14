// Sales: leads, activities, proposals — typed API client for pkg_sales, built on the
// shared transport (`http` from @/lib/api).
import { http } from "@/lib/api";
import type { LeadDetail, LeadProposal, ProposalItem, ProposalTemplate } from "@/types/api";
import type {
  ActivityInput,
  ActivityRow,
  ActivityTemplate,
  ActivityTemplateItem,
  ClientContact,
  ContactInput,
  CreateJobResult,
  FormField,
  ImportField,
  ImportResult,
  JobContactLink,
  LeadActivityType,
  LeadGridQuery,
  LeadGridRow,
  LeadReports,
  ProposalColumn,
  ProposalExtras,
  ProposalItemExtras,
  PublicForm,
  PublicProposal,
  SalesSettings,
  WebForm,
} from "@/types/pkg/pkg_sales";

/** A core proposal with this package's fields. */
export type SalesProposal = LeadProposal & ProposalExtras & { items: (ProposalItem & ProposalItemExtras)[] };
export type SalesTemplate = ProposalTemplate & { total_cost: string; markup_amount: string };
/** A lead detail with this package's fields. */
export type SalesLead = Omit<LeadDetail, "status"> & {
  status: LeadDetail["status"] | "on_hold" | "no_opportunity";
  title: string | null;
  display_title: string;
  state: string | null;
  opp_street: string | null;
  opp_city: string | null;
  opp_state: string | null;
  opp_zip: string | null;
  contact_id: string | null;
  external_ref: string | null;
  salesperson_ids: string[] | null;
  sold_on: string | null;
  job_id: string | null;
  created_at: string | null;
};

export const salesSettingsApi = {
  get: () => http.get<SalesSettings>("/sales/settings"),
  update: (body: Partial<SalesSettings>) => http.put<SalesSettings>("/sales/settings", body),
};

export const activityTypesApi = {
  list: (includeInactive = true) =>
    http.get<LeadActivityType[]>(`/lead-activity-types${http.qs({ include_inactive: includeInactive })}`),
  create: (body: { name: string; icon?: string; color?: string; kind?: string }) =>
    http.post<LeadActivityType>("/lead-activity-types", body),
  update: (id: string, body: Partial<LeadActivityType>) => http.patch<LeadActivityType>(`/lead-activity-types/${id}`, body),
  remove: (id: string) => http.del(`/lead-activity-types/${id}`),
};

export const leadActivitiesApi = {
  list: (q: {
    lead_id?: string;
    start?: string;
    end?: string;
    assigned_to_id?: string;
    completed?: boolean;
    activity_type_id?: string;
    include_system?: boolean;
  } = {}) => http.get<ActivityRow[]>(`/lead-activities${http.qs(q)}`),
  create: (body: ActivityInput) => http.post<ActivityRow>("/lead-activities", body),
  update: (id: string, body: Partial<Omit<ActivityInput, "lead_id" | "is_completed">>) =>
    http.patch<ActivityRow>(`/lead-activities/${id}`, body),
  complete: (id: string, note?: string) => http.post<ActivityRow>(`/lead-activities/${id}/complete`, { note }),
  remove: (id: string) => http.del(`/lead-activities/${id}`),
};

export const activityTemplatesApi = {
  list: () => http.get<ActivityTemplate[]>("/lead-activity-templates"),
  create: (body: { name: string; description?: string | null; items: Omit<ActivityTemplateItem, "id" | "sort_order">[] }) =>
    http.post<ActivityTemplate>("/lead-activity-templates", body),
  update: (id: string, body: { name?: string; description?: string | null; items?: Omit<ActivityTemplateItem, "id" | "sort_order">[] }) =>
    http.patch<ActivityTemplate>(`/lead-activity-templates/${id}`, body),
  remove: (id: string) => http.del(`/lead-activity-templates/${id}`),
  apply: (id: string, body: { lead_id: string; start_on?: string; assigned_to_id?: string | null }) =>
    http.post<{ created: number; activities: ActivityRow[] }>(`/lead-activity-templates/${id}/apply`, body),
};

export const contactsApi = {
  list: (search?: string) => http.get<ClientContact[]>(`/client-contacts${http.qs({ search })}`),
  get: (id: string) => http.get<ClientContact>(`/client-contacts/${id}`),
  create: (body: ContactInput) => http.post<ClientContact>("/client-contacts", body),
  update: (id: string, body: Partial<ContactInput>) => http.patch<ClientContact>(`/client-contacts/${id}`, body),
  remove: (id: string) => http.del(`/client-contacts/${id}`),
  linkToLead: (leadId: string, contactId: string, copyDetails = true) =>
    http.post<SalesLead>(`/leads/${leadId}/contact`, { contact_id: contactId, copy_details: copyDetails }),
  fromLead: (leadId: string) => http.post<ClientContact>(`/leads/${leadId}/contact/from-lead`),
  forJob: (jobId: string) => http.get<JobContactLink[]>(`/jobs/${jobId}/contacts`),
  addToJob: (jobId: string, contactId: string, role = "Client") =>
    http.post<JobContactLink[]>(`/jobs/${jobId}/contacts`, { contact_id: contactId, role }),
  removeFromJob: (jobId: string, linkId: string) => http.del(`/jobs/${jobId}/contacts/${linkId}`),
};

export const salesLeadsApi = {
  get: (id: string) => http.get<SalesLead>(`/leads/${id}`),
  grid: (q: LeadGridQuery = {}) => http.get<LeadGridRow[]>(`/leads/grid${http.qs({ ...q })}`),
  tags: () => http.get<string[]>("/leads/tags"),
  setTags: (id: string, tags: string[]) => http.put<SalesLead>(`/leads/${id}/tags`, { tags }),
  setSalespeople: (id: string, ids: string[]) => http.put<SalesLead>(`/leads/${id}/salespeople`, { salesperson_ids: ids }),
  importCsv: (body: {
    csv_text: string;
    mapping: Record<string, ImportField | "">;
    dry_run: boolean;
    on_duplicate?: "skip" | "import";
    default_source?: string;
  }) => http.post<ImportResult>("/leads/import", body),
  createJob: (
    id: string,
    body: { name?: string; job_type_id?: string | null; street?: string; city?: string; state?: string; zip?: string; use_proposal_amount?: boolean; proposal_id?: string },
  ) => http.post<CreateJobResult>(`/leads/${id}/create-job`, body),
  reports: (q: { start?: string; end?: string } = {}) => http.get<LeadReports>(`/reports/leads${http.qs(q)}`),
};

export const salesProposalsApi = {
  list: (q: { lead_id?: string } = {}) => http.get<SalesProposal[]>(`/lead-proposals${http.qs(q)}`),
  get: (id: string) => http.get<SalesProposal>(`/lead-proposals/${id}`),
  create: (body: { lead_id: string; title: string; amount?: number; valid_until?: string | null; notes?: string | null }) =>
    http.post<SalesProposal>("/lead-proposals", body),
  update: (
    id: string,
    body: Partial<{ title: string; amount: number; valid_until: string | null; notes: string | null; intro_text: string | null; closing_text: string | null; release_text: string | null; display_columns: ProposalColumn[] | null }>,
  ) => http.patch<SalesProposal>(`/lead-proposals/${id}`, body),
  preview: (id: string) => http.get<PublicProposal>(`/lead-proposals/${id}/preview`),
  send: (id: string, body: { email?: string; message?: string } = {}) => http.post<SalesProposal>(`/lead-proposals/${id}/send`, body),
  accept: (id: string) => http.post<SalesProposal>(`/lead-proposals/${id}/accept`),
  decline: (id: string) => http.post<SalesProposal>(`/lead-proposals/${id}/decline`),
  remove: (id: string) => http.del(`/lead-proposals/${id}`),
  addItem: (id: string, body: Record<string, unknown>) => http.post<SalesProposal>(`/lead-proposals/${id}/items`, body),
  updateItem: (itemId: string, body: Record<string, unknown>) => http.patch<SalesProposal>(`/proposal-items/${itemId}`, body),
  removeItem: (itemId: string) => http.del<SalesProposal>(`/proposal-items/${itemId}`),
  templates: () => http.get<SalesTemplate[]>("/proposal-templates"),
  updateTemplate: (id: string, body: { name?: string; description?: string | null }) =>
    http.patch<SalesTemplate>(`/proposal-templates/${id}`, body),
  applyTemplate: (id: string, templateId: string) => http.post<SalesProposal>(`/lead-proposals/${id}/apply-template/${templateId}`),
  saveAsTemplate: (id: string, body: { name: string; description?: string | null }) =>
    http.post<SalesTemplate>(`/lead-proposals/${id}/save-as-template`, body),
};

export const webFormsApi = {
  list: () => http.get<WebForm[]>("/web-forms"),
  create: (body: { name: string; heading?: string; intro_text?: string | null; fields?: FormField[]; project_types?: string[] | null; accent_color?: string }) =>
    http.post<WebForm>("/web-forms", body),
  update: (id: string, body: Partial<Omit<WebForm, "id" | "public_token" | "submission_count" | "intake_source_id" | "created_at">>) =>
    http.patch<WebForm>(`/web-forms/${id}`, body),
  remove: (id: string) => http.del(`/web-forms/${id}`),
};

/** Public (no login) endpoints for the client proposal page and the hosted form. */
export const publicSalesApi = {
  proposal: (token: string) => http.get<PublicProposal>(`/public/proposals/${encodeURIComponent(token)}`),
  accept: (token: string, signature_name: string) =>
    http.post<PublicProposal>(`/public/proposals/${encodeURIComponent(token)}/accept`, { signature_name, agree: true }),
  decline: (token: string, reason: string) =>
    http.post<PublicProposal>(`/public/proposals/${encodeURIComponent(token)}/decline`, { reason }),
  form: (token: string) => http.get<PublicForm>(`/public/forms/${encodeURIComponent(token)}`),
  submitForm: (token: string, body: Record<string, string>) =>
    http.post<{ received: boolean; message: string }>(`/public/forms/${encodeURIComponent(token)}`, body),
};

/** BuilderTrend's status words for our lifecycle. */
export const STATUS_LABEL: Record<string, string> = {
  new: "Open",
  contacted: "In progress",
  qualified: "In progress",
  appointment: "Pending",
  on_hold: "On hold",
  converted: "Sold",
  lost: "Lost",
  no_opportunity: "No opportunity",
};

export const COST_TYPES = ["labor", "material", "subcontractor", "equipment", "other"] as const;

export const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
];
