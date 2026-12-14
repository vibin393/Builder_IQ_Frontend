// pkg_mktg — marketing email & document tooling types. Owned by the pkg_mktg agent.

export type EntityType = "lead" | "buyer" | "vendor";
export interface Ref { entity_type: EntityType; entity_id: string }
export interface Recipient extends Ref { name: string; first_name: string; email: string | null; detail?: string | null }

export interface ContactGroup {
  id: string; name: string; group_type: "static" | "dynamic"; source: EntityType;
  filters: GroupFilters; description: string | null; community_id: string | null;
  created_at: string; created_by: string | null; count: number;
}
export interface GroupFilters {
  q?: string; status?: string[]; rating?: string[]; source?: string[]; community_id?: string; plan_id?: string;
  tags?: string[]; contract_status?: string[]; vendor_type?: string[]; has_email?: boolean; include_archived?: boolean;
}
export interface GroupPreview { count: number; without_email: number; sample: Recipient[] }

export type BlockType = "heading" | "text" | "image" | "button" | "divider" | "spacer";
export interface Block {
  type: BlockType; text?: string | null; level?: number | null; align?: "left" | "center" | "right" | null;
  color?: string | null; src?: string | null; href?: string | null; alt?: string | null; width?: number | null; height?: number | null;
}
export interface Template {
  id: string; name: string; category: string; kind: "email" | "letter"; subject: string | null; html: string;
  text_body: string | null; blocks: Block[] | null; is_active: boolean; unknown_tags: string[]; tags_used: string[];
  created_at: string; updated_at: string;
}
export type TemplateInput = Partial<Pick<Template, "name" | "category" | "kind" | "subject" | "html" | "text_body" | "blocks" | "is_active">>;

export interface MergeTag { tag: string; label: string; token: string }
export interface MergeTagCatalog { count: number; groups: { group: string; tags: MergeTag[] }[]; aliases: Record<string, string> }
export interface Rendered { subject: string; html: string; text: string; unknown_tags: string[]; sample: (Recipient & { type: string }) | null; source_html: string }

export type SendStatus = "draft" | "scheduled" | "in_progress" | "completed" | "errors" | "cancelled";
export interface Send {
  id: string; name: string; kind: "campaign" | "mass_email" | "letters"; status: SendStatus;
  campaign_id: string | null; group_id: string | null; template_id: string | null; community_id: string | null;
  subject: string | null; scheduled_at: string | null; executed_at: string | null; completed_at: string | null;
  total: number; sent: number; held: number; suppressed: number; skipped: number; failed: number;
  document_id: string | null; error: string | null; created_at: string;
  group_name: string | null; template_name: string | null; campaign_name: string | null; created_by: string | null;
  pages?: number; bytes?: number;
}
export interface SendInput {
  name: string; template_id: string; group_id?: string | null; recipients?: Ref[] | null; campaign_id?: string | null;
  community_id?: string | null; subject?: string | null; scheduled_at?: string | null; send_now?: boolean;
}
export interface SendRecipientRow {
  id: string; entity_type: EntityType; entity_id: string | null; name: string | null; email: string | null;
  status: string; error: string | null; subject: string | null; outbox_id: string | null; outbox_status: string | null; sent_at: string | null;
}
export interface Suppression { id: string; email: string; reason: string; note: string | null; created_at: string }

export interface MktgDocument {
  id: string; name: string; category: string; content_type: string | null; size_bytes: number | null; created_at: string;
  job_id: string | null; primary_community_id: string | null; communities: { id: string; name: string }[];
}
