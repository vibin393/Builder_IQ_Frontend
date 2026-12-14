// Foundation: custom/remodel jobs — typed API client, built on the shared transport.
import { http } from "@/lib/api";
import type { JobType } from "@/types/pkg/found_jobs";

export const jobTypesApi = {
  /** Every type in display order; pickers pass includeInactive=false. */
  list: (includeInactive = true) =>
    http.get<JobType[]>(`/job-types${http.qs({ include_inactive: includeInactive })}`),
  create: (name: string) => http.post<JobType>("/job-types", { name }),
  update: (id: string, body: { name?: string; is_active?: boolean; sort_order?: number }) =>
    http.patch<JobType>(`/job-types/${id}`, body),
};
