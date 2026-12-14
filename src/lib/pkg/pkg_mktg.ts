// pkg_mktg — marketing email & document tooling API client. Owned by the pkg_mktg agent.
import { http } from "@/lib/api";
import type {
  Block, ContactGroup, EntityType, GroupFilters, GroupPreview, MergeTagCatalog, MktgDocument, Recipient, Ref, Rendered,
  Send, SendInput, SendRecipientRow, Suppression, Template, TemplateInput,
} from "@/types/pkg/pkg_mktg";

const { get, post, patch, del, qs } = http;

export const mktg = {
  /* meta */
  mergeTags: () => get<MergeTagCatalog>("/mktg/merge-tags"),
  categories: () => get<string[]>("/mktg/template-categories"),
  search: (entity_type: EntityType, q = "", limit = 50, f: { community_id?: string; status?: string } = {}) =>
    get<Recipient[]>(`/mktg/recipients/search${qs({ entity_type, q, limit, ...f })}`),

  /* contact groups */
  groups: () => get<ContactGroup[]>("/mktg/groups"),
  group: (id: string) => get<ContactGroup>(`/mktg/groups/${id}`),
  previewGroup: (source: EntityType, filters: GroupFilters) => post<GroupPreview>("/mktg/groups/preview", { source, filters }),
  createGroup: (body: { name: string; group_type: "static" | "dynamic"; source: EntityType; filters?: GroupFilters | null; description?: string | null; members?: Ref[] }) =>
    post<ContactGroup>("/mktg/groups", body),
  updateGroup: (id: string, body: { name?: string; filters?: GroupFilters; description?: string | null }) => patch<ContactGroup>(`/mktg/groups/${id}`, body),
  deleteGroup: (id: string) => del(`/mktg/groups/${id}`),
  members: (id: string) => get<Recipient[]>(`/mktg/groups/${id}/members`),
  addMembers: (id: string, members: Ref[]) => post<{ added: number; count: number }>(`/mktg/groups/${id}/members`, { members }),
  removeMembers: (id: string, members: Ref[]) => post<{ removed: number; count: number }>(`/mktg/groups/${id}/members/remove`, { members }),

  /* templates */
  templates: (f: { category?: string; kind?: "email" | "letter" } = {}) => get<Template[]>(`/mktg/templates${qs(f)}`),
  template: (id: string) => get<Template>(`/mktg/templates/${id}`),
  createTemplate: (body: TemplateInput) => post<Template>("/mktg/templates", body),
  updateTemplate: (id: string, body: TemplateInput) => patch<Template>(`/mktg/templates/${id}`, body),
  duplicateTemplate: (id: string) => post<Template>(`/mktg/templates/${id}/duplicate`),
  deleteTemplate: (id: string) => del(`/mktg/templates/${id}`),
  preview: (body: { template_id?: string; subject?: string | null; html?: string | null; text_body?: string | null; blocks?: Block[] | null;
    entity_type?: EntityType | null; entity_id?: string | null; community_id?: string | null; lot_id?: string | null; footer?: boolean }) =>
    post<Rendered>("/mktg/templates/preview", body),

  /* sends */
  sends: (f: { kind?: string; status?: string; campaign_id?: string } = {}) => get<Send[]>(`/mktg/sends${qs(f)}`),
  send: (id: string) => get<Send>(`/mktg/sends/${id}`),
  createSend: (body: SendInput) => post<Send>("/mktg/sends", body),
  execute: (id: string) => post<Send>(`/mktg/sends/${id}/execute`),
  cancel: (id: string) => post<Send>(`/mktg/sends/${id}/cancel`),
  deleteSend: (id: string) => del(`/mktg/sends/${id}`),
  recipients: (id: string, status?: string) => get<SendRecipientRow[]>(`/mktg/sends/${id}/recipients${qs({ status })}`),
  recipientHtml: (id: string, rid: string) => http.objectUrl(`/mktg/sends/${id}/recipients/${rid}/html`),
  runDue: () => post<{ ran: number }>("/mktg/run-due"),
  massEmail: (body: { lead_ids: string[]; template_id: string; subject?: string | null; name?: string | null; scheduled_at?: string | null }) =>
    post<Send>("/mktg/leads/mass-email", body),
  letters: (body: { template_id: string; group_id?: string | null; recipients?: Ref[] | null; community_id?: string | null; name?: string | null }) =>
    post<Send>("/mktg/letters", body),
  openLetters: (id: string) => http.openInTab(`/mktg/sends/${id}/letters.pdf`),

  /* suppression */
  suppressions: () => get<Suppression[]>("/mktg/suppressions"),
  suppress: (email: string, reason = "manual", note?: string) => post<Suppression>("/mktg/suppressions", { email, reason, note }),
  unsuppress: (id: string) => del(`/mktg/suppressions/${id}`),

  /* documents */
  documents: (f: { community_id?: string; associated?: boolean; q?: string; category?: string } = {}) =>
    get<MktgDocument[]>(`/mktg/documents${qs(f)}`),
  massAssociate: (document_ids: string[], community_ids: string[], action: "associate" | "unassociate") =>
    post<{ changed: number }>("/mktg/documents/mass-associate", { document_ids, community_ids, action }),
  upload: (files: File[], community_ids: string[], category?: string, onProgress?: (f: number) => void) => {
    const f = new FormData();
    files.forEach((x) => f.append("files", x, x.name));
    community_ids.forEach((c) => f.append("community_ids", c));
    if (category) f.append("category", category);
    return http.upload<{ documents: { id: string; name: string }[]; communities: number }>("/mktg/documents/upload", f, onProgress);
  },
};
