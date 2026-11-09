export type Role = "strategist" | "platform" | "custodian" | "control";

export type ModelVersion = {
  id: string;
  version_label: string;
  effective_date: string;
  status: "draft" | "published" | "superseded";
  published_at: string | null;
  payload: { weights: Record<string, number>; note?: string };
};

export type ScenarioParticipant = {
  id: string;
  name: string;
  role: Role;
  ack: { status: "pending" | "acked"; acked_at: string | null } | null;
};

export type LedgerEvent = {
  id: string;
  event_type: string;
  actor_name: string | null;
  created_at: string;
  payload: Record<string, unknown>;
};

export type Scenario = {
  step: 1 | 2 | 3 | 4 | 5;
  model: { id: string; name: string; asset_class: string };
  versions: { prior: ModelVersion; next: ModelVersion };
  calendar: { ack_deadline: string; effective_date: string };
  participants: ScenarioParticipant[];
  subscription: {
    id: string;
    investor_name: string;
    version_label: string;
    lifecycle_stage: string;
    commitment_amount: number;
    status: "active" | "completed" | "exception";
  };
  exception: {
    id: string;
    status: "open" | "resolved";
    description: string;
    created_at: string;
  } | null;
  ledger: LedgerEvent[];
};

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || res.statusText);
  }
  return res.json() as Promise<T>;
}

export const api = {
  scenario: () => json<Scenario>("/api/scenario"),
  advance: () => json<Scenario>("/api/scenario/advance", { method: "POST" }),
  reseed: () => json<{ ok: boolean }>("/api/admin/reseed", { method: "POST" }),
};
