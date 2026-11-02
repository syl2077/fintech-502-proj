import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createApiClient } from "./api/client";
import { DEFAULT_PARTICIPANT, PARTICIPANTS, type ParticipantContext } from "./api/domain";
import { resetMockData } from "./api/mock";
import { Shell } from "./components/Shell";
import { ResilienceDemoPage } from "./pages/ResilienceDemoPage";

export type AppView = "scenario" | "perspectives" | "controls";
export type ScenarioPhase = "ready" | "breakdown" | "resolved";

export default function App() {
  const [view, setView] = useState<AppView>("scenario");
  const [participant, setParticipant] = useState<ParticipantContext>(DEFAULT_PARTICIPANT);
  const [phase, setPhase] = useState<ScenarioPhase>("ready");
  const [toast, setToast] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const operationsApi = useMemo(() => createApiClient(PARTICIPANTS[2].id), [resetKey]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const resetDemo = () => {
    resetMockData();
    setParticipant(DEFAULT_PARTICIPANT);
    setPhase("ready");
    setView("scenario");
    setResetKey((value) => value + 1);
    setToast("Scenario reset to the pre-submission state");
  };

  return (
    <>
      <Shell
        activeView={view}
        participant={participant}
        scenarioPhase={phase}
        onNavigate={setView}
        onParticipantChange={setParticipant}
        onResetDemo={resetDemo}
      >
        <ResilienceDemoPage
          api={operationsApi}
          participant={participant}
          phase={phase}
          view={view}
          onNavigate={setView}
          onPhaseChange={setPhase}
          onToast={setToast}
        />
      </Shell>
      {toast ? (
        <div className={toast.startsWith("Breakdown") ? "toast toast-warning" : "toast"} role="status">
          {toast.startsWith("Breakdown") ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button>
        </div>
      ) : null}
    </>
  );
}
