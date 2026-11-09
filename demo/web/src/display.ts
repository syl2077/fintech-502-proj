type Payload = Record<string, unknown>;

export function lifecycleLabel(stage: string): string {
  const map: Record<string, string> = {
    onboard: "Onboarding",
    subscribe: "Subscription",
    fund: "Funding",
    value: "Valuation",
    distribute: "Distribution",
    transfer: "Transfer / exit",
  };
  return map[stage] ?? stage;
}

export function formatDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(fromIso);
  from.setHours(0, 0, 0, 0);
  const to = new Date(toIso.length === 10 ? `${toIso}T00:00:00` : toIso);
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 86_400_000));
}

export function money(n: number): string {
  return n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${n.toLocaleString()}`;
}

export function ledgerEventTitle(eventType: string): string {
  const map: Record<string, string> = {
    MODEL_PUBLISHED: "Model version published",
    VERSION_ACKNOWLEDGED: "Update confirmed",
    IMPLEMENTATION_RECORDED: "Subscription processed",
    EXCEPTION_RAISED: "Version conflict flagged",
    EXCEPTION_RESOLVED: "Exception closed",
    RECONCILED: "Records aligned",
  };
  return map[eventType] ?? eventType.replaceAll("_", " ").toLowerCase();
}

export function ledgerEventDetail(eventType: string, payload: unknown): string {
  const p = (payload ?? {}) as Payload;
  switch (eventType) {
    case "MODEL_PUBLISHED":
      return `${String(p.version)} published as the authoritative instruction set.`;
    case "VERSION_ACKNOWLEDGED":
      return "Received and accepted the authoritative version.";
    case "IMPLEMENTATION_RECORDED":
      return `${String(p.investor)} processed on ${String(p.version)}.`;
    case "EXCEPTION_RAISED":
      return `Used ${String(p.implemented)}, authoritative is ${String(p.authoritative)}. Routed to control.`;
    case "EXCEPTION_RESOLVED":
      return "Root cause confirmed and closed.";
    case "RECONCILED":
      return "Every party now reflects the same version and status.";
    default:
      return "";
  }
}

export function friendlyError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { detail?: string };
    if (parsed.detail) return parsed.detail;
  } catch {
    /* plain text */
  }
  if (raw.includes("Failed to fetch")) {
    return "Cannot reach the demo server. Is ./demo/scripts/start.sh running?";
  }
  return "Something went wrong. Try Restart scenario.";
}
