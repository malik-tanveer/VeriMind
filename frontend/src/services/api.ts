import axios, { AxiosError } from "axios";
import type {
  ActivityEvent,
  AskResponse,
  DatasetHistory,
  DatasetPreview,
  DocumentItem,
  MLRun,
  NotebookEntry,
  QueryLogItem,
  ReportSummary,
  ResearchCatalogResponse,
  SystemStatus,
  VerifyResponse,
  Workspace,
} from "../types";

export const API_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000";

export const http = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
});

export function extractApiError(err: unknown, fallback = "Request failed."): string {
  if (axios.isAxiosError(err)) {
    const axErr = err as AxiosError<{ detail?: string }>;
    if (!axErr.response) {
      return `Cannot reach VeriMind API at ${API_BASE}. Ensure the backend server is running.`;
    }
    const detail = axErr.response.data?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    return `${axErr.response.status} ${axErr.response.statusText || fallback}`;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export const api = {
  // System
  async health() {
    const { data } = await http.get<{
      status: string;
      mode: string;
      version: string;
      workspace_count: number;
      document_count: number;
      database: { status: string; dialect?: string };
    }>("/health");
    return data;
  },
  async systemStatus() {
    const { data } = await http.get<SystemStatus>("/api/system/status");
    return data;
  },
  async activity(workspaceId?: string, limit = 30) {
    const { data } = await http.get<ActivityEvent[]>("/api/system/activity", {
      params: { workspace_id: workspaceId || undefined, limit },
    });
    return data;
  },

  // Workspaces
  async listWorkspaces() {
    const { data } = await http.get<Workspace[]>("/api/workspaces");
    return data;
  },
  async createWorkspace(name: string, description = "") {
    const { data } = await http.post<Workspace>("/api/workspaces", { name, description });
    return data;
  },
  async deleteWorkspace(workspaceId: string) {
    const { data } = await http.delete(`/api/workspaces/${workspaceId}`);
    return data;
  },

  // Documents
  async listDocuments(workspaceId: string) {
    const { data } = await http.get<DocumentItem[]>(`/api/workspaces/${workspaceId}/documents`);
    return data;
  },
  async getDocumentDetail(workspaceId: string, documentId: string) {
    const { data } = await http.get<DocumentItem>(
      `/api/workspaces/${workspaceId}/documents/${documentId}`
    );
    return data;
  },
  async uploadDocument(workspaceId: string, file: File) {
    const form = new FormData();
    form.append("file", file);
    const { data } = await http.post<DocumentItem>(
      `/api/workspaces/${workspaceId}/documents`,
      form,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return data;
  },
  async deleteDocument(workspaceId: string, documentId: string) {
    const { data } = await http.delete(
      `/api/workspaces/${workspaceId}/documents/${documentId}`
    );
    return data;
  },
  documentFileUrl(workspaceId: string, documentId: string) {
    return `${API_BASE}/api/workspaces/${workspaceId}/documents/${documentId}/file`;
  },

  // Ask & Verify
  async ask(
    workspaceId: string,
    payload: {
      question: string;
      semantic?: boolean;
      top_k?: number;
      synthesize?: boolean;
      provider?: string | null;
    }
  ) {
    const { data } = await http.post<AskResponse>(
      `/api/workspaces/${workspaceId}/ask`,
      payload
    );
    return data;
  },
  async verify(workspaceId: string, claim: string) {
    const { data } = await http.post<VerifyResponse>(
      `/api/workspaces/${workspaceId}/verify`,
      { claim }
    );
    return data;
  },
  async listQueries(workspaceId: string, limit = 50) {
    const { data } = await http.get<QueryLogItem[]>(
      `/api/workspaces/${workspaceId}/queries`,
      { params: { limit } }
    );
    return data;
  },

  // Data Lab & ML
  async datasetPreview(workspaceId: string, documentId: string, limit = 50, offset = 0) {
    const { data } = await http.get<DatasetPreview>(
      `/api/workspaces/${workspaceId}/datasets/${documentId}/preview`,
      { params: { limit, offset } }
    );
    return data;
  },
  async datasetHistory(workspaceId: string, documentId: string) {
    const { data } = await http.get<DatasetHistory>(
      `/api/workspaces/${workspaceId}/datasets/${documentId}/history`
    );
    return data;
  },
  async cleanDataset(
    workspaceId: string,
    documentId: string,
    operation: string,
    params: Record<string, unknown> = {}
  ) {
    const { data } = await http.post<{
      version: DatasetHistory["versions"][number];
      step: DatasetHistory["steps"][number];
      preview: DatasetPreview;
    }>(`/api/workspaces/${workspaceId}/datasets/${documentId}/clean`, { operation, params });
    return data;
  },
  datasetExportUrl(workspaceId: string, documentId: string) {
    return `${API_BASE}/api/workspaces/${workspaceId}/datasets/${documentId}/export`;
  },
  async trainModel(
    workspaceId: string,
    documentId: string,
    payload: {
      task_type: "classification" | "regression" | "clustering";
      algorithm: string;
      target_col?: string | null;
      feature_cols: string[];
      test_size?: number;
      n_clusters?: number;
    }
  ) {
    const { data } = await http.post<MLRun>(
      `/api/workspaces/${workspaceId}/datasets/${documentId}/train`,
      payload
    );
    return data;
  },
  async listMLRuns(workspaceId: string, documentId: string) {
    const { data } = await http.get<MLRun[]>(
      `/api/workspaces/${workspaceId}/datasets/${documentId}/ml-runs`
    );
    return data;
  },

  // NLP Lab
  async sentiment(texts: string[]) {
    const { data } = await http.post<{
      model: string;
      results: Array<{ label: string; score: number }>;
    }>("/api/sentiment", { texts });
    return data;
  },
  async ner(claim: string) {
    const { data } = await http.post<{
      entities: Array<{ text: string; label: string; start: number; end: number }>;
    }>("/api/ner", { claim });
    return data;
  },
  async regexNer(claim: string) {
    const { data } = await http.post<{
      method: string;
      note: string;
      entities: Array<{ text: string; label: string; start: number; end: number }>;
    }>("/api/nlp/regex-ner", { claim });
    return data;
  },
  async keywords(text: string, top_k = 15) {
    const { data } = await http.post<{
      method: string;
      keywords: Array<{ term: string; count: number; frequency_pct: number }>;
    }>("/api/nlp/keywords", { text, top_k });
    return data;
  },

  // Research & Reports
  async researchPapers(category?: string, query?: string) {
    const { data } = await http.get<ResearchCatalogResponse>("/api/research/papers", {
      params: { category: category || undefined, query: query || undefined },
    });
    return data;
  },
  researchPaperPdfUrl(paperId: string) {
    return `${API_BASE}/api/research/papers/${paperId}/pdf`;
  },
  async notebooks() {
    const { data } = await http.get<{ notebooks: NotebookEntry[] }>("/api/notebooks");
    return data.notebooks;
  },
  async reportSummary(workspaceId: string) {
    const { data } = await http.get<ReportSummary>(
      `/api/workspaces/${workspaceId}/reports/summary`
    );
    return data;
  },
};
