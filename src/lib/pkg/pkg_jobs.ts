// Jobs, job dashboard, company settings, localisation — typed API client (pkg_jobs).
import { http } from "@/lib/api";
import type {
  CompanyJobSettings,
  CompanyProfile,
  JobAccess,
  JobDetails,
  JobDetailsPatch,
  JobListExtra,
  JobSummaryData,
  NewJobFromTemplateResult,
  PriceSummary,
  SearchResults,
  StaffUser,
  TemplateCopyResult,
  TemplateLists,
  TemplatePart,
  VendorAccessRow,
  ActivityItem,
} from "@/types/pkg/pkg_jobs";

export const jobsPkgApi = {
  /* summary dashboard */
  summary: (jobId: string, kinds?: string[]) =>
    http.get<JobSummaryData>(`/jobs/${jobId}/summary${http.qs({ kinds: kinds?.join(",") })}`),
  activity: (jobId: string, kinds?: string[]) =>
    http.get<ActivityItem[]>(`/jobs/${jobId}/activity${http.qs({ kinds: kinds?.join(",") })}`),
  priceSummary: (jobId: string) => http.get<PriceSummary>(`/jobs/${jobId}/price-summary`),

  /* details & settings */
  details: (jobId: string) => http.get<JobDetails>(`/jobs/${jobId}/details`),
  saveDetails: (jobId: string, body: JobDetailsPatch) => http.patch<JobDetails>(`/jobs/${jobId}/details`, body),
  syncActualDates: (jobId: string) =>
    http.post<{ actual_start: string | null; actual_completion: string | null }>(`/jobs/${jobId}/sync-actual-dates`),

  /* access */
  access: (jobId: string) => http.get<JobAccess>(`/jobs/${jobId}/access`),
  setInternalUsers: (jobId: string, userIds: string[], restricted?: boolean) =>
    http.put<JobAccess>(`/jobs/${jobId}/access/internal-users`, { user_ids: userIds, restricted }),
  vendors: (jobId: string) => http.get<VendorAccessRow[]>(`/jobs/${jobId}/vendors`),
  addVendor: (
    jobId: string,
    body: {
      vendor_id?: string;
      new_vendor?: { name: string; email?: string; phone?: string; contact_name?: string; vendor_type?: string };
      send_invite?: boolean;
    },
  ) => http.post<{ id: string; vendor_id: string; invited_at: string | null }>(`/jobs/${jobId}/vendors`, body),
  reinviteVendor: (jobId: string, vendorId: string) => http.post(`/jobs/${jobId}/vendors/${vendorId}/invite`),
  removeVendor: (jobId: string, vendorId: string) => http.del(`/jobs/${jobId}/vendors/${vendorId}`),
  reassignVendor: (jobId: string, from: string, to: string) =>
    http.post<{ schedule_items: number; schedule_assignments: number; draft_purchase_orders: number }>(
      `/jobs/${jobId}/vendors/reassign`,
      { from_vendor_id: from, to_vendor_id: to },
    ),
  inviteContact: (jobId: string, contactId: string) =>
    http.post<{ sent_to: string }>(`/jobs/${jobId}/contacts/${contactId}/invite`),
  staff: () => http.get<StaffUser[]>("/company/staff"),

  /* time clock clean-up on cancel (TC-08) */
  shiftCount: (jobId: string) =>
    http.get<{ job_id: string; shifts: number; hours: number; prompt_on_job_delete: boolean }>(
      `/jobs/${jobId}/time-clock-shifts`,
    ),
  deleteShifts: (jobId: string) => http.del<{ deleted: number }>(`/jobs/${jobId}/time-clock-shifts`),

  /* list */
  listExtras: (jobIds: string[]) =>
    http.get<JobListExtra[]>(`/jobs-list/extras${http.qs({ job_ids: jobIds.join(",") })}`),

  /* templates */
  templates: () => http.get<TemplateLists>("/job-templates"),
  selectTemplate: (key: string, selected: boolean) =>
    http.put<{ selected: string[] }>("/job-templates/selected", { key, selected }),
  makeTemplate: (jobId: string, isTemplate: boolean, description?: string) =>
    http.post<{ job_id: string; is_template: boolean; key: string }>(`/jobs/${jobId}/template`, {
      is_template: isTemplate,
      description,
    }),
  newJobFromTemplate: (body: {
    key: string;
    name: string;
    street?: string;
    city?: string;
    state?: string;
    zip?: string;
    job_type_id?: string;
    superintendent_id?: string;
    start_date?: string;
  }) => http.post<NewJobFromTemplateResult>("/job-templates/new-job", body),
  importTemplate: (jobId: string, body: { key: string; start_date?: string; parts?: TemplatePart[] }) =>
    http.post<TemplateCopyResult>(`/jobs/${jobId}/import-template`, body),

  /* search */
  search: (q: string, types?: string[], limit?: number) =>
    http.get<SearchResults>(`/search${http.qs({ q, types: types?.join(","), limit })}`),

  /* company */
  jobSettings: () => http.get<CompanyJobSettings>("/company/job-settings"),
  saveJobSettings: (body: Partial<CompanyJobSettings> & { clear_default_markup?: boolean }) =>
    http.put<CompanyJobSettings>("/company/job-settings", body),
  sampleInvite: () => http.post<{ sent_to: string; subject: string; body: string }>("/company/job-settings/sample-invite"),
  applyDefaults: (body: { contract_type: boolean; markup: boolean }) =>
    http.post<{ updated: number }>("/company/job-settings/apply-to-existing", body),
  profile: () => http.get<CompanyProfile>("/company/profile"),
  saveProfile: (body: Partial<Omit<CompanyProfile, "id" | "address" | "has_logo" | "logo_url" | "logo_updated_at">>) =>
    http.put<CompanyProfile>("/company/profile", body),
  uploadLogo: (file: File, onProgress?: (f: number) => void) => {
    const fd = new FormData();
    fd.append("file", file);
    return http.upload<CompanyProfile>("/company/logo", fd, onProgress);
  },
  removeLogo: () => http.del<CompanyProfile>("/company/logo"),
};

/** Schedule ONLINE/OFFLINE per job, exposed by pkg_schedule. Resolves to [] when absent. */
export function scheduleStatuses(jobIds: string[]) {
  return http
    .get<{ job_id: string; status: "online" | "offline"; percent_complete: number }[]>(
      `/schedule/job-status${http.qs({ job_ids: jobIds.join(",") })}`,
    )
    .catch(() => []);
}

export const SCHEDULE_COLORS: { value: string; label: string; hex: string }[] = [
  { value: "alarm_lime", label: "Alarm Lime", hex: "#84cc16" },
  { value: "ocean_blue", label: "Ocean Blue", hex: "#0ea5e9" },
  { value: "sunset_orange", label: "Sunset Orange", hex: "#f97316" },
  { value: "berry_red", label: "Berry Red", hex: "#e11d48" },
  { value: "forest_green", label: "Forest Green", hex: "#15803d" },
  { value: "royal_purple", label: "Royal Purple", hex: "#7c3aed" },
  { value: "slate_gray", label: "Slate Gray", hex: "#64748b" },
  { value: "golden_yellow", label: "Golden Yellow", hex: "#eab308" },
  { value: "teal", label: "Teal", hex: "#14b8a6" },
  { value: "pink", label: "Pink", hex: "#ec4899" },
];

export function colorHex(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("#")) return value;
  return SCHEDULE_COLORS.find((c) => c.value === value)?.hex ?? null;
}

/** Ask the job page shell to switch tab (used by the Summary dashboard's links). */
export function openJobTab(key: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("job-tab", { detail: key }));
}

export const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA",
  "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR",
  "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
];
