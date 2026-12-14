// Foundation: universal file upload + attachments — types.
import type { DocumentRecord } from "@/types/api";

/** Record types that accept attachments (mirrors the backend registry; packages may add more). */
export type AttachableType =
  | "job" | "lead" | "lead_proposal" | "estimate" | "change_order" | "purchase_order" | "bill"
  | "owner_invoice" | "cost_inbox" | "daily_log" | "inspection" | "punch_item" | "warranty_request"
  | "service_order" | "rfi" | "submittal" | "meeting" | "selection" | "selection_choice"
  | "schedule_item" | "bid_package" | "bid" | "client_update" | "message" | "comment" | "vendor"
  | (string & {});

/** A file attached to a record (a document row with its record link). */
export type Attachment = DocumentRecord & {
  entity_type?: string | null;
  entity_id?: string | null;
};
