// pkg_optplus types. Owned by the pkg_optplus agent.

export type OptionStatus = "active" | "inactive" | "archived";

export interface OpCategory {
  id: string;
  code: string;
  name: string;
  maps_to: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  is_system: boolean;
  option_count: number;
}

export interface OpAttribute {
  name: string;
  value: string;
}

export interface OpRoomRef {
  id: string;
  name: string | null;
}

export interface OpNsoOrigin {
  nso_id: string;
  number: number;
  status: string;
  description: string;
}

export interface OpOptionMeta {
  option_id: string;
  category_id: string | null;
  category: string;
  status: OptionStatus;
  rooms: OpRoomRef[];
  attributes: OpAttribute[];
  nso: OpNsoOrigin | null;
  requires: number;
  excludes: number;
}

export interface OpRelation {
  id?: string;
  option_id: string;
  related_option_id: string;
  kind: "requires" | "excludes";
  note?: string | null;
  direction?: "in" | "out";
  option?: string | null;
  related_option?: string | null;
}

export interface OpScope {
  plan_id: string | null;
  plan: string | null;
  community_id: string | null;
  community: string | null;
  status: OptionStatus;
}

export interface OpOptionExtras {
  option_id: string;
  category_id: string | null;
  category: string;
  status: OptionStatus;
  attributes: OpAttribute[];
  rooms: OpRoomRef[];
  relations: OpRelation[];
  nso: OpNsoOrigin | null;
  scopes: OpScope[];
}

export interface OpRoom {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  option_count?: number;
  plan_count?: number;
  plan_ids?: string[];
  selection_count?: number;
  notes?: string | null;
}

export interface OpPlanCodeRow {
  option_id: string;
  code: string;
  name: string;
  description: string | null;
  price: number | null;
  category_id: string | null;
  category: string;
  company_status: OptionStatus;
  plan_status: OptionStatus;
  community_status: OptionStatus | null;
  effective_status: OptionStatus;
  plan_specific: boolean;
  relationships: { kind: "requires" | "excludes"; direction: "in" | "out"; other_id: string; other_code: string | null; text: string }[];
  rooms: OpRoomRef[];
}

export interface OpPlanCodes {
  plan: { id: string; code: string; name: string };
  rows: OpPlanCodeRow[];
  room_options: { room_id: string; name: string; options: { option_id: string; code: string; name: string; effective_status: OptionStatus }[] }[];
}

export interface OpViolation {
  kind: "requires" | "excludes";
  option_id: string;
  related_option_id: string;
  message: string;
  option: string;
  related_option: string;
}

export interface OpPickerOption {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price: number | null;
  max_quantity: number;
  unit: string | null;
  is_structural: boolean;
  category: string;
  attributes: OpAttribute[];
  room_ids: string[];
  available: boolean;
  unavailable_reason: string | null;
  selection: { id: string; status: string; quantity: number; room_id: string | null } | null;
}

export interface OpPicker {
  job_id: string;
  plan_id: string | null;
  community_id: string | null;
  rooms: { room_id: string | null; name: string; option_ids: string[] }[];
  options: OpPickerOption[];
  relations: OpRelation[];
  violations: OpViolation[];
}

export interface OpCheck {
  ok: boolean;
  violations: OpViolation[];
  status_code: number | null;
  message: string | null;
}

export interface OpOverride {
  id: string;
  job_id: string;
  selection_id: string | null;
  option_id: string | null;
  option: string | null;
  action: "add" | "confirm";
  violations: OpViolation[];
  reason: string;
  user: string | null;
  created_at: string;
}

export interface OpJobRules {
  violations: OpViolation[];
  overrides: OpOverride[];
}
