/**
 * The job detail page's tabs, in display order.
 *
 * The page (src/app/(app)/jobs/[id]/page.tsx) is a thin shell that renders whatever
 * is listed here. To add a tab: create `<Name>Tab.tsx` in this folder exporting a
 * default component that takes `JobTabProps` ({ job, reload }), and add one entry
 * below. `roles` limits who sees it (user.role values); omit it for everyone.
 */
import AccessTab from "./AccessTab";
import BudgetTab from "./BudgetTab";
import ChangeOrdersTab from "./ChangeOrdersTab";
import ActivityListTab from "@/components/contracts/ActivityListTab";
import CpmJobTab from "@/components/cpm/CpmJobTab";
import ContactsTab from "./ContactsTab";
import DailyLogsTab from "./DailyLogsTab";
import FilesTab from "./FilesTab";
import JobCostTab from "./JobCostTab";
import OverviewTab from "./OverviewTab";
import PriceSummaryTab from "./PriceSummaryTab";
import PurchasingTab from "./PurchasingTab";
import ScheduleTab from "./ScheduleTab";
import SelectionsTab from "./SelectionsTab";
import SettingsTab from "./SettingsTab";
import SummaryTab from "./SummaryTab";
import TasksTab from "./TasksTab";
import type { JobTabDef } from "./types";
import WarrantyTab from "./WarrantyTab";

export type { JobTabDef, JobTabProps } from "./types";

/** The money roles (mirrors the backend RequireFinance guard). */
const FINANCE = ["owner", "admin", "executive", "sales", "purchasing", "accounting"] as const;

export const JOB_TABS: JobTabDef[] = [
  // pkg_jobs (GLB-02): the job's Summary dashboard is the first thing a job opens on.
  { key: "summary", label: "Summary", component: SummaryTab },
  { key: "overview", label: "Overview", component: OverviewTab },
  { key: "selections", label: "Selections", component: SelectionsTab },
  { key: "budget", label: "Budget", component: BudgetTab },
  { key: "job-cost", label: "Job cost", component: JobCostTab },
  { key: "schedule", label: "Schedule", component: ScheduleTab },
  { key: "cpm", label: "Critical path", component: CpmJobTab },
  { key: "tasks", label: "Tasks", component: TasksTab },
  { key: "daily-logs", label: "Daily logs", component: DailyLogsTab },
  { key: "change-orders", label: "Change orders", component: ChangeOrdersTab },
  { key: "purchasing", label: "Purchasing", component: PurchasingTab },
  { key: "activity-list", label: "Activity list", component: ActivityListTab, roles: FINANCE },
  { key: "warranty", label: "Warranty", component: WarrantyTab },
  { key: "files", label: "Files", component: FilesTab },
  { key: "contacts", label: "Contacts", component: ContactsTab },
  // pkg_jobs: JOB-06 price summary, JOB-02/04/05 details + advanced settings, JOB-03 access.
  { key: "price-summary", label: "Price summary", component: PriceSummaryTab, roles: FINANCE },
  { key: "details", label: "Job details", component: SettingsTab },
  { key: "access", label: "Access", component: AccessTab },
];

/** The tabs a user with this role may see, in order. */
export function tabsFor(role: string | null | undefined): JobTabDef[] {
  return JOB_TABS.filter((t) => !t.roles || (role != null && t.roles.includes(role)));
}
