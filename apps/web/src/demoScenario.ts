import type {
  CreateLifecycleEventRequest,
  ReconciliationRequest,
  WorkspaceRole,
} from "./api/domain";

export const SCENARIO_INSTRUCTION_ID = "c1111111-1111-4111-8111-111111111111";

export const SCENARIO = {
  name: "Evergreen Private Credit Fund II",
  account: "Harbor Alternatives Model · Series A",
  requestAmount: "$4.8m",
  requestTimestamp: "Oct 28 · 2:15 PM ET",
  platformCutoff: "Oct 28",
  governingCutoff: "Oct 24",
  noticePeriod: "90 days",
  gate: "5% quarterly",
  nextWindowCapacity: "$1.6m",
  deferredAmount: "$3.2m",
  nextEligibleDate: "Mar 31, 2027",
} as const;

export const REDEMPTION_EVENT: CreateLifecycleEventRequest = {
  eventType: "REDEMPTION",
  productId: "ALT-PC-EVERGREEN-II",
  effectiveAt: "2026-10-28T18:15:00.000Z",
  amount: "4800000.00",
  currency: "USD",
  externalReference: "RDM-2026-Q4-1842",
};

export const REDEMPTION_RECONCILIATION: ReconciliationRequest = {
  productId: "ALT-PC-EVERGREEN-II",
  asOfDate: "2026-10-28",
  expectedAmount: "4800000.00",
  actualAmount: "1600000.00",
  currency: "USD",
  comment: "Executable amount aligned to the governing 5% quarterly gate; residual deferred to the next eligible window.",
};

export const TERM_COMPARISON = [
  {
    term: "Submission cutoff",
    platform: "Oct 28 · 5:00 PM ET",
    governing: "Oct 24 · 5:00 PM ET",
    result: "Window missed",
  },
  {
    term: "Redemption frequency",
    platform: "Monthly",
    governing: "Quarterly",
    result: "Settlement date shifts",
  },
  {
    term: "Liquidity gate",
    platform: "No gate recorded",
    governing: "5% of fund NAV",
    result: "$3.2m deferred",
  },
] as const;

export interface PerspectiveDefinition {
  role: WorkspaceRole;
  shortLabel: string;
  title: string;
  sees: string;
  assumes: string;
  exposure: string;
  action: string;
}

export const PERSPECTIVES: PerspectiveDefinition[] = [
  {
    role: "platform",
    shortLabel: "Investor & advisor",
    title: "The request appears accepted, but no executable date is confirmed.",
    sees: "$4.8m redemption submitted for the December liquidity need.",
    assumes: "The platform cutoff is authoritative and the full amount is available.",
    exposure: "The investor receives a late deferral notice and may face a cash shortfall.",
    action: "Show validated terms and an executable amount before the request is released.",
  },
  {
    role: "strategist",
    shortLabel: "Portfolio manager",
    title: "The portfolio model counts cash that the underlying fund cannot deliver.",
    sees: "$4.8m expected in the Q4 liquidity bucket.",
    assumes: "The private-credit sleeve can fund the planned rebalance on schedule.",
    exposure: "The liquidity bucket is overstated by $3.2m and the rebalance can fail.",
    action: "Recalculate available cash from the validated gate and next eligible window.",
  },
  {
    role: "operations",
    shortLabel: "Fund operations",
    title: "The exception is discovered after submission, when remediation is expensive.",
    sees: "A request that is four days late and above the quarterly gate.",
    assumes: "The governing documents still control, despite stale platform data.",
    exposure: "Manual outreach, duplicate records, and inconsistent status across parties.",
    action: "Publish a canonical term snapshot and distribute one exception event to all parties.",
  },
];
