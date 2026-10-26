import {
  ArrowLeft,
  Check,
  CircleDot,
  FileCheck2,
  Landmark,
  Link2,
  Scale,
  Send,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "../api/client";
import type { AuditEvent, DecisionRequest, Instruction, ParticipantContext } from "../api/domain";
import { PARTICIPANTS } from "../api/domain";
import { ErrorState, LoadingState } from "../components/PageState";
import { StatusBadge } from "../components/StatusBadge";
import { formatDate, formatDateTime, formatMoney, formatPercent, humanize } from "../format";

interface InstructionDetailPageProps {
  api: ApiClient;
  instructionId: string;
  participant: ParticipantContext;
  onBack: () => void;
  onToast: (message: string) => void;
}

const eventLabels: Record<AuditEvent["eventType"], string> = {
  MODEL_VERSION_PUBLISHED: "Model version published",
  INSTRUCTION_ACKNOWLEDGED: "Instruction acknowledged",
  INSTRUCTION_DECIDED: "Review decision recorded",
  LIFECYCLE_EVENT_RECORDED: "Lifecycle event recorded",
  RECONCILIATION_RECORDED: "Reconciliation recorded",
};

export function InstructionDetailPage({ api, instructionId, participant, onBack, onToast }: InstructionDetailPageProps) {
  const [instruction, setInstruction] = useState<Instruction | null>(null);
  const [timeline, setTimeline] = useState<AuditEvent[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [decision, setDecision] = useState<DecisionRequest["decision"]>("APPROVE_WITH_EXCEPTION");
  const [reasonCode, setReasonCode] = useState<DecisionRequest["reasonCode"]>("LIQUIDITY");
  const [comment, setComment] = useState("Commitment capped pending the next liquidity review.");
  const [callAmount, setCallAmount] = useState("500000.00");
  const [expectedAmount, setExpectedAmount] = useState("500000.00");
  const [actualAmount, setActualAmount] = useState("485000.00");

  const load = useCallback(async () => {
    setError("");
    try {
      const [nextInstruction, nextTimeline] = await Promise.all([
        api.getInstruction(instructionId),
        api.getInstructionTimeline(instructionId),
      ]);
      setInstruction({ ...nextInstruction });
      setTimeline(nextTimeline);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unexpected error");
    }
  }, [api, instructionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const workflow = useMemo(() => {
    const reached = new Set<string>(["PUBLISHED"]);
    if (instruction && instruction.status !== "PUBLISHED") reached.add("ACKNOWLEDGED");
    if (instruction?.decision) reached.add("DECIDED");
    if (instruction?.lifecycleEvents.length) reached.add("LIFECYCLE");
    if (instruction?.reconciliations.length) reached.add("RECONCILIATION");
    return reached;
  }, [instruction]);

  const runAction = async (label: string, task: () => Promise<unknown>, success: string) => {
    setBusy(label);
    setError("");
    try {
      await task();
      await load();
      onToast(success);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Action failed");
    } finally {
      setBusy("");
    }
  };

  if (error && !instruction) return <ErrorState message={error} onRetry={load} />;
  if (!instruction) return <LoadingState label="Loading instruction record" />;

  const product = instruction.modelVersion.allocations.find((item) => item.assetClass.startsWith("PRIVATE"))
    ?? instruction.modelVersion.allocations[0];
  const recipient = PARTICIPANTS.find((item) => item.id === instruction.recipientParticipantId);
  const canReview = participant.role === "platform";
  const canOperate = participant.role === "operations";
  const decisionReady = ["ACKNOWLEDGED", "UNDER_REVIEW"].includes(instruction.status);
  const operationReady = ["APPROVED", "APPROVED_WITH_EXCEPTION", "IN_PROGRESS"].includes(instruction.status);
  const decisionStatus = instruction.decision?.decision === "APPROVE"
    ? "APPROVED"
    : instruction.decision?.decision === "REJECT"
      ? "REJECTED"
      : "APPROVED_WITH_EXCEPTION";

  return (
    <div className="page-enter detail-page">
      <button className="back-button" onClick={onBack} type="button"><ArrowLeft size={15} /> Back to inbox</button>

      <section className="detail-heading">
        <div>
          <div className="detail-kicker">
            <span>INSTRUCTION {instruction.id.slice(0, 8).toUpperCase()}</span>
            <StatusBadge status={instruction.status} />
          </div>
          <h1>{instruction.modelName}</h1>
          <p>Version {instruction.version} · Effective {formatDate(instruction.modelVersion.effectiveAt)}</p>
        </div>
        <div className="detail-deadline">
          <span>ACKNOWLEDGEMENT DUE</span>
          <strong>{formatDateTime(instruction.dueAt)}</strong>
          <small>{new Date(instruction.dueAt) < new Date() ? "Past due" : "Within operating window"}</small>
        </div>
      </section>

      {error ? <ErrorState message={error} /> : null}

      <section className="workflow-rail" aria-label="Instruction lifecycle">
        {[
          ["PUBLISHED", "Published"],
          ["ACKNOWLEDGED", "Acknowledged"],
          ["DECIDED", "Decision"],
          ["LIFECYCLE", "Lifecycle"],
          ["RECONCILIATION", "Reconciliation"],
        ].map(([key, label], index) => (
          <div className={workflow.has(key) ? "workflow-step reached" : "workflow-step"} key={key}>
            <span>{workflow.has(key) ? <Check size={13} /> : index + 1}</span>
            <strong>{label}</strong>
          </div>
        ))}
      </section>

      <div className="detail-layout">
        <div className="detail-main-column">
          <section className="detail-section">
            <div className="section-heading-row">
              <div><p className="eyebrow">AUTHORITATIVE VERSION</p><h2>Allocation instruction</h2></div>
              <span className="immutable-label"><FileCheck2 size={14} /> Published record</span>
            </div>
            <div className="instruction-meta-grid">
              <div><span>Strategist</span><strong>Northstar Asset Management</strong></div>
              <div><span>Recipient</span><strong>{recipient?.organization ?? "Unknown participant"}</strong></div>
              <div><span>Version</span><strong>{instruction.version}</strong></div>
              <div><span>Effective</span><strong>{formatDateTime(instruction.modelVersion.effectiveAt)}</strong></div>
            </div>
            <p className="rationale-copy">{instruction.modelVersion.rationale}</p>
            <div className="allocation-readonly">
              <div className="allocation-header"><span>Product</span><span>Asset class</span><span>Intent</span><span>Weight</span></div>
              {instruction.modelVersion.allocations.map((allocation) => (
                <div className="allocation-display-row" key={allocation.productId}>
                  <span><strong>{allocation.productName}</strong><small>{allocation.productId}</small></span>
                  <span>{humanize(allocation.assetClass)}</span>
                  <span>{humanize(allocation.intentType)}</span>
                  <strong>{formatPercent(allocation.targetWeight)}</strong>
                </div>
              ))}
            </div>
          </section>

          {instruction.decision ? (
            <section className="detail-section decision-record">
              <div className="section-heading-row">
                <div><p className="eyebrow">RECIPIENT DECISION</p><h2>{humanize(instruction.decision.decision)}</h2></div>
                <StatusBadge status={decisionStatus} />
              </div>
              <dl>
                <div><dt>Reason code</dt><dd>{humanize(instruction.decision.reasonCode)}</dd></div>
                <div><dt>Decided at</dt><dd>{formatDateTime(instruction.decision.decidedAt)}</dd></div>
                <div className="decision-comment"><dt>Recorded rationale</dt><dd>{instruction.decision.comment || "No comment provided."}</dd></div>
              </dl>
            </section>
          ) : null}

          {canReview && instruction.status === "PUBLISHED" ? (
            <section className="action-panel">
              <div><p className="eyebrow">REQUIRED ACTION</p><h2>Confirm receipt of this instruction</h2><p>Acknowledgement records receipt only; it does not imply approval.</p></div>
              <button className="primary-button" disabled={!!busy} type="button" onClick={() => runAction("ack", () => api.acknowledgeInstruction(instruction.id, { comment: "Received through WIS Rail." }), "Instruction acknowledged")}>Acknowledge receipt <ArrowRightIcon /></button>
            </section>
          ) : null}

          {canReview && decisionReady ? (
            <section className="action-panel stacked-action">
              <div><p className="eyebrow">REVIEW DECISION</p><h2>Record the platform disposition</h2><p>The reason and comment become part of the immutable timeline.</p></div>
              <div className="action-form-grid">
                <label><span>Decision</span><select value={decision} onChange={(event) => setDecision(event.target.value as DecisionRequest["decision"])}><option value="APPROVE">Approve</option><option value="APPROVE_WITH_EXCEPTION">Approve with exception</option><option value="REJECT">Reject</option></select></label>
                <label><span>Reason</span><select value={reasonCode} onChange={(event) => setReasonCode(event.target.value as DecisionRequest["reasonCode"])}><option value="NONE">None</option><option value="ELIGIBILITY">Eligibility</option><option value="LIQUIDITY">Liquidity</option><option value="PRODUCT_RESTRICTION">Product restriction</option><option value="TIMING">Timing</option><option value="DATA_QUALITY">Data quality</option><option value="OTHER">Other</option></select></label>
                <label className="wide-field"><span>Recorded rationale</span><textarea rows={3} value={comment} onChange={(event) => setComment(event.target.value)} /></label>
              </div>
              <button className="primary-button" disabled={!!busy} type="button" onClick={() => runAction("decision", () => api.decideInstruction(instruction.id, { decision, reasonCode, comment }), "Review decision recorded")}>Record decision <Send size={15} /></button>
            </section>
          ) : null}

          {canOperate && operationReady ? (
            <section className="action-panel stacked-action operations-panel">
              <div><p className="eyebrow">LIFECYCLE PROCESSING</p><h2>Record capital activity</h2><p>For the MVP, the UI exposes capital calls while the contract retains all supported event types.</p></div>
              <div className="action-form-grid">
                <label><span>Product</span><input value={product.productName} disabled /></label>
                <label><span>Capital call amount (USD)</span><input type="number" value={callAmount} onChange={(event) => setCallAmount(event.target.value)} /></label>
              </div>
              <button className="primary-button" disabled={!!busy} type="button" onClick={() => runAction("call", () => api.createLifecycleEvent(instruction.id, { eventType: "CAPITAL_CALL", productId: product.productId, effectiveAt: new Date().toISOString(), amount: Number(callAmount).toFixed(2), currency: "USD", externalReference: `CALL-${Date.now().toString().slice(-6)}` }), "Capital call recorded")}>Record capital call <Landmark size={15} /></button>
            </section>
          ) : null}

          {canOperate && instruction.lifecycleEvents.length > 0 && instruction.status !== "RECONCILED" ? (
            <section className="action-panel stacked-action">
              <div><p className="eyebrow">RECONCILIATION</p><h2>Compare expected and actual activity</h2><p>A non-zero variance remains visible and keeps the instruction in progress.</p></div>
              <div className="action-form-grid">
                <label><span>Expected amount</span><input type="number" value={expectedAmount} onChange={(event) => setExpectedAmount(event.target.value)} /></label>
                <label><span>Actual amount</span><input type="number" value={actualAmount} onChange={(event) => setActualAmount(event.target.value)} /></label>
              </div>
              <button className="primary-button" disabled={!!busy} type="button" onClick={() => runAction("reconcile", () => api.reconcileInstruction(instruction.id, { productId: product.productId, asOfDate: new Date().toISOString().slice(0, 10), expectedAmount: Number(expectedAmount).toFixed(2), actualAmount: Number(actualAmount).toFixed(2), currency: "USD", comment: "Compared with fund administrator notice." }), "Reconciliation recorded")}>Record reconciliation <Scale size={15} /></button>
            </section>
          ) : null}

          {instruction.lifecycleEvents.length ? (
            <section className="detail-section">
              <div className="section-heading-row"><div><p className="eyebrow">ALTERNATIVE LIFECYCLE</p><h2>Recorded activity</h2></div></div>
              <div className="activity-ledger">
                {instruction.lifecycleEvents.map((event) => (
                  <div key={event.id}><span><CircleDot size={14} /><strong>{humanize(event.eventType)}</strong><small>{event.externalReference || "No external reference"}</small></span><span><strong>{formatMoney(event.amount, event.currency)}</strong><small>{formatDateTime(event.effectiveAt)}</small></span></div>
                ))}
                {instruction.reconciliations.map((record) => (
                  <div key={record.id}><span><Scale size={14} /><strong>Reconciliation · {humanize(record.status)}</strong><small>As of {formatDate(record.asOfDate)}</small></span><span><strong className={record.status === "VARIANCE" ? "overdue" : ""}>{formatMoney(record.variance, record.currency)} variance</strong><small>Actual {formatMoney(record.actualAmount, record.currency)}</small></span></div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="audit-panel">
          <div className="audit-heading"><Link2 size={15} /><div><p className="eyebrow">MIRROR LEDGER</p><h2>Audit timeline</h2></div></div>
          <p className="audit-intro">Every material action is linked back to the originating instruction.</p>
          <div className="timeline">
            {[...timeline].reverse().map((event, index) => {
              const actor = PARTICIPANTS.find((item) => item.id === event.actorParticipantId);
              return (
                <div className="timeline-event" key={event.eventId} style={{ animationDelay: `${index * 60}ms` }}>
                  <span className="timeline-node" />
                  <time>{formatDateTime(event.occurredAt)}</time>
                  <strong>{eventLabels[event.eventType]}</strong>
                  <p>{actor?.organization ?? "System participant"}</p>
                  <small>{event.eventId.slice(0, 8)}</small>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ArrowRightIcon() {
  return <span aria-hidden="true">→</span>;
}
