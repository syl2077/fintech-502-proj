import { beforeEach, describe, expect, it } from "vitest";
import { createMockApiClient, resetMockData } from "./mock";
import { PARTICIPANTS } from "./domain";

describe("contract-compatible mock workflow", () => {
  beforeEach(() => resetMockData());

  it("preserves the publish-to-redemption-exception audit chain", async () => {
    const strategist = createMockApiClient(PARTICIPANTS[0].id);
    const platform = createMockApiClient(PARTICIPANTS[1].id);
    const operations = createMockApiClient(PARTICIPANTS[2].id);
    const [model] = await strategist.listModels();

    const version = await strategist.createModelVersion(model.id, {
      version: "2.1",
      effectiveAt: new Date(Date.now() + 86_400_000).toISOString(),
      rationale: "Contract test version.",
      allocations: [
        {
          productId: "ALT-PC-EVERGREEN-II",
          productName: "Evergreen Private Credit Fund II",
          assetClass: "PRIVATE_CREDIT",
          targetWeight: "1.000000",
          intentType: "COMMITMENT_TARGET",
        },
      ],
    });

    const published = await strategist.publishModelVersion(version.id, {
      recipientParticipantIds: [PARTICIPANTS[1].id],
      acknowledgementDueAt: new Date(Date.now() + 43_200_000).toISOString(),
    });
    const instructionId = published.instructionIds[0];

    expect((await platform.getInstruction(instructionId)).status).toBe("PUBLISHED");
    await platform.acknowledgeInstruction(instructionId, { comment: "Received." });
    expect((await platform.getInstruction(instructionId)).status).toBe("ACKNOWLEDGED");

    await platform.decideInstruction(instructionId, {
      decision: "APPROVE_WITH_EXCEPTION",
      reasonCode: "LIQUIDITY",
      comment: "Commitment capped.",
    });
    expect((await platform.getInstruction(instructionId)).status).toBe("APPROVED_WITH_EXCEPTION");

    await operations.createLifecycleEvent(instructionId, {
      eventType: "REDEMPTION",
      productId: "ALT-PC-EVERGREEN-II",
      effectiveAt: new Date().toISOString(),
      amount: "4800000.00",
      currency: "USD",
      externalReference: "RDM-TEST-001",
    });
    expect((await operations.getInstruction(instructionId)).status).toBe("IN_PROGRESS");

    await operations.reconcileInstruction(instructionId, {
      productId: "ALT-PC-EVERGREEN-II",
      asOfDate: new Date().toISOString().slice(0, 10),
      expectedAmount: "4800000.00",
      actualAmount: "1600000.00",
      currency: "USD",
      comment: "Gate applied; residual deferred.",
    });

    const completed = await operations.getInstruction(instructionId);
    expect(completed.status).toBe("IN_PROGRESS");
    expect(completed.reconciliations[0]?.status).toBe("VARIANCE");
    expect((await operations.getInstructionTimeline(instructionId)).map((event) => event.eventType)).toEqual([
      "MODEL_VERSION_PUBLISHED",
      "INSTRUCTION_ACKNOWLEDGED",
      "INSTRUCTION_DECIDED",
      "LIFECYCLE_EVENT_RECORDED",
      "RECONCILIATION_RECORDED",
    ]);
  });
});
