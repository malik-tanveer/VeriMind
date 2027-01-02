import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Database,
  FileSearch,
  Library,
  RefreshCw,
  Scale,
  Sparkles,
  TableProperties,
  FileSpreadsheet,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import type { ActivityEvent, NotebookEntry } from "../types";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageShell,
  StatusBadge,
} from "../components/ui/Primitives";
import { formatDateTime, formatNumber } from "../utils/format";

const WORKBENCH_MODULES = [
  {
    to: "/sources",
    title: "Sources",
    detail: "Manage persistent workspaces, ingest PDFs, DOCX, spreadsheets, and images.",
    icon: Library,
  },
  {
    to: "/documents",
    title: "Document Lab",
    detail: "Split-screen viewer pairing original files with extracted provenance chunks.",
    icon: FileSearch,
  },
  {
    to: "/data",
    title: "Data Lab",
    detail: "Profile tabular files, run versioned cleaning steps, and train scikit-learn pipelines.",
    icon: TableProperties,
  },
  {
    to: "/nlp",
    title: "NLP Lab",
    detail: "Run optional DistilBERT/spaCy models or transparent deterministic heuristics.",
    icon: Sparkles,
  },
  {
    to: "/evidence",
    title: "Evidence Room",
    detail: "Cross-check claims against indexed sources with numeric and polarity conflict cues.",
    icon: Scale,
  },
  {
    to: "/assistant",
    title: "Research Assistant",
    detail: "Grounded passage retrieval, optional LLM synthesis, and the 34-paper catalog.",
    icon: BookOpen,
  },
  {
    to: "/reports",
    title: "Reports",
    detail: "Printable audit summary compiled strictly from persisted SQLite logs.",
    icon: FileSpreadsheet,
  },
];

export function OverviewPage() {
  const {
    workspaces,
    activeWorkspace,
    systemStatus,
    apiOnline,
    loading,
    apiError,
    refreshAll,
  } = useWorkspace();

  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [notebooks, setNotebooks] = useState<NotebookEntry[]>([]);
  const [paperCount, setPaperCount] = useState<number | null>(null);
  const [pdfCount, setPdfCount] = useState<number | null>(null);
  const [feedError, setFeedError] = useState("");
  const [feedLoading, setFeedLoading] = useState(false);

  async function loadFeeds() {
    setFeedLoading(true);
    setFeedError("");
    try {
      const [events, nbs, catalog] = await Promise.all([
        api.activity(undefined, 12),
        api.notebooks(),
        api.researchPapers(),
      ]);
      setActivity(events);
      setNotebooks(nbs);
      setPaperCount(catalog.paper_count);
      setPdfCount(catalog.downloaded_count);
    } catch (err) {
      setFeedError(extractApiError(err, "Unable to load live activity feed."));
    } finally {
      setFeedLoading(false);
    }
  }

  useEffect(() => {
    if (apiOnline) {
      loadFeeds();
    }
  }, [apiOnline, workspaces.length]);

  const counts = systemStatus?.counts;
  const executedNbs = notebooks.filter((n) => n.status === "executed_baseline").length;

  return (
    <PageShell
      eyebrow="Research Intelligence Workbench"
      title="Evidence before synthesis."
      description="Inspect primary sources, audit extracted chunks, clean tabular datasets, verify factual claims, and review live backend capability status — with zero fabricated metrics."
      actions={
        <>
          <button
            type="button"
            onClick={() => {
              refreshAll();
              if (apiOnline) loadFeeds();
            }}
            className="wb-btn-secondary inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <Link
            to="/sources"
            className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
          >
            Manage sources
            <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      }
    >
      {apiError && !apiOnline && (
        <div className="mb-6">
          <ErrorBanner message={apiError} onRetry={refreshAll} />
        </div>
      )}

      {loading && !systemStatus ? (
        <LoadingState label="Connecting to VeriMind backend…" />
      ) : (
        <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
          {/* Primary editorial column (asymmetric 8-col) */}
          <div className="space-y-7 xl:col-span-8">
            {/* Real persisted ledger counts */}
            <section aria-label="Live persisted counts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Workspaces", value: counts ? formatNumber(counts.workspaces) : "—" },
                { label: "Indexed sources", value: counts ? formatNumber(counts.documents) : "—" },
                { label: "Evidence chunks", value: counts ? formatNumber(counts.chunks) : "—" },
                { label: "Logged queries", value: counts ? formatNumber(counts.queries) : "—" },
              ].map((item) => (
                <div key={item.label} className="wb-surface rounded-xl px-4 py-4">
                  <p className="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                    {item.label}
                  </p>
                  <p className="font-editorial mt-1.5 text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
                    {item.value}
                  </p>
                </div>
              ))}
            </section>

            {/* Active workspace focus banner */}
            <section className="wb-surface rounded-xl p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-mono-tech text-[10.5px] uppercase tracking-[0.14em] text-[var(--accent)]">
                    Active Workspace
                  </p>
                  <h2 className="font-editorial mt-1 text-2xl font-medium text-[var(--ink-primary)]">
                    {activeWorkspace ? activeWorkspace.name : "No workspace selected"}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                    {activeWorkspace
                      ? activeWorkspace.description ||
                        `${formatNumber(activeWorkspace.document_count)} source(s) · ${formatNumber(activeWorkspace.chunk_count)} provenance chunk(s) persisted in SQLite.`
                      : "Create a workspace in Sources or via the top bar to upload documents and run verification."}
                  </p>
                </div>
                {activeWorkspace ? (
                  <Link
                    to="/evidence"
                    className="wb-btn-secondary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
                  >
                    Open Evidence Room
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <Link
                    to="/sources"
                    className="wb-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
                  >
                    Create workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              {(paperCount != null || notebooks.length > 0) && (
                <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-3">
                  <div>
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      Research papers catalog
                    </span>
                    <p className="mt-0.5 text-sm font-medium text-[var(--ink-primary)]">
                      {paperCount ?? 0} indexed · {pdfCount ?? 0} local PDFs
                    </p>
                  </div>
                  <div>
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      Research notebooks
                    </span>
                    <p className="mt-0.5 text-sm font-medium text-[var(--ink-primary)]">
                      {executedNbs} / {notebooks.length} executed baselines
                    </p>
                  </div>
                  <div>
                    <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      Active LLM default
                    </span>
                    <p className="mt-0.5 font-mono-tech text-xs font-medium uppercase text-[var(--accent)]">
                      {systemStatus?.llm_providers.active_default || "—"}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Module directory */}
            <section>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-editorial text-2xl font-medium">Workbench modules</h2>
                <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                  7 tools · real API bindings
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {WORKBENCH_MODULES.map((m) => {
                  const Icon = m.icon;
                  return (
                    <Link
                      key={m.to}
                      to={m.to}
                      className="wb-surface group flex items-start gap-3.5 rounded-xl p-4 transition-all hover:border-[var(--accent-border)]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--accent)] transition-colors group-hover:bg-[var(--accent-soft)]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{m.title}</h3>
                          <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                          {m.detail}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right asymmetric rail: real system diagnostics & activity */}
          <aside className="space-y-6 xl:col-span-4">
            {/* Backend capability matrix */}
            <section className="wb-surface rounded-xl p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium">Runtime status</h2>
                <StatusBadge
                  label={apiOnline ? `v${systemStatus?.api.version}` : "OFFLINE"}
                  tone={apiOnline ? "ok" : "danger"}
                  dot
                />
              </div>

              {!systemStatus ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  Start the FastAPI backend on port 8000 to inspect runtime capabilities.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] text-xs">
                  <StatusRow
                    label="SQLite database"
                    value={systemStatus.database.status}
                    ok={systemStatus.database.status === "ok"}
                  />
                  <StatusRow
                    label="Vector store (Chroma)"
                    value={systemStatus.vector_store.status}
                    ok={systemStatus.vector_store.status === "ok"}
                  />
                  <StatusRow
                    label="Pinecone adapter"
                    value={systemStatus.pinecone_adapter.active ? "active" : "unconfigured"}
                    ok={systemStatus.pinecone_adapter.active}
                  />
                  <StatusRow
                    label="PyMuPDF (PDF)"
                    value={systemStatus.document_pipeline.pymupdf ? "installed" : "missing"}
                    ok={!!systemStatus.document_pipeline.pymupdf}
                  />
                  <StatusRow
                    label="python-docx (DOCX)"
                    value={systemStatus.document_pipeline.python_docx ? "installed" : "missing"}
                    ok={!!systemStatus.document_pipeline.python_docx}
                  />
                  <StatusRow
                    label="OCR (pytesseract)"
                    value={systemStatus.document_pipeline.pytesseract ? "installed" : "unavailable"}
                    ok={!!systemStatus.document_pipeline.pytesseract}
                  />
                  <StatusRow
                    label="Transformers (Sentiment)"
                    value={systemStatus.nlp_packages.transformers ? "installed" : "missing"}
                    ok={!!systemStatus.nlp_packages.transformers}
                  />
                  <StatusRow
                    label="spaCy (NER)"
                    value={systemStatus.nlp_packages.spacy ? "installed" : "unavailable"}
                    ok={!!systemStatus.nlp_packages.spacy}
                  />
                  <div className="pt-3">
                    <p className="font-mono-tech mb-2 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      LLM provider chain
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {systemStatus.llm_providers.priority_order.map((p) => (
                        <StatusBadge
                          key={p.name}
                          label={`${p.name}${p.configured ? "" : " (off)"}`}
                          tone={p.configured ? "ok" : "neutral"}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Persisted activity log */}
            <section className="wb-surface rounded-xl p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium">Recent activity</h2>
                <Database className="h-4 w-4 text-[var(--ink-muted)]" />
              </div>

              {feedError && <ErrorBanner message={feedError} onRetry={loadFeeds} />}
              {feedLoading ? (
                <LoadingState label="Loading activity log…" />
              ) : activity.length === 0 ? (
                <EmptyState
                  icon={Database}
                  title="No events yet"
                  description="Actions such as creating workspaces, uploading sources, cleaning data, or training models appear here automatically."
                />
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {activity.map((ev) => (
                    <li key={ev.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-xs leading-snug text-[var(--ink-primary)]">{ev.message}</p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                        <span className="font-mono-tech">{ev.event_type}</span>
                        <span>{formatDateTime(ev.created_at)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      )}
    </PageShell>
  );
}

function StatusRow({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-[var(--ink-secondary)]">{label}</span>
      <span
        className="font-mono-tech text-[11px] font-medium uppercase"
        style={{ color: ok ? "var(--ok-text)" : "var(--ink-muted)" }}
      >
        {value}
      </span>
    </div>
  );
}
