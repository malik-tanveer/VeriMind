import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { WorkbenchLayout } from "./components/layout/WorkbenchLayout";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { OverviewPage } from "./pages/OverviewPage";
import { SourcesPage } from "./pages/SourcesPage";
import { DocumentLabPage } from "./pages/DocumentLabPage";
import { DataLabPage } from "./pages/DataLabPage";
import { NLPLabPage } from "./pages/NLPLabPage";
import { EvidenceRoomPage } from "./pages/EvidenceRoomPage";
import { ResearchAssistantPage } from "./pages/ResearchAssistantPage";
import { ReportsPage } from "./pages/ReportsPage";
import { AboutPage } from "./pages/AboutPage";
import { HelpPage } from "./pages/HelpPage";

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <WorkspaceProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<WorkbenchLayout />}>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/sources" element={<SourcesPage />} />
                <Route path="/documents" element={<DocumentLabPage />} />
                <Route path="/data" element={<DataLabPage />} />
                <Route path="/nlp" element={<NLPLabPage />} />
                <Route path="/evidence" element={<EvidenceRoomPage />} />
                <Route path="/assistant" element={<ResearchAssistantPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/help" element={<HelpPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </WorkspaceProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
export default App;
