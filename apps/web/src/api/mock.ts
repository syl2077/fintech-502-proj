import type { ApiClient } from "./client";
import type {
  AuditEvent,
  CreateLifecycleEventRequest,
  CreateModelVersionRequest,
  DecisionRequest,
  Instruction,
  InstructionActionResult,
  InstructionStatus,
  ModelPortfolio,
  ModelVersion,
  PublishModelVersionRequest,
  ReconciliationRequest,
} from "./domain";
import { PARTICIPANTS } from "./domain";

const MODEL_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VERSION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PRODUCT_ID = "ALT-PC-EVERGREEN-II";

const now = () => new Date().toISOString();
const relativeIso = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const makeId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `00000000-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, "0")}`;
};
const wait = () => new Promise((resolve) => setTimeout(resolve, 160));

const model: ModelPortfolio = {
  id: MODEL_ID,
  name: "Harbor Alternatives Liquidity Model",
  description: "Alternative-investment allocation with explicit liquidity-bucket controls.",
  strategistParticipantId: PARTICIPANTS[0].id,
  createdAt: relativeIso(-720),
};

const publishedVersion: ModelVersion = {
  id: VERSION_ID,
  modelId: MODEL_ID,
  version: "2.0",
  effectiveAt: relativeIso(72),
  status: "PUBLISHED",
  rationale: "Preserve the Q4 liquidity bucket while maintaining the strategic private-credit allocation.",
  allocations: [
    {
      productId: PRODUCT_ID,
      productName: "Evergreen Private Credit Fund II",
      assetClass: "PRIVATE_CREDIT",
      targetWeight: "0.300000",
      intentType: "COMMITMENT_TARGET",
    },
    {
      productId: "ALT-PE-SECONDARY-III",
      productName: "Secondary Opportunities Fund III",
      assetClass: "PRIVATE_EQUITY",
      targetWeight: "0.200000",
      intentType: "COMMITMENT_TARGET",
    },
    {
      productId: "CASH-USD-01",
      productName: "Treasury Liquidity Sleeve",
      assetClass: "CASH",
      targetWeight: "0.500000",
      intentType: "TARGET_HOLDING",
    },
  ],
  createdAt: relativeIso(-48),
  publishedAt: relativeIso(-36),
};

const makeInstruction = (
  id: string,
  status: InstructionStatus,
  version: string,
  dueOffset: number,
): Instruction => ({
  id,
  modelId: MODEL_ID,
  modelVersionId: VERSION_ID,
  modelName: model.name,
  version,
  recipientParticipantId: PARTICIPANTS[1].id,
  status,
  dueAt: relativeIso(dueOffset),
  unresolvedExceptionCount: status === "APPROVED_WITH_EXCEPTION" ? 1 : 0,
  updatedAt: relativeIso(-Math.max(1, Math.abs(dueOffset) / 2)),
  modelVersion: publishedVersion,
  lifecycleEvents: [],
  reconciliations: [],
});

const initialInstructions: Instruction[] = [
  makeInstruction("c1111111-1111-4111-8111-111111111111", "PUBLISHED", "2.0", 18),
  {
    ...makeInstruction("c2222222-2222-4222-8222-222222222222", "APPROVED_WITH_EXCEPTION", "1.9", -6),
    decision: {
      decision: "APPROVE_WITH_EXCEPTION",
      reasonCode: "LIQUIDITY",
      comment: "Redemption terms require confirmation before the Q4 liquidity bucket can be treated as available.",
      actorParticipantId: PARTICIPANTS[1].id,
      decidedAt: relativeIso(-30),
    },
  },
  {
    ...makeInstruction("c3333333-3333-4333-8333-333333333333", "RECONCILED", "1.8", -96),
    unresolvedExceptionCount: 0,
    lifecycleEvents: [
      {
        id: "d1111111-1111-4111-8111-111111111111",
        eventType: "DISTRIBUTION",
        productId: PRODUCT_ID,
        effectiveAt: relativeIso(-120),
        amount: "500000.00",
        currency: "USD",
        externalReference: "DST-2026-014",
        recordedAt: relativeIso(-121),
        actorParticipantId: PARTICIPANTS[2].id,
      },
    ],
    reconciliations: [
      {
        id: "e1111111-1111-4111-8111-111111111111",
        productId: PRODUCT_ID,
        asOfDate: new Date().toISOString().slice(0, 10),
        expectedAmount: "500000.00",
        actualAmount: "500000.00",
        currency: "USD",
        comment: "Matched to administrator notice.",
        variance: "0.00",
        status: "MATCHED",
        recordedAt: relativeIso(-72),
      },
    ],
  },
];

const seedAudit = (instruction: Instruction): AuditEvent[] => {
  const events: AuditEvent[] = [
    {
      eventId: makeId(),
      instructionId: instruction.id,
      eventType: "MODEL_VERSION_PUBLISHED",
      actorParticipantId: PARTICIPANTS[0].id,
      occurredAt: relativeIso(-36),
      payload: { version: instruction.version, modelId: instruction.modelId },
    },
  ];
  if (instruction.status !== "PUBLISHED") {
    events.push({
      eventId: makeId(),
      instructionId: instruction.id,
      eventType: "INSTRUCTION_ACKNOWLEDGED",
      actorParticipantId: PARTICIPANTS[1].id,
      occurredAt: relativeIso(-34),
      payload: { channel: "WIS_RAIL" },
    });
  }
  if (instruction.decision) {
    events.push({
      eventId: makeId(),
      instructionId: instruction.id,
      eventType: "INSTRUCTION_DECIDED",
      actorParticipantId: PARTICIPANTS[1].id,
      occurredAt: instruction.decision.decidedAt,
      payload: { decision: instruction.decision.decision, reasonCode: instruction.decision.reasonCode },
    });
  }
  instruction.lifecycleEvents.forEach((event) => {
    events.push({
      eventId: makeId(),
      instructionId: instruction.id,
      eventType: "LIFECYCLE_EVENT_RECORDED",
      actorParticipantId: event.actorParticipantId,
      occurredAt: event.recordedAt,
      payload: { eventType: event.eventType, amount: event.amount, currency: event.currency },
    });
  });
  instruction.reconciliations.forEach((record) => {
    events.push({
      eventId: makeId(),
      instructionId: instruction.id,
      eventType: "RECONCILIATION_RECORDED",
      actorParticipantId: PARTICIPANTS[2].id,
      occurredAt: record.recordedAt,
      payload: { status: record.status, variance: record.variance },
    });
  });
  return events.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
};

const clone = <T,>(value: T): T => structuredClone(value);

let versions: ModelVersion[] = [clone(publishedVersion)];
let instructions: Instruction[] = clone(initialInstructions);
let auditByInstruction = new Map(instructions.map((item) => [item.id, seedAudit(item)]));

const actionResult = (instruction: Instruction, eventId: string): InstructionActionResult => ({
  instructionId: instruction.id,
  status: instruction.status,
  eventId,
  occurredAt: now(),
});

const findInstruction = (instructionId: string) => {
  const instruction = instructions.find((item) => item.id === instructionId);
  if (!instruction) throw new Error("Instruction not found");
  return instruction;
};

const appendAudit = (
  instruction: Instruction,
  eventType: AuditEvent["eventType"],
  actorParticipantId: string,
  payload: Record<string, unknown>,
) => {
  const event: AuditEvent = {
    eventId: makeId(),
    instructionId: instruction.id,
    eventType,
    actorParticipantId,
    occurredAt: now(),
    payload,
  };
  auditByInstruction.set(instruction.id, [...(auditByInstruction.get(instruction.id) ?? []), event]);
  return event;
};

export const resetMockData = () => {
  versions = [clone(publishedVersion)];
  instructions = clone(initialInstructions);
  auditByInstruction = new Map(instructions.map((item) => [item.id, seedAudit(item)]));
};

export const createMockApiClient = (participantId: string): ApiClient => ({
  async getHealth() {
    await wait();
    return { status: "ok" };
  },
  async listModels() {
    await wait();
    return [model];
  },
  async listModelVersions(modelId) {
    await wait();
    return versions.filter((item) => item.modelId === modelId);
  },
  async createModelVersion(modelId: string, body: CreateModelVersionRequest) {
    await wait();
    const total = body.allocations.reduce((sum, item) => sum + Number(item.targetWeight), 0);
    if (Math.abs(total - 1) > 0.000001) throw new Error("Target weights must total 100%.");
    const version: ModelVersion = {
      id: makeId(),
      modelId,
      status: "DRAFT",
      createdAt: now(),
      ...body,
    };
    versions = [version, ...versions];
    return version;
  },
  async publishModelVersion(modelVersionId: string, body: PublishModelVersionRequest) {
    await wait();
    const version = versions.find((item) => item.id === modelVersionId);
    if (!version) throw new Error("Model version not found");
    version.status = "PUBLISHED";
    version.publishedAt = now();
    const instructionIds = body.recipientParticipantIds.map((recipientParticipantId) => {
      const instruction: Instruction = {
        id: makeId(),
        modelId: version.modelId,
        modelVersionId: version.id,
        modelName: model.name,
        version: version.version,
        recipientParticipantId,
        status: "PUBLISHED",
        dueAt: body.acknowledgementDueAt,
        unresolvedExceptionCount: 0,
        updatedAt: now(),
        modelVersion: version,
        lifecycleEvents: [],
        reconciliations: [],
      };
      instructions = [instruction, ...instructions];
      appendAudit(instruction, "MODEL_VERSION_PUBLISHED", participantId, {
        version: version.version,
        modelId: version.modelId,
      });
      return instruction.id;
    });
    return { modelVersion: version, instructionIds };
  },
  async listInstructions(filters = {}) {
    await wait();
    const role = PARTICIPANTS.find((item) => item.id === participantId)?.role;
    return instructions.filter((item) => {
      const visible = role === "strategist" || role === "operations" || item.recipientParticipantId === participantId;
      return visible && (!filters.status || item.status === filters.status) && (!filters.modelId || item.modelId === filters.modelId);
    });
  },
  async getInstruction(instructionId) {
    await wait();
    return findInstruction(instructionId);
  },
  async acknowledgeInstruction(instructionId, body) {
    await wait();
    const instruction = findInstruction(instructionId);
    instruction.status = "ACKNOWLEDGED";
    instruction.updatedAt = now();
    const event = appendAudit(instruction, "INSTRUCTION_ACKNOWLEDGED", participantId, body);
    return actionResult(instruction, event.eventId);
  },
  async decideInstruction(instructionId, body: DecisionRequest) {
    await wait();
    const instruction = findInstruction(instructionId);
    instruction.status = body.decision === "APPROVE" ? "APPROVED" : body.decision === "REJECT" ? "REJECTED" : "APPROVED_WITH_EXCEPTION";
    instruction.unresolvedExceptionCount = body.decision === "APPROVE_WITH_EXCEPTION" ? 1 : 0;
    instruction.updatedAt = now();
    instruction.decision = { ...body, actorParticipantId: participantId, decidedAt: now() };
    const event = appendAudit(instruction, "INSTRUCTION_DECIDED", participantId, body);
    return actionResult(instruction, event.eventId);
  },
  async createLifecycleEvent(instructionId, body: CreateLifecycleEventRequest) {
    await wait();
    const instruction = findInstruction(instructionId);
    instruction.status = "IN_PROGRESS";
    instruction.updatedAt = now();
    instruction.lifecycleEvents.push({
      ...body,
      id: makeId(),
      recordedAt: now(),
      actorParticipantId: participantId,
    });
    const event = appendAudit(instruction, "LIFECYCLE_EVENT_RECORDED", participantId, body);
    return actionResult(instruction, event.eventId);
  },
  async reconcileInstruction(instructionId, body: ReconciliationRequest) {
    await wait();
    const instruction = findInstruction(instructionId);
    const variance = Number(body.actualAmount) - Number(body.expectedAmount);
    const matched = Math.abs(variance) < 0.005;
    instruction.status = matched ? "RECONCILED" : "IN_PROGRESS";
    instruction.updatedAt = now();
    instruction.reconciliations.push({
      ...body,
      id: makeId(),
      variance: variance.toFixed(2),
      status: matched ? "MATCHED" : "VARIANCE",
      recordedAt: now(),
    });
    const event = appendAudit(instruction, "RECONCILIATION_RECORDED", participantId, {
      ...body,
      variance: variance.toFixed(2),
      status: matched ? "MATCHED" : "VARIANCE",
    });
    return actionResult(instruction, event.eventId);
  },
  async getInstructionTimeline(instructionId) {
    await wait();
    return auditByInstruction.get(instructionId) ?? [];
  },
  async getDashboardSummary() {
    await wait();
    const reconciled = instructions.filter((item) => item.status === "RECONCILED").length;
    return {
      openInstructions: instructions.filter((item) => !["RECONCILED", "REJECTED"].includes(item.status)).length,
      overdueAcknowledgements: instructions.filter((item) => item.status === "PUBLISHED" && new Date(item.dueAt) < new Date()).length,
      unresolvedExceptions: instructions.reduce((total, item) => total + (item.unresolvedExceptionCount ?? 0), 0),
      reconciliationRate: (reconciled / instructions.length).toFixed(6),
      medianPublishToAcknowledgeMinutes: 87,
    };
  },
});
