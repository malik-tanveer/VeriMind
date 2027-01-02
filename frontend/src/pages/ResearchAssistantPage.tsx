import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  ExternalLink,
  FileCode2,
  Loader2,
  Search,
  Send,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import type { AskResponse, NotebookEntry, ResearchCatalogResponse } from "../types";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageShell,
  StatusBadge,
} from "../components/ui/Primitives";
import { EvidenceCard } from "../components/ui/EvidenceCard";

type AssistantTab = "ask" | "papers" | "notebooks";

export function ResearchAssistantPage() {
  const { activeWorkspaceId, documents, systemStatus } = useWorkspace();
  const [tab, setTab] = useState<AssistantTab>("ask");

  // Grounded Q&A
  const [question, setQuestion] = useState("");
  const [semantic, setSemantic] = useState(false);
  const [synthesize, setSynthesize] = useState(false);
  const [provider, setProvider] = useState<string>("");
  const [topK, setTopK] = useState(5);
  const [askRes, setAskRes] = useState<AskResponse | null>(null);
  const [askBusy, setAskBusy] = useState(false);
  const [askErr, setAskErr] = useState("");

  // Research papers catalog
  const [catalog, setCatalog] = useState<ResearchCatalogResponse | null>(null);
  const [paperCat, setPaperCat] = useState("all");
  const [paperQuery, setPaperQuery] = useState("");
  const [papersLoading, setPapersLoading] = useState(false);
  const [papersErr, setPapersErr] = useState("");

  // Notebooks
  const [notebooks, setNotebooks] = useState<NotebookEntry[]>([]);
  const [nbLoading, setNbLoading] = useState(false);
  const [nbErr, setNbErr] = useState("");

  useEffect(() => {
    if (tab !== "papers") return;
    let active = true;
    async function load() {
      setPapersLoading(true);
      setPapersErr("");
      try {
        const res = await api.researchPapers(paperCat, paperQuery.trim() || undefined);
        if (active) setCatalog(res);
      } catch (err) {
        if (active) setPapersErr(extractApiError(err));
      } finally {
        if (active) setPapersLoading(false);
      }
    }
    const timer = window.setTimeout(load, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [tab, paperCat, paperQuery]);

  useEffect(() => {
    if (tab !== "notebooks" || notebooks.length > 0) return;
    let active = true;
    async function load() {
      setNbLoading(true);
      setNbErr("");
      try {
        const list = await api.notebooks();
        if (active) setNotebooks(list);
      } catch (err) {
        if (active) setNbErr(extractApiError(err));
      } finally {
        if (active) setNbLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [tab, notebooks.length]);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!activeWorkspaceId || !question.trim()) return;
    setAskBusy(true);
    setAskErr("");
    try {
      const res = await api.ask(activeWorkspaceId, {
        question: question.trim(),
        semantic,
        top_k: topK,
        synthesize,
        provider: synthesize && provider ? provider : null,
      });
      setAskRes(res);
    } catch (err) {
      setAskErr(extractApiError(err, "Retrieval failed."));
    } finally {
      setAskBusy(false);
    }
  }

  const providers = systemStatus?.llm_providers.priority_order || [];

  return (
    <PageShell
      eyebrow="Module 06 · Retrieval, Papers & Notebooks"
      title="Research Assistant"
      description="Ask evidence-grounded questions across your active workspace, search the 34 indexed literature papers, and inspect executed Jupyter baseline notebooks."
      actions={
        <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
          {[
            { id: "ask", label: "Grounded Q&A" },
            { id: "papers", label: "Paper Catalog" },
            { id: "notebooks", label: "Notebooks" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AssistantTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {tab === "ask" && (
        <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-8">
            {!activeWorkspaceId || documents.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No indexed sources in this workspace"
                description="Upload at least one document in Sources so retrieval can cite real source passages."
                action={
                  <Link
                    to="/sources"
                    className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
                  >
                    Upload sources
                  </Link>
                }
              />
            ) : (
              <>
                <form onSubmit={handleAsk} className="wb-surface space-y-4 rounded-xl p-5 sm:p-6">
                  <textarea
                    rows={3}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a specific question about your uploaded documents…"
                    className="wb-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-secondary)]">
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={semantic}
                          onChange={(e) => setSemantic(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        Semantic vectors
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={synthesize}
                          onChange={(e) => setSynthesize(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        LLM synthesis
                      </label>
                      {synthesize && (
                        <select
                          value={provider}
                          onChange={(e) => setProvider(e.target.value)}
                          aria-label="Preferred LLM provider"
                          className="wb-input px-2.5 py-1 text-xs"
                        >
                          <option value="">Auto priority chain</option>
                          {providers.map((p) => (
                            <option key={p.name} value={p.name} disabled={!p.configured}>
                              {p.name} {p.configured ? "" : "(unconfigured)"}
                            </option>
                          ))}
                        </select>
                      )}
                      <label className="inline-flex items-center gap-1.5">
                        Top K:
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={topK}
                          onChange={(e) => setTopK(Number(e.target.value) || 5)}
                          className="wb-input w-14 px-2 py-1 text-center font-mono-tech text-xs"
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={askBusy || question.trim().length < 2}
                      className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
                    >
                      {askBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Ask sources
                    </button>
                  </div>
                </form>

                {askErr && <ErrorBanner message={askErr} />}

                {askRes && (
                  <div className="space-y-4">
                    <section className="wb-surface rounded-xl p-5 sm:p-6">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            label={askRes.found ? "Evidence found" : "Not found"}
                            tone={askRes.found ? "ok" : "danger"}
                            dot
                          />
                          <StatusBadge label={`provider: ${askRes.provider}`} tone="neutral" />
                          {askRes.fallback_used && (
                            <StatusBadge label="fallback used" tone="warn" />
                          )}
                        </div>
                        <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                          {askRes.latency_ms} ms
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-primary)]">
                        {askRes.answer}
                      </p>
                      <p className="font-mono-tech mt-3 text-[11px] text-[var(--ink-muted)]">
                        Method: {askRes.method}
                      </p>
                    </section>

                    {askRes.evidence.length > 0 && (
                      <section className="space-y-3">
                        <h3 className="font-editorial text-2xl font-medium">
                          Cited passages ({askRes.evidence.length})
                        </h3>
                        {askRes.evidence.map((ev, i) => (
                          <EvidenceCard key={ev.id || i} item={ev} index={i + 1} />
                        ))}
                      </section>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <aside className="xl:col-span-4">
            <div className="wb-surface space-y-3 rounded-xl p-5">
              <h2 className="font-editorial text-xl font-medium">Provider chain</h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Real configuration state read from backend environment variables (keys are never exposed).
              </p>
              <div className="divide-y divide-[var(--border-hairline)] text-xs">
                {providers.map((p) => (
                  <div key={p.name} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="font-mono-tech font-medium uppercase text-[var(--ink-primary)]">
                        {p.priority}. {p.name}
                      </div>
                      <div className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                        {p.model}
                      </div>
                    </div>
                    <StatusBadge
                      label={p.configured ? "ready" : "off"}
                      tone={p.configured ? "ok" : "neutral"}
                    />
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {tab === "papers" && (
        <div className="space-y-5">
          <div className="wb-surface flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                value={paperQuery}
                onChange={(e) => setPaperQuery(e.target.value)}
                placeholder="Search titles, authors, venues, or abstracts…"
                className="wb-input w-full py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={paperCat}
              onChange={(e) => setPaperCat(e.target.value)}
              aria-label="Filter papers by category"
              className="wb-input px-3 py-2 text-xs font-medium"
            >
              <option value="all">
                All categories ({catalog?.paper_count ?? 0})
              </option>
              {(catalog?.categories || []).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>
          </div>

          {papersErr && <ErrorBanner message={papersErr} />}

          {papersLoading ? (
            <LoadingState label="Reading research_metadata/papers.json…" />
          ) : !catalog || catalog.papers.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No matching papers"
              description="Try a different keyword or category filter."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {catalog.papers.map((paper) => (
                <article key={paper.id} className="wb-surface flex flex-col justify-between rounded-xl p-5">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge label={paper.category} tone="neutral" />
                      <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                        {paper.venue || paper.year}
                      </span>
                    </div>
                    <h3 className="font-editorial text-xl font-medium leading-snug text-[var(--ink-primary)]">
                      {paper.title}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">
                      {paper.authors.slice(0, 4).join(", ")}
                      {paper.authors.length > 4 ? ` +${paper.authors.length - 4}` : ""}
                    </p>
                    <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {paper.abstract}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                    <div className="flex flex-wrap gap-1">
                      {paper.verimind_modules.slice(0, 2).map((m) => (
                        <span
                          key={m}
                          className="font-mono-tech rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      {paper.pdf_available && (
                        <a
                          href={api.researchPaperPdfUrl(paper.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="wb-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                        >
                          Local PDF
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {paper.url && (
                        <a
                          href={paper.url}
                          target="_blank"
                          rel="noreferrer"
                          className="wb-btn-secondary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                        >
                          arXiv
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "notebooks" && (
        <div className="space-y-4">
          {nbErr && <ErrorBanner message={nbErr} />}
          {nbLoading ? (
            <LoadingState label="Inspecting notebooks/*.ipynb…" />
          ) : notebooks.length === 0 ? (
            <EmptyState
              icon={FileCode2}
              title="No notebooks found"
              description="No .ipynb files were detected in the repository notebooks directory."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {notebooks.map((nb) => (
                <article key={nb.filename} className="wb-surface rounded-xl p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] text-[var(--accent)]">{nb.filename}</span>
                    <StatusBadge
                      label={nb.status === "executed_baseline" ? "executed" : "unexecuted"}
                      tone={nb.status === "executed_baseline" ? "ok" : "neutral"}
                    />
                  </div>
                  <h3 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                    {nb.title}
                  </h3>
                  <p className="font-mono-tech mt-1.5 text-[11px] text-[var(--ink-muted)]">
                    {nb.cell_count} cells ({nb.code_cells} code · {nb.markdown_cells} markdown) ·{" "}
                    {nb.executed_outputs} saved output(s)
                  </p>
                  {nb.output_preview.length > 0 && (
                    <pre className="font-mono-tech mt-3 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                      {nb.output_preview.join("\n")}
                    </pre>
                  )}
                  <p className="mt-2.5 text-[11px] text-[var(--ink-muted)]">{nb.note}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </PageShell>
  );
}
