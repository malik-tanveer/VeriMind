import React, { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileSearch,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Search,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageShell,
  StatusBadge,
} from "../components/ui/Primitives";
import { formatBytes, formatDateTime, formatNumber, statusTone } from "../utils/format";

const ACCEPT = ".pdf,.txt,.csv,.xlsx,.xls,.docx,.png,.jpg,.jpeg";

export function SourcesPage() {
  const {
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    documents,
    docsLoading,
    apiOnline,
    apiError,
    setActiveWorkspaceId,
    createWorkspace,
    deleteWorkspace,
    refreshAll,
    refreshDocuments,
  } = useWorkspace();
  const { notify } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const [wsName, setWsName] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (typeFilter !== "all" && d.doc_type !== typeFilter) return false;
      if (!q) return true;
      return d.filename.toLowerCase().includes(q) || d.doc_type.toLowerCase().includes(q);
    });
  }, [documents, search, typeFilter]);

  const docTypes = useMemo(() => {
    return Array.from(new Set(documents.map((d) => d.doc_type))).sort();
  }, [documents]);

  async function handleUploadFiles(files: FileList | null) {
    if (!files || files.length === 0 || !activeWorkspaceId) return;
    setUploading(true);
    setUploadError("");
    let okCount = 0;
    try {
      for (const file of Array.from(files)) {
        const res = await api.uploadDocument(activeWorkspaceId, file);
        okCount += 1;
        notify(`Indexed "${res.filename}" (${res.evidence_count} chunks).`, "success");
      }
      await refreshAll();
      await refreshDocuments(activeWorkspaceId);
    } catch (err) {
      const msg = extractApiError(err, "Upload failed.");
      setUploadError(msg);
      notify(msg, "error");
    } finally {
      setUploading(false);
      setDragging(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (okCount > 0 && !uploadError) setUploadError("");
    }
  }

  async function handleCreateWs(e: React.FormEvent) {
    e.preventDefault();
    if (!wsName.trim()) return;
    setCreatingWs(true);
    try {
      const ws = await createWorkspace(wsName.trim(), wsDesc.trim());
      notify(`Created workspace "${ws.name}".`, "success");
      setWsName("");
      setWsDesc("");
    } catch (err) {
      notify(extractApiError(err), "error");
    } finally {
      setCreatingWs(false);
    }
  }

  async function handleDeleteDoc(docId: string, filename: string) {
    if (!activeWorkspaceId) return;
    if (!window.confirm(`Delete "${filename}" and its extracted chunks?`)) return;
    try {
      await api.deleteDocument(activeWorkspaceId, docId);
      notify(`Deleted "${filename}".`, "success");
      await refreshAll();
      await refreshDocuments(activeWorkspaceId);
    } catch (err) {
      notify(extractApiError(err), "error");
    }
  }

  async function handleDeleteWs(id: string, name: string) {
    if (!window.confirm(`Delete workspace "${name}" and all its files?`)) return;
    try {
      await deleteWorkspace(id);
      notify(`Deleted workspace "${name}".`, "success");
    } catch (err) {
      notify(extractApiError(err), "error");
    }
  }

  function docIcon(docType: string) {
    if (docType === "spreadsheet") return <Table2 className="h-4 w-4 text-[var(--accent)]" />;
    if (docType === "image") return <ImageIcon className="h-4 w-4 text-[var(--accent)]" />;
    return <FileText className="h-4 w-4 text-[var(--accent)]" />;
  }

  return (
    <PageShell
      eyebrow="Module 01 · Corpus & Workspaces"
      title="Sources"
      description="Create isolated workspaces, validate and upload primary documents with magic-byte checks, and manage indexed provenance records."
    >
      {apiError && !apiOnline && (
        <div className="mb-6">
          <ErrorBanner message={apiError} onRetry={refreshAll} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        {/* Left column: workspaces rail */}
        <section className="space-y-4 lg:col-span-4">
          <div className="wb-surface rounded-xl p-5">
            <h2 className="font-editorial text-xl font-medium">Workspaces</h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Select a workspace to inspect or ingest sources.
            </p>

            <div className="mt-4 space-y-2">
              {workspaces.length === 0 ? (
                <p className="wb-subtle rounded-lg px-3 py-4 text-center text-xs text-[var(--ink-muted)]">
                  No workspaces created yet.
                </p>
              ) : (
                workspaces.map((ws) => {
                  const active = ws.id === activeWorkspaceId;
                  return (
                    <div
                      key={ws.id}
                      className={`group flex items-start justify-between gap-2 rounded-lg border p-3 transition-colors ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent-soft)]/50"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveWorkspaceId(ws.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                          {ws.name}
                        </div>
                        {ws.description && (
                          <div className="mt-0.5 line-clamp-1 text-xs text-[var(--ink-secondary)]">
                            {ws.description}
                          </div>
                        )}
                        <div className="font-mono-tech mt-1.5 text-[10.5px] text-[var(--ink-muted)]">
                          {ws.document_count} doc(s) · {ws.chunk_count} chunk(s)
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWs(ws.id, ws.name)}
                        aria-label={`Delete workspace ${ws.name}`}
                        className="rounded p-1 text-[var(--ink-muted)] opacity-60 transition-opacity hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)] hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleCreateWs} className="mt-5 space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
              <p className="font-mono-tech flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                <FolderPlus className="h-3.5 w-3.5" />
                Create workspace
              </p>
              <input
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="Workspace name"
                className="wb-input w-full px-3 py-2 text-sm"
                required
              />
              <input
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="wb-input w-full px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={creatingWs || !wsName.trim() || !apiOnline}
                className="wb-btn-primary w-full rounded-lg px-3 py-2 text-sm font-medium"
              >
                {creatingWs ? "Creating…" : "Create workspace"}
              </button>
            </form>
          </div>
        </section>

        {/* Right column: upload zone & source inventory */}
        <section className="space-y-5 lg:col-span-8">
          <div
            className={`wb-surface rounded-xl border-2 border-dashed p-6 transition-colors ${
              dragging
                ? "border-[var(--accent)] bg-[var(--accent-soft)]/50"
                : "border-[var(--border-strong)]"
            } ${!activeWorkspaceId || uploading ? "opacity-70" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (activeWorkspaceId && !uploading) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              if (activeWorkspaceId && !uploading) {
                handleUploadFiles(e.dataTransfer.files);
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT}
              multiple
              disabled={!activeWorkspaceId || uploading}
              onChange={(e) => handleUploadFiles(e.target.files)}
              className="hidden"
              id="source-file-input"
            />
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                </div>
                <div>
                  <h3 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                    {activeWorkspace
                      ? `Upload into ${activeWorkspace.name}`
                      : "Select or create a workspace first"}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    Supports PDF, DOCX, TXT, CSV, XLSX, XLS, PNG, JPG/JPEG · max 20 MB per file.
                    Image OCR requires optional Tesseract installation on the backend host.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!activeWorkspaceId || uploading}
                onClick={() => fileInputRef.current?.click()}
                className="wb-btn-primary inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Processing…" : "Choose files"}
              </button>
            </div>
          </div>

          {uploadError && <ErrorBanner message={uploadError} />}

          {/* Filter & inventory table */}
          <div className="wb-surface rounded-xl">
            <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter sources by filename or type…"
                  className="wb-input w-full py-2 pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by document type"
                className="wb-input px-3 py-2 text-xs font-medium"
              >
                <option value="all">All types ({documents.length})</option>
                {docTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {!activeWorkspaceId ? (
              <div className="p-5">
                <EmptyState
                  icon={FolderPlus}
                  title="No workspace active"
                  description="Choose a workspace from the left panel or create a new one to view and manage uploaded sources."
                />
              </div>
            ) : docsLoading ? (
              <LoadingState label="Loading workspace sources…" />
            ) : filteredDocs.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={FileText}
                  title={documents.length === 0 ? "No sources uploaded yet" : "No matching sources"}
                  description={
                    documents.length === 0
                      ? "Drop a PDF, DOCX, TXT, CSV, or XLSX file above to extract provenance-tracked chunks."
                      : "Adjust your search or document type filter."
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                    <tr>
                      <th className="font-mono-tech px-4 py-3 font-medium">Source</th>
                      <th className="font-mono-tech px-3 py-3 font-medium">Type</th>
                      <th className="font-mono-tech px-3 py-3 font-medium text-right">Chunks</th>
                      <th className="font-mono-tech px-3 py-3 font-medium text-right">Size</th>
                      <th className="font-mono-tech px-3 py-3 font-medium">Status</th>
                      <th className="font-mono-tech px-3 py-3 font-medium">Added</th>
                      <th className="font-mono-tech px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredDocs.map((doc) => {
                      const isTabular = [".csv", ".xlsx", ".xls"].includes(doc.file_ext.toLowerCase());
                      return (
                        <tr key={doc.id} className="transition-colors hover:bg-[var(--bg-subtle)]/50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              {docIcon(doc.doc_type)}
                              <span className="max-w-[240px] truncate font-medium text-[var(--ink-primary)]">
                                {doc.filename}
                              </span>
                            </div>
                          </td>
                          <td className="font-mono-tech px-3 py-3 text-xs text-[var(--ink-secondary)]">
                            {doc.doc_type}
                          </td>
                          <td className="font-mono-tech px-3 py-3 text-right text-xs text-[var(--ink-primary)]">
                            {formatNumber(doc.chunk_count)}
                          </td>
                          <td className="font-mono-tech px-3 py-3 text-right text-xs text-[var(--ink-secondary)]">
                            {formatBytes(doc.file_size)}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge label={doc.status} tone={statusTone(doc.status)} />
                          </td>
                          <td className="px-3 py-3 text-xs text-[var(--ink-muted)]">
                            {formatDateTime(doc.created_at)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <Link
                                to={isTabular ? `/data?doc=${doc.id}` : `/documents?doc=${doc.id}`}
                                title={isTabular ? "Open in Data Lab" : "Open in Document Lab"}
                                className="wb-btn-secondary inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
                              >
                                {isTabular ? <Table2 className="h-3 w-3" /> : <FileSearch className="h-3 w-3" />}
                                Inspect
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDeleteDoc(doc.id, doc.filename)}
                                aria-label={`Delete ${doc.filename}`}
                                className="rounded p-1.5 text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </PageShell>
  );
}
