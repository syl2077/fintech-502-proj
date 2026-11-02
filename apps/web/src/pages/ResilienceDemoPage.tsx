import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  FileWarning,
  Fingerprint,
  Layers3,
  Link2,
  LockKeyhole,
  Network,
  ShieldCheck,
  Split,
  TimerOff,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "../api/client";
import type { AuditEvent, ParticipantContext } from "../api/domain";
import type { AppView, ScenarioPhase } from "../App";
import {
  PERSPECTIVES,
  REDEMPTION_EVENT,
  REDEMPTION_RECONCILIATION,
  SCENARIO,
  SCENARIO_INSTRUCTION_ID,
  TERM_COMPARISON,
} from "../demoScenario";
import { formatDateTime, humanize } from "../format";

interface ResilienceDemoPageProps {
  api: ApiClient;
  participant: ParticipantContext;
  phase: ScenarioPhase;
  view: AppView;
  onNavigate: (view: AppView) => void;
  onPhaseChange: (phase: ScenarioPhase) => void;
  onToast: (message: string) => void;
}

const eventDescriptions: Record<AuditEvent["eventType"], string> = {
  MODEL_VERSION_PUBLISHED: "Portfolio intent published",
  INSTRUCTION_ACKNOWLEDGED: "Recipient acknowledged record",
  INSTRUCTION_DECIDED: "Terms review recorded",
  LIFECYCLE_EVENT_RECORDED: "Redemption request recorded",
  RECONCILIATION_RECORDED: "Executable amount reconciled",
};

export function ResilienceDemoPage({
  api,
  participant,
  phase,
  view,
  onNavigate,
  onPhaseChange,
  onToast,
}: ResilienceDemoPageProps) {
  const [timeline, setTimeline] = useState<AuditEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadTimeline = useCallback(async () => {
    try {
      setTimeline(await api.getInstructionTimeline(SCENARIO_INSTRUCTION_ID));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the control record");
    }
  }, [api]);

  useEffect(() => {
    void loadTimeline();
  }, [loadTimeline]);

  const runBreakdown = async () => {
    setBusy(true);
    setError("");
    try {
      await api.createLifecycleEvent(SCENARIO_INSTRUCTION_ID, REDEMPTION_EVENT);
      onPhaseChange("breakdown");
      await loadTimeline();
      onToast("Breakdown detected: governing terms conflict with the submitted request");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Simulation failed");
    } finally {
      setBusy(false);
    }
  };

  const applyControls = async () => {
    setBusy(true);
    setError("");
    try {
      await api.reconcileInstruction(SCENARIO_INSTRUCTION_ID, REDEMPTION_RECONCILIATION);
      onPhaseChange("resolved");
      await loadTimeline();
      onToast("Shared terms applied; executable amount and residual are now synchronized");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Control application failed");
    } finally {
      setBusy(false);
    }
  };

  if (view === "perspectives") {
    return <ParticipantImpact participant={participant} phase={phase} onNavigate={onNavigate} />;
  }

  if (view === "controls") {
    return <SharedControls phase={phase} timeline={timeline} onNavigate={onNavigate} />;
  }

  return (
    <StressScenario
      busy={busy}
      error={error}
      phase={phase}
      onApplyControls={applyControls}
      onNavigate={onNavigate}
      onRunBreakdown={runBreakdown}
    />
  );
}
interface StressScenarioProps {
  busy: boolean;
  error: string;
  phase: ScenarioPhase;
  onApplyControls: () => void;
  onNavigate: (view: AppView) => void;
  onRunBreakdown: () => void;
}

function StressScenario({ busy, error, phase, onApplyControls, onNavigate, onRunBreakdown }: StressScenarioProps) {
  const phaseLabel = phase === "ready" ? "Ready to simulate" : phase === "breakdown" ? "Breakdown confirmed" : "Controlled outcome";

  return (
    <div className={`resilience-page scenario-${phase}`}>
      <section className="demo-heading page-enter">
        <div>
          <p className="eyebrow">Q4 REDEMPTION STRESS SCENARIO</p>
          <h1>One redemption request. Three versions of the truth.</h1>
          <p>
            Test how a stale redemption window and an unrecorded liquidity gate propagate across an alternative-investment lifecycle.
          </p>
        </div>
        <div className={`scenario-state state-${phase}`}>
          <span className="state-pulse" />
          <small>SCENARIO STATE</small>
          <strong>{phaseLabel}</strong>
        </div>
      </section>

      <section className="scenario-facts" aria-label="Scenario facts">
        <div><span>Redemption request</span><strong>{SCENARIO.requestAmount}</strong><small>{SCENARIO.requestTimestamp}</small></div>
        <div><span>Platform cutoff</span><strong>{SCENARIO.platformCutoff}</strong><small>Displayed to advisor</small></div>
        <div className={phase === "ready" ? "" : "fact-alert"}><span>Governing cutoff</span><strong>{SCENARIO.governingCutoff}</strong><small>{SCENARIO.noticePeriod} notice</small></div>
        <div className={phase === "ready" ? "" : "fact-alert"}><span>Fund-level gate</span><strong>{SCENARIO.gate}</strong><small>{SCENARIO.nextWindowCapacity} capacity</small></div>
      </section>

      <section className="handoff-section">
        <div className="section-title-line">
          <div><p className="eyebrow">WHERE THE PROCESS BREAKS</p><h2>Follow the request across the handoff</h2></div>
          <span>Scenario ID · RDM-2026-Q4-1842</span>
        </div>

        <div className="handoff-track" aria-label="Redemption handoff">
          <article className="handoff-node">
            <span className="node-index">01</span>
            <WalletCards size={19} />
            <small>INVESTOR / ADVISOR</small>
            <h3>Request submitted</h3>
            <p>{SCENARIO.requestAmount} expected for a December liquidity need.</p>
          </article>
          <ArrowRight className="handoff-arrow" size={18} />
          <article className={`handoff-node ${phase === "ready" ? "" : "node-risk"}`}>
            <span className="node-index">02</span>
            <CalendarClock size={19} />
            <small>WEALTH PLATFORM</small>
            <h3>Stale terms pass validation</h3>
            <p>Monthly liquidity and an Oct 28 cutoff appear executable.</p>
          </article>
          <ArrowRight className="handoff-arrow" size={18} />
          <article className={`handoff-node ${phase === "ready" ? "" : "node-break"}`}>
            <span className="node-index">03</span>
            <TimerOff size={19} />
            <small>FUND OPERATIONS</small>
            <h3>Governing terms reject the assumption</h3>
            <p>The window closed Oct 24 and a 5% quarterly gate applies.</p>
          </article>
          <ArrowRight className="handoff-arrow" size={18} />
          <article className={`handoff-node ${phase === "ready" ? "" : phase === "resolved" ? "node-resolved" : "node-risk"}`}>
            <span className="node-index">04</span>
            <Layers3 size={19} />
            <small>PORTFOLIO MODEL</small>
            <h3>{phase === "resolved" ? "Liquidity bucket corrected" : "Cash expectation remains overstated"}</h3>
            <p>{phase === "resolved" ? "$1.6m executable; $3.2m explicitly deferred." : "$4.8m remains in the expected Q4 cash bucket."}</p>
          </article>
        </div>
      </section>

      <section className={`simulation-panel simulation-${phase}`} aria-live="polite">
        <div className="simulation-icon">
          {phase === "ready" ? <Split size={24} /> : phase === "breakdown" ? <AlertTriangle size={24} /> : <ShieldCheck size={24} />}
        </div>
        <div className="simulation-copy">
          <p className="eyebrow">{phase === "ready" ? "TEST THE HANDOFF" : phase === "breakdown" ? "FAILURE SIGNALS" : "SYNCHRONIZED OUTCOME"}</p>
          <h2>
            {phase === "ready"
              ? "Release the request using the platform's current terms."
              : phase === "breakdown"
                ? "The request is late, gated, and still counted as available cash."
                : "Every party now sees the same executable amount and next action."}
          </h2>
          <p>
            {phase === "ready"
              ? "The simulation records a contract-compatible redemption event, then checks the request against the governing record."
              : phase === "breakdown"
                ? "The window mismatch delays the request; the 5% gate limits the next window to $1.6m and leaves a $3.2m liquidity gap."
                : "The shared record preserves the $4.8m request, records $1.6m as executable, and carries the $3.2m residual forward."}
          </p>
          {error ? <span className="simulation-error">{error}</span> : null}
        </div>
        <div className="simulation-action">
          {phase === "ready" ? (
            <button className="demo-primary-button" type="button" disabled={busy} onClick={onRunBreakdown}>
              Run breakdown simulation <ArrowRight size={15} />
            </button>
          ) : phase === "breakdown" ? (
            <button className="demo-primary-button" type="button" disabled={busy} onClick={onApplyControls}>
              Apply shared controls <ShieldCheck size={15} />
            </button>
          ) : (
            <button className="demo-secondary-button" type="button" onClick={() => onNavigate("controls")}>
              Review control record <ArrowRight size={15} />
            </button>
          )}
        </div>
      </section>

      {phase !== "ready" ? (
        <section className="failure-strip page-enter" aria-label="Detected breakdowns">
          <div><Clock3 size={17} /><span><small>TIMING</small><strong>4 days past governing cutoff</strong></span></div>
          <div><FileWarning size={17} /><span><small>TERMS</small><strong>Monthly vs quarterly liquidity</strong></span></div>
          <div><CircleDollarSign size={17} /><span><small>LIQUIDITY</small><strong>{SCENARIO.deferredAmount} deferred by gate</strong></span></div>
        </section>
      ) : null}
    </div>
  );
}

function ParticipantImpact({ participant, phase, onNavigate }: { participant: ParticipantContext; phase: ScenarioPhase; onNavigate: (view: AppView) => void }) {
  const activePerspective = useMemo(
    () => PERSPECTIVES.find((item) => item.role === participant.role) ?? PERSPECTIVES[0],
    [participant.role],
  );

  return (
    <div className="resilience-page page-enter">
      <section className="demo-heading compact-demo-heading">
        <div>
          <p className="eyebrow">PARTICIPANT IMPACT</p>
          <h1>The same failure lands differently on each party.</h1>
          <p>Use the participant switcher above to inspect what each party knows, assumes, and must resolve.</p>
        </div>
        <UsersRound size={30} strokeWidth={1.4} />
      </section>

      <section className="active-perspective">
        <div className="perspective-identity">
          <span>{participant.initials}</span>
          <div><small>CURRENT PERSPECTIVE</small><strong>{participant.organization}</strong><p>{activePerspective.shortLabel}</p></div>
        </div>
        <div className="perspective-statement">
          <span>WHAT BREAKS FOR THIS PARTY</span>
          <h2>{activePerspective.title}</h2>
        </div>
      </section>

      <section className="perspective-matrix">
        <div className="matrix-header"><span>Participant</span><span>What they see</span><span>Hidden assumption</span><span>Operational exposure</span></div>
        {PERSPECTIVES.map((item) => (
          <article className={item.role === participant.role ? "matrix-row active" : "matrix-row"} key={item.role}>
            <div><span className="matrix-marker" /><strong>{item.shortLabel}</strong></div>
            <p>{item.sees}</p>
            <p>{item.assumes}</p>
            <p>{item.exposure}</p>
          </article>
        ))}
      </section>

      <section className="participant-action-line">
        <div><span>REQUIRED CONTROL</span><strong>{activePerspective.action}</strong></div>
        <button className="demo-secondary-button" type="button" onClick={() => onNavigate(phase === "resolved" ? "controls" : "scenario")}>
          {phase === "resolved" ? "See shared control record" : "Return to stress scenario"} <ArrowRight size={15} />
        </button>
      </section>

      <section className="role-boundary">
        <LockKeyhole size={18} />
        <div><strong>Decision rights remain with each participant.</strong><p>WIS synchronizes terms, events, status, and evidence; it does not make suitability, portfolio, or fund-governance decisions.</p></div>
      </section>
    </div>
  );
}

function SharedControls({ phase, timeline, onNavigate }: { phase: ScenarioPhase; timeline: AuditEvent[]; onNavigate: (view: AppView) => void }) {
  return (
    <div className="resilience-page page-enter">
      <section className="demo-heading compact-demo-heading">
        <div>
          <p className="eyebrow">SHARED CONTROLS</p>
          <h1>Prevent the breakdown before it becomes a reconciliation problem.</h1>
          <p>A neutral operating record aligns product terms, validates the request, and distributes one lifecycle status.</p>
        </div>
        <div className={`scenario-state state-${phase}`}><span className="state-pulse" /><small>CONTROL STATE</small><strong>{phase === "resolved" ? "Applied" : "Not yet applied"}</strong></div>
      </section>

      <section className="control-sequence" aria-label="Shared control sequence">
        {[
          ["01", "Canonical terms", "Fund operations publishes the governing window, notice period, and gate."],
          ["02", "Pre-submission validation", "The platform validates eligibility and executable capacity before release."],
          ["03", "Synchronized exception", "All parties receive one timing and liquidity exception with the same reference."],
          ["04", "Lifecycle lineage", "Request, executable amount, residual, and next window remain linked."],
        ].map(([index, title, description], row) => (
          <article className={phase === "resolved" ? "control-row complete" : "control-row"} key={index} style={{ animationDelay: `${row * 70}ms` }}>
            <span className="control-index">{phase === "resolved" ? <Check size={14} /> : index}</span>
            <strong>{title}</strong>
            <p>{description}</p>
            <span className="control-status">{phase === "resolved" ? "Recorded" : "Proposed"}</span>
          </article>
        ))}
      </section>

      <div className="control-layout">
        <section className="terms-record">
          <div className="section-title-line"><div><p className="eyebrow">TERM ALIGNMENT</p><h2>Platform record vs governing record</h2></div><Fingerprint size={20} /></div>
          <div className="terms-table">
            <div className="terms-header"><span>Term</span><span>Platform</span><span>Governing</span><span>Impact</span></div>
            {TERM_COMPARISON.map((item) => (
              <div className="terms-row" key={item.term}>
                <strong>{item.term}</strong><span>{item.platform}</span><span>{item.governing}</span><span>{item.result}</span>
              </div>
            ))}
          </div>
          <div className="resolved-amounts">
            <div><span>Original request</span><strong>{SCENARIO.requestAmount}</strong></div>
            <div><span>Next-window capacity</span><strong>{SCENARIO.nextWindowCapacity}</strong></div>
            <div><span>Deferred residual</span><strong>{SCENARIO.deferredAmount}</strong></div>
            <div><span>Next eligible date</span><strong>{SCENARIO.nextEligibleDate}</strong></div>
          </div>
        </section>

        <aside className="control-ledger">
          <div className="ledger-heading"><Link2 size={16} /><div><p className="eyebrow">CONTROL RECORD</p><h2>Linked events</h2></div></div>
          <p>Events use the same instruction ID and contract across the demo.</p>
          <div className="compact-timeline">
            {[...timeline].reverse().map((event, index) => (
              <div className="compact-event" key={event.eventId} style={{ animationDelay: `${index * 60}ms` }}>
                <span />
                <time>{formatDateTime(event.occurredAt)}</time>
                <strong>{eventDescriptions[event.eventType]}</strong>
                <small>{event.eventType === "LIFECYCLE_EVENT_RECORDED" ? "REDEMPTION" : humanize(event.eventType)}</small>
              </div>
            ))}
          </div>
          {phase !== "resolved" ? (
            <button className="demo-secondary-button ledger-button" type="button" onClick={() => onNavigate("scenario")}>
              Run scenario to populate record <ArrowRight size={14} />
            </button>
          ) : (
            <div className="ledger-confirmation"><CheckCircle2 size={16} /><span>Request, exception, and executable amount are linked.</span></div>
          )}
        </aside>
      </div>

      <section className="contract-boundary">
        <Network size={18} />
        <div><span>INTERFACE ALIGNMENT</span><strong>Instruction → LifecycleEvent (REDEMPTION) → Reconciliation → AuditEvent</strong></div>
        <p>No parallel frontend status model. The demo extends the shared OpenAPI lifecycle enum and reuses the existing identifiers and audit chain.</p>
      </section>
    </div>
  );
}
