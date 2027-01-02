import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ExternalLink,
  FileSearch,
  FileText,
  Search,
  Table2,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import type { DocumentItem } from "../types";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageShell,
  StatusBadge,
  UnavailableNotice,
} from "../components/ui/Primitives";
import { EvidenceCard } from "../components/ui/EvidenceCard";
import { formatBytes, formatNumber } from "../utils/format";

export function DocumentLabPage() {
  const { activeWorkspaceId, documents, systemStatus } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const requestedDoc = params.get("doc") || "";

  const [selectedId, setSelectedId] = useState(requestedDoc);
  const [detail, setDetail] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chunkSearch, setChunkSearch] = useState("");
  const [contentFilter, setContentFilter] = useState("all");

  useEffect(() => {
    if (requestedDoc && documents.some((d) => d.id === requestedDoc)) {
      setSelectedId(requestedDoc);
    } else if (!selectedId && documents.length > 0) {
      setSelectedId(documents[0].id);
    } else if (selectedId && !documents.some((d) => d.id === selectedId)) {
      setSelectedId(documents[0]?.id || "");
    }
  }, [requestedDoc, documents, selectedId]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!activeWorkspaceId || !selectedId) {
        setDetail(null);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const res = await api.getDocumentDetail(activeWorkspaceId, selectedId);
        if (active) setDetail(res);
      } catch (err) {
        if (active) setError(extractApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [activeWorkspaceId, selectedId]);

  const chunks = useMemo(() => {
    const list = detail?.evidence || [];
    const q = chunkSearch.trim().toLowerCase();
    return list.filter((c) => {
      if (contentFilter !== "all" && (c.content_type || "text") !== contentFilter) return false;
      if (!q) return true;
      return (
        c.text.toLowerCase().includes(q) ||
        String(c.page ?? "").includes(q) ||
        String(c.section ?? "").toLowerCase().includes(q) ||
        String(c.sheet ?? "").toLowerCase().includes(q)
      );
    });
  }, [detail, chunkSearch, contentFilter]);

  const fileUrl =
    detail && activeWorkspaceId ? api.documentFileUrl(activeWorkspaceId, detail.id) : "";
  const isPdf = detail?.file_ext.toLowerCase() === ".pdf";
  const isImage = [".png", ".jpg", ".jpeg"].includes(detail?.file_ext.toLowerCase() || "");
  const isTabular = [".csv", ".xlsx", ".xls"].includes(detail?.file_ext.toLowerCase() || "");
  const ocrInstalled = !!systemStatus?.document_pipeline.pytesseract;

  return (
    <PageShell
      eyebrow="Module 02 · Split-Screen Inspection"
      title="Document Lab"
      description="Read original uploaded files side-by-side with extracted text, tables, and page/sheet/row provenance chunks."
      actions={
        detail && (
          <div className="flex items-center gap-2">
            {isTabular && (
              <Link
                to={`/data?doc=${detail.id}`}
                className="wb-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
              >
                <Table2 className="h-3.5 w-3.5" />
                Open in Data Lab
              </Link>
            )}
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="wb-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
            >
              Raw file
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )
      }
    >
      {!activeWorkspaceId || documents.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No documents to inspect"
          description="Upload a PDF, DOCX, TXT, image, or spreadsheet in Sources to open it in the split-screen Document Lab."
          action={
            <Link
              to="/sources"
              className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
            >
              Go to Sources
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {/* Document switcher strip */}
          <div className="wb-surface flex flex-wrap items-center gap-3 rounded-xl px-4 py-3">
            <label className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Document
            </label>
            <select
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setParams({ doc: e.target.value });
              }}
              className="wb-input min-w-[220px] flex-1 px-3 py-1.5 text-sm font-medium sm:max-w-md"
            >
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename} ({d.chunk_count} chunks)
                </option>
              ))}
            </select>
            {detail && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
                <StatusBadge label={detail.doc_type} tone="ok" />
                <span className="font-mono-tech">{formatBytes(detail.file_size)}</span>
                <span className="font-mono-tech">{formatNumber(detail.characters)} chars</span>
                {detail.page_count != null && (
                  <span className="font-mono-tech">{detail.page_count} page(s)/sheet(s)</span>
                )}
              </div>
            )}
          </div>

          {error && <ErrorBanner message={error} />}
          {detail?.doc_type === "pdf_scanned_candidate" && !ocrInstalled && (
            <UnavailableNotice
              title="Scanned PDF OCR"
              reason="This PDF appears to have minimal embedded text, and pytesseract/Tesseract is not installed on the backend host."
            />
          )}

          {loading ? (
            <LoadingState label="Loading document & provenance chunks…" />
          ) : detail ? (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Left split pane: original artifact viewer */}
              <section className="wb-surface flex min-h-[540px] flex-col overflow-hidden rounded-xl xl:col-span-6">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                    <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span className="truncate">{detail.filename}</span>
                  </div>
                  <span className="font-mono-tech text-[10.5px] uppercase text-[var(--ink-muted)]">
                    Original source
                  </span>
                </div>
                <div className="flex-1 bg-[var(--bg-canvas)]">
                  {isPdf ? (
                    <iframe
                      src={fileUrl}
                      title={detail.filename}
                      className="h-[620px] w-full border-0"
                    />
                  ) : isImage ? (
                    <div className="flex h-full min-h-[420px] items-center justify-center p-6">
                      <img
                        src={fileUrl}
                        alt={detail.filename}
                        className="max-h-[580px] max-w-full rounded-lg border border-[var(--border-hairline)] object-contain shadow-sm"
                      />
                    </div>
                  ) : (
                    <div className="flex h-full flex-col justify-between p-6">
                      <div>
                        <p className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                          Structured metadata
                        </p>
                        <pre className="font-mono-tech mt-3 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed text-[var(--ink-primary)]">
                          {JSON.stringify(detail.metadata || {}, null, 2)}
                        </pre>
                        {isTabular && (
                          <p className="mt-4 text-xs text-[var(--ink-secondary)]">
                            Tabular previews, cleaning operations, and ML training are available in{" "}
                            <Link to={`/data?doc=${detail.id}`} className="font-medium text-[var(--accent)] underline">
                              Data Lab
                            </Link>
                            .
                          </p>
                        )}
                      </div>
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="wb-btn-secondary mt-6 inline-flex w-fit items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
                      >
                        Download / open raw file
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              </section>

              {/* Right split pane: extracted provenance chunks */}
              <section className="flex flex-col gap-4 xl:col-span-6">
                <div className="wb-surface flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                    <input
                      value={chunkSearch}
                      onChange={(e) => setChunkSearch(e.target.value)}
                      placeholder="Search chunks, pages, sections, rows…"
                      className="wb-input w-full py-1.5 pl-9 pr-3 text-sm"
                    />
                  </div>
                  <select
                    value={contentFilter}
                    onChange={(e) => setContentFilter(e.target.value)}
                    aria-label="Filter chunk content type"
                    className="wb-input px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="all">All chunks ({detail.evidence?.length || 0})</option>
                    <option value="text">Text</option>
                    <option value="table">Table</option>
                  </select>
                </div>

                <div className="max-h-[580px] space-y-3 overflow-y-auto pr-1">
                  {chunks.length === 0 ? (
                    <EmptyState
                      icon={FileText}
                      title="No extracted chunks match"
                      description={
                        (detail.evidence?.length || 0) === 0
                          ? "No textual evidence could be extracted from this file."
                          : "Clear the search or content type filter."
                      }
                    />
                  ) : (
                    chunks.map((c, idx) => (
                      <EvidenceCard key={c.id || idx} item={c} index={(c.chunk_index ?? idx) + 1} />
                    ))
                  )}
                </div>
              </section>
            </div>
          ) : null}
        </div>
      )}
    </PageShell>
  );
}
