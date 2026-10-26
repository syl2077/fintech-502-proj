import { CheckCircle2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createApiClient } from "./api/client";
import { DEFAULT_PARTICIPANT, type ParticipantContext } from "./api/domain";
import { resetMockData } from "./api/mock";
import { Shell } from "./components/Shell";
import { DashboardPage } from "./pages/DashboardPage";
import { InboxPage } from "./pages/InboxPage";
import { InstructionDetailPage } from "./pages/InstructionDetailPage";
import { PublishPage } from "./pages/PublishPage";

export type AppView = "dashboard" | "publish" | "inbox" | "detail";

export default function App() {
  const [view, setView] = useState<AppView>("dashboard");
  const [participant, setParticipant] = useState<ParticipantContext>(DEFAULT_PARTICIPANT);
  const [selectedInstructionId, setSelectedInstructionId] = useState("");
  const [toast, setToast] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const api = useMemo(() => createApiClient(participant.id), [participant.id, resetKey]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const openInstruction = (id: string) => {
    setSelectedInstructionId(id);
    setView("detail");
  };

  const resetDemo = () => {
    resetMockData();
    setParticipant(DEFAULT_PARTICIPANT);
    setSelectedInstructionId("");
    setView("dashboard");
    setResetKey((value) => value + 1);
    setToast("Demo data reset to its starting state");
  };

  let content: React.ReactNode;
  if (view === "publish") {
    content = <PublishPage api={api} participant={participant} onPublished={openInstruction} onToast={setToast} />;
  } else if (view === "inbox") {
    content = <InboxPage api={api} participant={participant} onOpenInstruction={openInstruction} />;
  } else if (view === "detail" && selectedInstructionId) {
    content = (
      <InstructionDetailPage
        api={api}
        instructionId={selectedInstructionId}
        participant={participant}
        onBack={() => setView("inbox")}
        onToast={setToast}
      />
    );
  } else {
    content = <DashboardPage api={api} participant={participant} onOpenInstruction={openInstruction} />;
  }

  return (
    <>
      <Shell
        activeView={view}
        participant={participant}
        onNavigate={setView}
        onParticipantChange={setParticipant}
        onResetDemo={resetDemo}
      >
        {content}
      </Shell>
      {toast ? (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          <span>{toast}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button>
        </div>
      ) : null}
    </>
  );
}
