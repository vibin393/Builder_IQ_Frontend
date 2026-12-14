// Documents, plans & specs, submittals, client updates, portal files — types.
import type { MediaFolder, MediaKind } from "@/types/api";

/** A media folder with the upload permissions pkg_files adds. */
export interface SharedFolder extends MediaFolder {
  upload_subs?: boolean;
  upload_owner?: boolean;
  auto_key?: string | null;
}

export interface FolderPermissions {
  visible_to_subs: boolean;
  visible_to_owner: boolean;
  upload_subs: boolean;
  upload_owner: boolean;
}

export interface FileSettings {
  auto_upload_doc_folders: boolean;
  auto_owner_photo_folder: boolean;
  default_sub_view_documents: boolean;
  default_owner_view_documents: boolean;
  default_sub_view_photos: boolean;
  default_owner_view_photos: boolean;
  default_sub_view_videos: boolean;
  default_owner_view_videos: boolean;
  default_sub_upload_documents: boolean;
  default_owner_upload_documents: boolean;
  default_sub_upload_photos: boolean;
  default_owner_upload_photos: boolean;
}

export type ActivityKind = "document" | "photo" | "video" | "plan";

export interface FileActivity {
  id: string;
  job_id: string | null;
  kind: ActivityKind;
  action: string;
  document_id: string | null;
  folder_id: string | null;
  name: string;
  detail: string | null;
  actor_name: string | null;
  actor_role: string | null;
  created_at: string;
}

export interface AuthoredDoc {
  document_id: string;
  title: string;
  html: string;
  job_id: string | null;
  folder_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  updated_at: string;
}

/* ------------------------------------------------------------ plans & specs */

export interface PlanSheet {
  id: string;
  sheet_number: string;
  title: string;
  discipline: string;
  storage_key?: string | null;
  notes?: string | null;
  file_name: string | null;
  content_type: string | null;
  size_bytes?: number | null;
  has_file: boolean;
}

export interface PlanSet {
  id: string;
  set_number: string;
  name: string;
  revision: number;
  status: "draft" | "issued" | "superseded" | "void";
  issued_on: string | null;
  job_id: string | null;
  share_subs: boolean;
  share_owner: boolean;
  superseded_by_id?: string | null;
  sheet_count: number;
  drawings: PlanSheet[];
  notes?: string | null;
}

export interface SpecGroup {
  id: string;
  name: string;
  job_id: string | null;
  sort_order: number;
  spec_count: number;
}

export interface SpecPick {
  id: string;
  section: string;
  title: string;
  revision: number;
  status: string;
  job_id: string | null;
  group_id: string | null;
  group_name: string | null;
  share_subs: boolean;
  share_owner: boolean;
  link_count: number;
}

export interface SpecLink {
  id: string;
  spec_id: string;
  entity_type: string;
  entity_id: string;
  section: string;
  title: string;
  revision: number;
  status: string;
}

/* --------------------------------------------------------- submittal packages */

export type PackageStatus = "draft" | "sent" | "in_review" | "approved" | "closed";

export interface PackageItem {
  id: string;
  submittal_number: string;
  title: string;
  status: string;
  ball_in_court: string;
  due_on: string | null;
  spec_section: string | null;
}

export interface SubmittalPackage {
  id: string;
  package_number: string;
  title: string;
  description: string | null;
  job_id: string | null;
  vendor_id: string | null;
  status: PackageStatus;
  stored_status: string;
  due_on: string | null;
  sent_on: string | null;
  notes: string | null;
  item_count: number;
  approved_count: number;
  open_count: number;
  items: PackageItem[];
  created_at: string;
}

/* ---------------------------------------------------------- client updates */

export type UpdateStatus = "draft" | "ready_for_review" | "published";

export interface JobUpdate {
  id: string;
  job_id: string;
  job_label: string | null;
  title: string;
  body: string;
  status: UpdateStatus;
  is_published: boolean;
  posted_on: string;
  period_start: string | null;
  period_end: string | null;
  photo_ids: string[];
  auto_generated: boolean;
  posted_by_name: string | null;
  created_at: string;
}

export interface PhotoCandidate {
  id: string;
  name: string;
  folder_name: string | null;
  shared_with_client: boolean;
  created_at: string;
}

/* ------------------------------------------------------------------ portals */

export type PortalAudience = "owner" | "trade";

export interface PortalFolder {
  id: string;
  name: string;
  kind: MediaKind;
  job_id: string | null;
  job_label: string;
  can_upload: boolean;
  file_count: number;
  parent_id: string | null;
}

export interface PortalFile {
  id: string;
  name: string;
  content_type: string | null;
  size_bytes: number | null;
  folder_id: string | null;
  created_at: string;
  mine: boolean;
}

export interface PortalPlanSet {
  id: string;
  set_number: string;
  name: string;
  revision: number;
  status: string;
  issued_on: string | null;
  job_id: string | null;
  job_label: string;
  sheets: PlanSheet[];
}

export interface PortalSpec {
  id: string;
  section: string;
  title: string;
  body: string | null;
  revision: number;
  group_name: string | null;
  job_label: string;
}

export interface PortalPlans {
  sets: PortalPlanSet[];
  specs: PortalSpec[];
}

export interface PortalRFIMessage {
  id: string;
  court: string;
  body: string;
  is_official: boolean;
  author_name: string | null;
  mine: boolean;
  created_at: string;
}

export interface PortalRFI {
  id: string;
  rfi_number: string;
  job_id: string;
  job_label: string;
  subject: string;
  question: string;
  status: string;
  ball_in_court: string;
  priority: string;
  due_on: string | null;
  is_overdue: boolean;
  answer: string | null;
  location: string | null;
  spec_reference: string | null;
  awaiting_me: boolean;
  messages: PortalRFIMessage[];
  files: PortalFile[];
}

export interface PortalUpdate {
  id: string;
  job_id: string;
  job_label: string;
  title: string;
  body: string;
  posted_on: string;
  period_start: string | null;
  period_end: string | null;
  photo_ids: string[];
}

/** Record types an RFI can be raised from (MSG-04). */
export type RfiSourceType = "purchase_order" | "bid_package" | "change_order";
