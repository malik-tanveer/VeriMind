import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, extractApiError } from "../services/api";
import type { DocumentItem, SystemStatus, Workspace } from "../types";

interface WorkspaceContextValue {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  activeWorkspace: Workspace | null;
  documents: DocumentItem[];
  systemStatus: SystemStatus | null;
  apiOnline: boolean;
  loading: boolean;
  docsLoading: boolean;
  apiError: string;
  setActiveWorkspaceId: (id: string) => void;
  refreshAll: () => Promise<void>;
  refreshDocuments: (workspaceId?: string) => Promise<void>;
  createWorkspace: (name: string, description?: string) => Promise<Workspace>;
  deleteWorkspace: (id: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const WS_STORAGE_KEY = "verimind-active-workspace";

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveIdState] = useState<string>(() => {
    return window.localStorage.getItem(WS_STORAGE_KEY) || "";
  });
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [docsLoading, setDocsLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string>("");

  const setActiveWorkspaceId = useCallback((id: string) => {
    setActiveIdState(id);
    if (id) {
      window.localStorage.setItem(WS_STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(WS_STORAGE_KEY);
    }
  }, []);

  const refreshDocuments = useCallback(
    async (targetId?: string) => {
      const id = targetId ?? activeWorkspaceId;
      if (!id) {
        setDocuments([]);
        return;
      }
      setDocsLoading(true);
      try {
        const docs = await api.listDocuments(id);
        setDocuments(docs);
      } catch (err) {
        setApiError(extractApiError(err));
        setDocuments([]);
      } finally {
        setDocsLoading(false);
      }
    },
    [activeWorkspaceId]
  );

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [status, list] = await Promise.all([
        api.systemStatus(),
        api.listWorkspaces(),
      ]);
      setSystemStatus(status);
      setWorkspaces(list);
      setApiOnline(true);
      setApiError("");

      const saved = window.localStorage.getItem(WS_STORAGE_KEY);
      const validSaved = saved && list.some((w) => w.id === saved);
      const nextId = validSaved ? saved! : list[0]?.id || "";
      setActiveIdState(nextId);
      if (nextId) {
        window.localStorage.setItem(WS_STORAGE_KEY, nextId);
      } else {
        window.localStorage.removeItem(WS_STORAGE_KEY);
      }
    } catch (err) {
      setApiOnline(false);
      setSystemStatus(null);
      setApiError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (apiOnline && activeWorkspaceId) {
      refreshDocuments(activeWorkspaceId);
    } else if (!activeWorkspaceId) {
      setDocuments([]);
    }
  }, [apiOnline, activeWorkspaceId, refreshDocuments]);

  const createWorkspace = useCallback(
    async (name: string, description = "") => {
      const ws = await api.createWorkspace(name, description);
      await refreshAll();
      setActiveWorkspaceId(ws.id);
      return ws;
    },
    [refreshAll, setActiveWorkspaceId]
  );

  const deleteWorkspace = useCallback(
    async (id: string) => {
      await api.deleteWorkspace(id);
      if (activeWorkspaceId === id) {
        setActiveWorkspaceId("");
      }
      await refreshAll();
    },
    [activeWorkspaceId, refreshAll, setActiveWorkspaceId]
  );

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || null;

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspaceId,
        activeWorkspace,
        documents,
        systemStatus,
        apiOnline,
        loading,
        docsLoading,
        apiError,
        setActiveWorkspaceId,
        refreshAll,
        refreshDocuments,
        createWorkspace,
        deleteWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
