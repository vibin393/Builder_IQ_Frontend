/**
 * One place that answers "where does this role belong, and what may it see".
 *
 * Kept as a plain module (no React, no Next) so the login page, the root
 * redirect, the app shell and individual pages all route a role the same way
 * instead of each hardcoding "/dashboard".
 */

/** The first page a role should land on after signing in. */
export function landingPathFor(role?: string | null): string {
  switch (role) {
    case "trade":
      return "/portal";
    case "homeowner":
      return "/my-home";
    // The architect is an external design role: no dashboard, no money. Send it
    // straight to the work it can actually do instead of a page that 403s.
    case "architect":
      return "/rfis";
    default:
      return "/dashboard";
  }
}

/**
 * Roles allowed to read financial / margin data. Mirrors the backend
 * `RequireFinance` guard exactly: every staff role EXCEPT the field
 * superintendent and the warranty rep (and never the external trade / homeowner
 * / architect). Used to avoid firing calls the server will (correctly) 403.
 */
const FINANCE_ROLES = ["owner", "admin", "executive", "sales", "purchasing", "accounting"] as const;

export function canSeeFinancials(role?: string | null): boolean {
  return FINANCE_ROLES.includes((role ?? "") as (typeof FINANCE_ROLES)[number]);
}

/** Nav items guarded to the finance roles, for reuse in the shell's nav model. */
export const FINANCE_NAV_ROLES = FINANCE_ROLES;

/**
 * The external design role (architect). It may read drawings / submittals / RFIs
 * but NOT jobs, vendors, cost codes, communities or money — so its pages must not
 * fire those operational fetches (the backend 403s them, which otherwise litters
 * the console). `canReadOperational` is the predicate those pages gate on.
 */
export function isExternalDesigner(role?: string | null): boolean {
  return role === "architect";
}

export function canReadOperational(role?: string | null): boolean {
  return !isExternalDesigner(role);
}
