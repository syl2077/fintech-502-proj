import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Scenario, type ScenarioParticipant } from "./api";
import {
  daysBetween,
  formatDate,
  formatTime,
  friendlyError,
  ledgerEventDetail,
  ledgerEventTitle,
  lifecycleLabel,
  money,
} from "./display";

type StepDef = {
  module: string;
  title: string;
  actor: string;
  focus: string[];
  today: string;
  withDtcc: string;
  button: string;
};

const STEPS: StepDef[] = [
  {
    module: "Capture",
    title: "Publish one authoritative update",
    actor: "NorthStar Model Strategists",
    focus: ["p_strat"],
    today:
      "The strategist emails a PDF and a spreadsheet. Each firm re-keys the change into its own system, with its own labels and dates.",
    withDtcc:
      "v2 is published once. Every firm receives the same version ID, weights, and effective date.",
    button: "Publish v2",
  },
  {
    module: "Calendar",
    title: "See who has confirmed",
    actor: "Summit Platform Co. and Lakeview Custodian",
    focus: ["p_plat_a", "p_cust"],
    today:
      "The strategist cannot tell who received the update. Status is chased by email and phone.",
    withDtcc:
      "Confirmations are tracked against a shared deadline. Anyone still pending is visible to everyone.",
    button: "Collect confirmations",
  },
  {
    module: "Rule Book",
    title: "Catch the conflict before it reaches the investor",
    actor: "Harbor TAMP",
    focus: ["p_plat_b"],
    today:
      "Harbor processes a new subscription using its local copy of v1. Nobody notices until month-end reconciliation.",
    withDtcc:
      "The shared record checks the version on entry and flags the mismatch immediately, before v2 takes effect.",
    button: "Harbor processes Lee subscription",
  },
  {
    module: "Mirror Ledger",
    title: "Resolve once, everyone aligned",
    actor: "Ecosystem Control Team",
    focus: ["p_ctrl"],
    today:
      "Each firm corrects its own records. The audit trail is scattered across three systems.",
    withDtcc:
      "Control closes the exception once. Every party shows v2, backed by one traceable event history.",
    button: "Resolve and align records",
  },
];

const DTCC_ROLES = [
  ["Standards", "One instruction format and version ID across firms"],
  ["Permissioning", "Rule Book controls who can publish, confirm, and resolve"],
  ["Secure routing", "Each firm receives the authoritative update directly"],
  ["Traceability", "Mirror Ledger gives regulators and investors one audit trail"],
];

type Tone = "idle" | "pending" | "ok" | "alert";

function nodeState(p: ScenarioParticipant, s: Scenario): { tone: Tone; label: string } {
  const published = s.versions.next.status !== "draft";
  if (p.role === "strategist") {
    return published ? { tone: "ok", label: "Published v2" } : { tone: "idle", label: "Drafting v2" };
  }
  if (p.role === "control") {
    if (s.exception?.status === "open") return { tone: "alert", label: "Reviewing conflict" };
    if (s.exception?.status === "resolved") return { tone: "ok", label: "Reconciled" };
    return { tone: "idle", label: "Monitoring" };
  }
  if (!published) return { tone: "idle", label: "Running v1" };
  if (p.id === "p_plat_b" && s.exception?.status === "open") {
    return { tone: "alert", label: "Processed on v1" };
  }
  if (p.ack?.status === "acked") return { tone: "ok", label: "Confirmed v2" };
  return { tone: "pending", label: "Not confirmed" };
}

function stepResult(completed: number, s: Scenario): string | null {
  const lead = s.exception
    ? daysBetween(s.exception.created_at, s.calendar.effective_date)
    : 0;
  switch (completed) {
    case 1:
      return "v2 published once. All three firms now hold the same version, weights, and effective date.";
    case 2:
      return "2 of 3 firms confirmed. Harbor TAMP is still pending, and everyone can see it before the deadline.";
    case 3:
      return `Conflict flagged ${lead} days before v2 takes effect, not at month-end reconciliation.`;
    default:
      return null;
  }
}

export default function App() {
  const [s, setS] = useState<Scenario | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setS(await api.scenario());
      setError(null);
    } catch (e) {
      setError(friendlyError(e instanceof Error ? e.message : String(e)));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const advance = useCallback(async () => {
    if (busyRef.current || !s || s.step > 4) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const before = new Set(s.ledger.map((e) => e.id));
      const next = await api.advance();
      setFreshIds(new Set(next.ledger.filter((e) => !before.has(e.id)).map((e) => e.id)));
      setS(next);
      setError(null);
    } catch (e) {
      setError(friendlyError(e instanceof Error ? e.message : String(e)));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [s]);

  const restart = useCallback(async () => {
    setBusy(true);
    try {
      await api.reseed();
      setFreshIds(new Set());
      await load();
    } catch (e) {
      setError(friendlyError(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance]);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="wordmark">DTCC</span>
            <span className="brand-divider" />
            <div>
              <p className="product-name">Midpoint</p>
              <p className="product-tagline">Shared operating record for model portfolio updates</p>
            </div>
          </div>
          <button type="button" className="ghost" disabled={busy} onClick={restart}>
            Restart scenario
          </button>
        </div>
      </header>

      <main className="app">
        {error && <p className="error">{error}</p>}
        {s && (
          <>
            <ScenarioBar s={s} />
            <Stepper step={s.step} />
            <div className="stage">
              <section className="card hub-card">
                <h2>Who holds which version</h2>
                <Hub s={s} focus={s.step <= 4 ? STEPS[s.step - 1].focus : []} />
                <InvestorStrip s={s} />
              </section>
              {s.step <= 4 ? (
                <StepCard s={s} busy={busy} onAdvance={advance} />
              ) : (
                <SoWhat s={s} />
              )}
            </div>
            {s.step > 4 && <DtccRole />}
            <Ledger s={s} freshIds={freshIds} />
          </>
        )}
      </main>

      <footer className="site-footer">
        Preliminary future-state concept · Illustrative data · Duke FinTech × DTCC
      </footer>
    </div>
  );
}

function ScenarioBar({ s }: { s: Scenario }) {
  return (
    <section className="scenario">
      <div>
        <p className="eyebrow">Scenario</p>
        <p className="scenario-text">
          NorthStar updates the <strong>{s.model.name}</strong> from v1 to v2. Will every firm
          implement the same version, on time?
        </p>
      </div>
      <div className="dates">
        <div>
          <span>Confirm by</span>
          <strong>{formatDate(s.calendar.ack_deadline)}</strong>
        </div>
        <div>
          <span>v2 effective</span>
          <strong>{formatDate(s.calendar.effective_date)}</strong>
        </div>
      </div>
    </section>
  );
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className="stepper">
      {STEPS.map((d, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li key={d.module} className={state}>
            <span className="step-num">{n < step ? "✓" : n}</span>
            <span className="step-text">
              <span className="step-module">{d.module}</span>
              <span className="step-title">{d.title}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const NODE_LAYOUT: Record<string, { x: number; y: number; short: string; role: string }> = {
  p_strat: { x: 16, y: 136, short: "NorthStar", role: "Model strategist" },
  p_plat_a: { x: 574, y: 24, short: "Summit Platform", role: "Platform" },
  p_cust: { x: 574, y: 136, short: "Lakeview", role: "Custodian" },
  p_plat_b: { x: 574, y: 248, short: "Harbor TAMP", role: "Platform" },
  p_ctrl: { x: 295, y: 286, short: "Control Team", role: "Oversight" },
};
const NODE_W = 170;
const NODE_H = 68;
const HUB = { x: 290, y: 106, w: 180, h: 136 };

function Hub({ s, focus }: { s: Scenario; focus: string[] }) {
  const byId = Object.fromEntries(s.participants.map((p) => [p.id, p]));
  const hubMidY = HUB.y + HUB.h / 2;

  function edge(id: string): string {
    const n = NODE_LAYOUT[id];
    const cy = n.y + NODE_H / 2;
    if (id === "p_strat") return `M ${n.x + NODE_W} ${cy} L ${HUB.x} ${hubMidY}`;
    if (id === "p_ctrl") return `M ${HUB.x + HUB.w / 2} ${HUB.y + HUB.h} L ${n.x + NODE_W / 2} ${n.y}`;
    const sx = HUB.x + HUB.w;
    const mx = (sx + n.x) / 2;
    return `M ${sx} ${hubMidY} C ${mx} ${hubMidY}, ${mx} ${cy}, ${n.x} ${cy}`;
  }

  return (
    <svg className="hub" viewBox="0 0 760 364" role="img" aria-label="DTCC shared record network">
      {Object.keys(NODE_LAYOUT).map((id) => {
        const p = byId[id];
        if (!p) return null;
        const { tone } = nodeState(p, s);
        return (
          <path
            key={`e-${id}`}
            d={edge(id)}
            className={`edge ${tone} ${focus.includes(id) ? "flow" : ""}`}
          />
        );
      })}

      <g>
        <rect x={HUB.x} y={HUB.y} width={HUB.w} height={HUB.h} rx={12} className="hub-core" />
        <text x={HUB.x + HUB.w / 2} y={HUB.y + 40} className="hub-title">
          DTCC
        </text>
        <text x={HUB.x + HUB.w / 2} y={HUB.y + 62} className="hub-sub">
          Shared operating record
        </text>
        <text x={HUB.x + HUB.w / 2} y={HUB.y + 94} className="hub-mod">
          Capture · Calendar
        </text>
        <text x={HUB.x + HUB.w / 2} y={HUB.y + 112} className="hub-mod">
          Rule Book · Mirror Ledger
        </text>
      </g>

      {Object.entries(NODE_LAYOUT).map(([id, n]) => {
        const p = byId[id];
        if (!p) return null;
        const st = nodeState(p, s);
        return (
          <g key={id} className={`node ${st.tone} ${focus.includes(id) ? "focus" : ""}`}>
            <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx={10} />
            <text x={n.x + 14} y={n.y + 24} className="node-name">
              {n.short}
            </text>
            <text x={n.x + 14} y={n.y + 40} className="node-role">
              {n.role}
            </text>
            <circle cx={n.x + 18} cy={n.y + 54} r={4} className="node-dot" />
            <text x={n.x + 28} y={n.y + 58} className="node-status">
              {st.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function InvestorStrip({ s }: { s: Scenario }) {
  const sub = s.subscription;
  const tone = sub.status === "exception" ? "alert" : sub.version_label === "v2" ? "ok" : "idle";
  return (
    <div className={`investor ${tone}`}>
      <div>
        <p className="eyebrow">Investor impact</p>
        <p className="investor-name">{sub.investor_name}</p>
        <p className="muted">
          {money(sub.commitment_amount)} commitment · {lifecycleLabel(sub.lifecycle_stage)} stage
        </p>
      </div>
      <div className="investor-version">
        <span>Implemented on</span>
        <strong>{sub.version_label}</strong>
      </div>
    </div>
  );
}

function StepCard({
  s,
  busy,
  onAdvance,
}: {
  s: Scenario;
  busy: boolean;
  onAdvance: () => void;
}) {
  const def = STEPS[s.step - 1];
  const result = stepResult(s.step - 1, s);
  return (
    <section className="card step-card">
      {result && (
        <div className="result">
          <span className="result-label">Result</span>
          {result}
        </div>
      )}
      <p className="eyebrow">
        Step {s.step} of 4 · {def.module}
      </p>
      <h2 className="step-heading">{def.title}</h2>
      <p className="muted">Acting: {def.actor}</p>

      <div className="compare">
        <div className="compare-today">
          <p className="compare-label">Today</p>
          <p>{def.today}</p>
        </div>
        <div className="compare-dtcc">
          <p className="compare-label">With a DTCC shared record</p>
          <p>{def.withDtcc}</p>
        </div>
      </div>

      {s.step === 1 && <AllocationDiff s={s} />}
      {s.step === 4 && s.exception && (
        <div className="exception-box">
          <strong>Open exception · Version conflict</strong>
          <p>{s.exception.description}</p>
        </div>
      )}

      <button type="button" className="primary" disabled={busy} onClick={onAdvance}>
        {busy ? "Working…" : def.button}
        <span className="kbd">→</span>
      </button>
    </section>
  );
}

function AllocationDiff({ s }: { s: Scenario }) {
  const prior = s.versions.prior.payload.weights;
  const next = s.versions.next.payload.weights;
  return (
    <div className="diff">
      <p className="diff-note">{s.versions.next.payload.note}</p>
      <table>
        <thead>
          <tr>
            <th>Holding</th>
            <th>v1</th>
            <th>v2</th>
          </tr>
        </thead>
        <tbody>
          {Object.keys(next).map((h) => {
            const changed = prior[h] !== next[h];
            return (
              <tr key={h} className={changed ? "changed" : ""}>
                <td>{h}</td>
                <td>{Math.round((prior[h] ?? 0) * 100)}%</td>
                <td>{Math.round(next[h] * 100)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SoWhat({ s }: { s: Scenario }) {
  const lead = s.exception ? daysBetween(s.exception.created_at, s.calendar.effective_date) : 0;
  const publishedAt = s.versions.next.published_at ?? "";
  const events = s.ledger.filter((e) => e.created_at >= publishedAt).length;
  const rows: [string, string, string][] = [
    ["Conflict found", "At month-end reconciliation, after the investor is affected", `${lead} days before v2 took effect`],
    ["Times the update is keyed in", "3, once per firm in its own format", "1 authoritative record"],
    ["Who knew Harbor was behind", "No one, until something broke", "Every party, in real time"],
    ["Audit trail", "Fragments across 3 systems", `${events} linked events in one ledger`],
  ];
  return (
    <section className="card sowhat">
      <p className="eyebrow">So what</p>
      <h2 className="step-heading">Same update, same firms. Different outcome.</h2>
      <table className="sowhat-table">
        <thead>
          <tr>
            <th />
            <th>Today</th>
            <th>With a DTCC shared record</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, a, b]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td className="today-cell">{a}</td>
              <td className="dtcc-cell">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        Lower reconciliation cost, earlier exception detection, and one audit trail. Estimates to be
        validated in Phase I participant interviews.
      </p>
    </section>
  );
}

function DtccRole() {
  return (
    <section className="role-strip">
      <div className="role-head">
        <p className="eyebrow light">Where DTCC fits</p>
        <p className="role-title">A neutral utility that sits between firms, not inside any one of them</p>
      </div>
      <div className="role-grid">
        {DTCC_ROLES.map(([t, d]) => (
          <div key={t} className="role-item">
            <strong>{t}</strong>
            <span>{d}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Ledger({ s, freshIds }: { s: Scenario; freshIds: Set<string> }) {
  return (
    <section className="card ledger">
      <div className="ledger-head">
        <h2>Mirror Ledger</h2>
        <span className="muted small">One shared history, visible to every permitted party</span>
      </div>
      <ol className="ledger-list">
        {s.ledger.map((e) => (
          <li
            key={e.id}
            className={`${freshIds.has(e.id) ? "fresh" : ""} ${
              e.event_type === "EXCEPTION_RAISED" ? "alert" : ""
            }`}
          >
            <span className="ledger-time">{formatTime(e.created_at)}</span>
            <span className="ledger-what">{ledgerEventTitle(e.event_type)}</span>
            <span className="ledger-who">{e.actor_name ?? "Shared record (automatic)"}</span>
            <span className="ledger-detail">{ledgerEventDetail(e.event_type, e.payload)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
