import type {
  AcknowledgementRequest,
  AuditEvent,
  CreateLifecycleEventRequest,
  CreateModelVersionRequest,
  DashboardSummary,
  DecisionRequest,
  ErrorResponse,
  Instruction,
  InstructionActionResult,
  InstructionStatus,
  InstructionSummary,
  ModelPortfolio,
  ModelVersion,
  PublishModelVersionRequest,
  PublishResult,
  ReconciliationRequest,
} from "./domain";
import { createMockApiClient } from "./mock";

export interface ApiClient {
  getHealth(): Promise<{ status: "ok" }>;
  listModels(): Promise<ModelPortfolio[]>;
  listModelVersions(modelId: string): Promise<ModelVersion[]>;
  createModelVersion(modelId: string, body: CreateModelVersionRequest): Promise<ModelVersion>;
  publishModelVersion(modelVersionId: string, body: PublishModelVersionRequest): Promise<PublishResult>;
  listInstructions(filters?: { status?: InstructionStatus; modelId?: string }): Promise<InstructionSummary[]>;
  getInstruction(instructionId: string): Promise<Instruction>;
  acknowledgeInstruction(instructionId: string, body: AcknowledgementRequest): Promise<InstructionActionResult>;
  decideInstruction(instructionId: string, body: DecisionRequest): Promise<InstructionActionResult>;
  createLifecycleEvent(instructionId: string, body: CreateLifecycleEventRequest): Promise<InstructionActionResult>;
  reconcileInstruction(instructionId: string, body: ReconciliationRequest): Promise<InstructionActionResult>;
  getInstructionTimeline(instructionId: string): Promise<AuditEvent[]>;
  getDashboardSummary(): Promise<DashboardSummary>;
}

export class ApiProblem extends Error {
  readonly status: number;
  readonly code: string;
  readonly traceId?: string;

  constructor(problem: Partial<ErrorResponse> & { status?: number }) {
    super(problem.message ?? problem.title ?? "Request failed");
    this.name = "ApiProblem";
    this.status = problem.status ?? 500;
    this.code = problem.code ?? "UNKNOWN_ERROR";
    this.traceId = problem.traceId;
  }
}

const newIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const createHttpApiClient = (participantId: string): ApiClient => {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "");

  const request = async <T>(path: string, init: RequestInit = {}, isWrite = false): Promise<T> => {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        "X-Participant-Id": participantId,
        ...(isWrite ? { "Idempotency-Key": newIdempotencyKey() } : {}),
        ...init.headers,
      },
    });

    if (!response.ok) {
      let problem: Partial<ErrorResponse> = { status: response.status };
      try {
        problem = { ...problem, ...(await response.json()) };
      } catch {
        problem.message = response.statusText;
      }
      throw new ApiProblem(problem);
    }

    return response.json() as Promise<T>;
  };

  const post = <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }, true);

  return {
    getHealth: () => request("/health"),
    listModels: () => request("/models"),
    listModelVersions: (modelId) => request(`/models/${modelId}/versions`),
    createModelVersion: (modelId, body) => post(`/models/${modelId}/versions`, body),
    publishModelVersion: (modelVersionId, body) => post(`/model-versions/${modelVersionId}/publish`, body),
    listInstructions: (filters = {}) => {
      const query = new URLSearchParams();
      if (filters.status) query.set("status", filters.status);
      if (filters.modelId) query.set("modelId", filters.modelId);
      const suffix = query.size ? `?${query}` : "";
      return request(`/instructions${suffix}`);
    },
    getInstruction: (instructionId) => request(`/instructions/${instructionId}`),
    acknowledgeInstruction: (instructionId, body) => post(`/instructions/${instructionId}/acknowledgements`, body),
    decideInstruction: (instructionId, body) => post(`/instructions/${instructionId}/decisions`, body),
    createLifecycleEvent: (instructionId, body) => post(`/instructions/${instructionId}/lifecycle-events`, body),
    reconcileInstruction: (instructionId, body) => post(`/instructions/${instructionId}/reconciliations`, body),
    getInstructionTimeline: (instructionId) => request(`/instructions/${instructionId}/timeline`),
    getDashboardSummary: () => request("/dashboard/summary"),
  };
};

export const createApiClient = (participantId: string): ApiClient => {
  return import.meta.env.VITE_API_MODE === "http"
    ? createHttpApiClient(participantId)
    : createMockApiClient(participantId);
};
