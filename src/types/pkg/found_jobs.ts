// Foundation: custom/remodel jobs — types.

/** A manageable per-builder job type ("Kitchen", "Addition / ADU"). */
export interface JobType {
  id: string;
  name: string;
  /** Deactivated rather than deleted: jobs already typed keep their type. */
  is_active: boolean;
  sort_order: number;
}
