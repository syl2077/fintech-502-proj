import type { components } from "./schema";

export type ApiSchemas = components["schemas"];
export type ModelPortfolio = ApiSchemas["ModelPortfolio"];
export type ModelVersion = ApiSchemas["ModelVersion"];
export type AllocationInput = ApiSchemas["AllocationInput"];
export type CreateModelVersionRequest = ApiSchemas["CreateModelVersionRequest"];
export type PublishModelVersionRequest = ApiSchemas["PublishModelVersionRequest"];
export type PublishResult = ApiSchemas["PublishResult"];
export type Instruction = ApiSchemas["Instruction"];
export type InstructionSummary = ApiSchemas["InstructionSummary"];
export type InstructionStatus = ApiSchemas["InstructionStatus"];
export type AcknowledgementRequest = ApiSchemas["AcknowledgementRequest"];
export type DecisionRequest = ApiSchemas["DecisionRequest"];
export type CreateLifecycleEventRequest = ApiSchemas["CreateLifecycleEventRequest"];
export type ReconciliationRequest = ApiSchemas["ReconciliationRequest"];
export type InstructionActionResult = ApiSchemas["InstructionActionResult"];
export type AuditEvent = ApiSchemas["AuditEvent"];
export type DashboardSummary = ApiSchemas["DashboardSummary"];
export type ErrorResponse = ApiSchemas["ErrorResponse"];

export type WorkspaceRole = "strategist" | "platform" | "operations";

export interface ParticipantContext {
  id: string;
  role: WorkspaceRole;
  label: string;
  organization: string;
  initials: string;
}

export const PARTICIPANTS: ParticipantContext[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    role: "strategist",
    label: "Portfolio manager",
    organization: "Redwood Portfolio Solutions",
    initials: "RP",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    role: "platform",
    label: "Investor & advisor",
    organization: "Harbor Private Wealth",
    initials: "HW",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    role: "operations",
    label: "Alternative fund operations",
    organization: "Atlas Fund Services",
    initials: "AF",
  },
];

export const DEFAULT_PARTICIPANT = PARTICIPANTS[0];
