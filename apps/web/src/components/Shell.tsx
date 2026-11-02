import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  FlaskConical,
  RotateCcw,
  ShieldCheck,
  UsersRound,
  Waypoints,
} from "lucide-react";
import type { ReactNode } from "react";
import type { ParticipantContext } from "../api/domain";
import { PARTICIPANTS } from "../api/domain";
import type { AppView, ScenarioPhase } from "../App";

interface ShellProps {
  activeView: AppView;
  participant: ParticipantContext;
  scenarioPhase: ScenarioPhase;
  children: ReactNode;
  onNavigate: (view: AppView) => void;
  onParticipantChange: (participant: ParticipantContext) => void;
  onResetDemo: () => void;
}

const navigation = [
  { id: "scenario" as const, label: "Stress scenario", icon: FlaskConical },
  { id: "perspectives" as const, label: "Participant impact", icon: UsersRound },
  { id: "controls" as const, label: "Shared controls", icon: Waypoints },
];

export function Shell({
  activeView,
  participant,
  scenarioPhase,
  children,
  onNavigate,
  onParticipantChange,
  onResetDemo,
}: ShellProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div>
            <p className="brand-name">WIS RAIL</p>
            <p className="brand-subtitle">ALTERNATIVE CONTROL LAB</p>
          </div>
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          <p className="nav-kicker">WORKSPACE</p>
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              className={activeView === id ? "nav-item active" : "nav-item"}
              key={id}
              onClick={() => onNavigate(id)}
              type="button"
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="rail-status">
          <div className="rail-status-heading">
            <Activity size={15} />
            <span>Scenario status</span>
          </div>
          <div className="rail-status-row">
            <span className="live-dot" />
            <span>{scenarioPhase === "ready" ? "Ready to run" : scenarioPhase === "breakdown" ? "Exception open" : "Controls applied"}</span>
            <span className="status-time">just now</span>
          </div>
          <p>Q4 redemption · Synthetic record</p>
        </div>

        <div className="sidebar-footer">
          <button className="reset-button" type="button" onClick={onResetDemo}>
            <RotateCcw size={14} />
            Reset scenario
          </button>
          <div className="security-note">
            <ShieldCheck size={15} />
            <span>Synthetic data only</span>
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="environment-label">ALTERNATIVE INVESTMENT RESILIENCE DEMO</p>
          </div>
          <div className="topbar-actions">
            <a className="contract-link" href="https://github.com/syl2077/fintech-502-proj/blob/main/contracts/openapi.yaml" target="_blank" rel="noreferrer">
              API contract
              <ArrowUpRight size={14} />
            </a>
            <label className="role-switcher">
              <span className="participant-avatar">{participant.initials}</span>
              <span className="participant-copy">
                <strong>{participant.organization}</strong>
                <small>{participant.label}</small>
              </span>
              <select
                aria-label="Active participant"
                value={participant.id}
                onChange={(event) => {
                  const next = PARTICIPANTS.find((item) => item.id === event.target.value);
                  if (next) onParticipantChange(next);
                }}
              >
                {PARTICIPANTS.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.organization} — {item.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
          </div>
        </header>
        <main className="workspace-main">{children}</main>
      </section>
    </div>
  );
}
