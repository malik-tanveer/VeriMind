import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Loader2, Scale, ShieldCheck } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import type { QueryLogItem, VerifyResponse } from "../types";
import {
  EmptyState,
  ErrorBanner,
  PageShell,
  StatusBadge,
} from "../components/ui/Primitives";
import { EvidenceCard } from "../components/ui/EvidenceCard";
import { formatDateTime, statusTone } from "../utils/format";

export function EvidenceRoomPage() {
  const { activeWorkspaceId, activeWorkspace, documents } = useWorkspace();

  const [claim, setClaim] = useState("");
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<QueryLogItem[]>([]);

  async function loadHistory() {
    if (!activeWorkspaceId) {
      setHistory([]);
      return;
    }
    try {
      const list = await api.listQueries(activeWorkspaceId, 20);
      setHistory(list.filter((q) => q.mode === "verify"));
    } catch {
      setHistory([]);
    }
  }

  useEffect(() => {
    loadHistory();
  }, [activeWorkspaceId]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!activeWorkspaceId || !claim.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await api.verify(activeWorkspaceId, claim.trim());
      setResult(res);
      await loadHistory();
    } catch (err) {
      setError(extractApiError(err, "Verification failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      eyebrow="Module 05 · Cross-Source Fact Checking"
      title="Evidence Room"
      description="Test claims directly against uploaded sources. Reports lexical overlap, missing numbers, negation cues, and cross-source numeric disagreements — without disguised probability claims."
    >
      {!activeWorkspaceId || documents.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="Upload sources before verifying claims"
          description="The Evidence Room checks claims against indexed chunks in your active workspace."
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
        <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
          {/* Left main verification desk */}
          <div className="space-y-6 xl:col-span-8">
            <form onSubmit={handleVerify} className="wb-surface space-y-4 rounded-xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <label className="font-editorial text-xl font-medium">Claim to audit</label>
                <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                  {activeWorkspace?.name} · {documents.length} source(s)
                </span>
              </div>
              <textarea
                rows={3}
                value={claim}
                onChange={(e) => setClaim(e.target.value)}
                placeholder="State a concrete factual or numeric claim to verify against uploaded documents…"
                className="wb-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--ink-muted)]">
                  Uses deterministic lexical overlap, numeric mismatch, and negation cue detection.
                </p>
                <button
                  type="submit"
                  disabled={busy || claim.trim().length < 2}
                  className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  {busy ? "Checking…" : "Verify claim"}
                </button>
              </div>
            </form>

            {error && <ErrorBanner message={error} />}

            {result && (
              <div className="space-y-5">
                {/* Verdict card */}
                <section className="wb-surface rounded-xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge label={result.status} tone={statusTone(result.status)} dot />
                      <StatusBadge
                        label={`uncertainty: ${result.uncertainty.level}`}
                        tone={statusTone(result.uncertainty.level)}
                      />
                    </div>
                    <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                      {result.latency_ms} ms
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-[var(--ink-primary)]">
                    {result.uncertainty.reason}
                  </p>

                  {/* Diagnostic signals (explicitly non-calibrated) */}
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="wb-subtle rounded-lg p-3">
                      <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                        Top lexical match
                      </p>
                      <p className="font-editorial mt-1 text-2xl font-medium">
                        {Math.round(result.confidence_components.lexical_match * 100)}%
                      </p>
                    </div>
                    <div className="wb-subtle rounded-lg p-3">
                      <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                        Supporting sources
                      </p>
                      <p className="font-editorial mt-1 text-2xl font-medium">
                        {result.confidence_components.supporting_sources}
                      </p>
                    </div>
                    <div className="wb-subtle rounded-lg p-3">
                      <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                        Conflicts flagged
                      </p>
                      <p className="font-editorial mt-1 text-2xl font-medium">
                        {result.confidence_components.conflict_count}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11px] text-[var(--ink-muted)]">
                    {result.confidence_components.note}
                  </p>
                </section>

                {/* Flagged conflicts */}
                {result.conflicts.length > 0 && (
                  <section
                    style={{
                      backgroundColor: "var(--danger-bg)",
                      borderColor: "var(--danger-border)",
                    }}
                    className="space-y-3 rounded-xl border p-5"
                  >
                    <h3
                      style={{ color: "var(--danger-text)" }}
                      className="font-editorial flex items-center gap-2 text-xl font-medium"
                    >
                      <AlertTriangle className="h-5 w-5" />
                      Detected conflicts ({result.conflicts.length})
                    </h3>
                    {result.conflicts.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[var(--danger-border)] bg-[var(--bg-surface)] p-3.5 text-xs"
                      >
                        <div className="font-mono-tech font-semibold uppercase text-[var(--danger-text)]">
                          {c.type.replace(/_/g, " ")}
                        </div>
                        {c.source && (
                          <div className="font-mono-tech mt-1 text-[var(--ink-secondary)]">
                            Source: {c.source}
                          </div>
                        )}
                        {c.claim_values && c.source_values && (
                          <p className="mt-1.5 text-[var(--ink-primary)]">
                            Claim values: <strong>{c.claim_values.join(", ")}</strong> · Source values:{" "}
                            <strong>{c.source_values.join(", ")}</strong>
                          </p>
                        )}
                        {c.values && c.sources && (
                          <p className="mt-1.5 text-[var(--ink-primary)]">
                            Disagreement across {c.sources.join(" vs ")}:{" "}
                            {c.values.map((v) => `[${v.join(", ")}]`).join(" ≠ ")}
                          </p>
                        )}
                        {c.excerpt && (
                          <blockquote className="mt-2 border-l-2 border-[var(--danger-border)] pl-3 text-[var(--ink-secondary)]">
                            {c.excerpt}
                          </blockquote>
                        )}
                      </div>
                    ))}
                  </section>
                )}

                {/* Matched evidence passages */}
                <section className="space-y-3">
                  <h3 className="font-editorial text-2xl font-medium">
                    Retrieved passages ({result.evidence.length})
                  </h3>
                  {result.evidence.length === 0 ? (
                    <EmptyState
                      icon={Scale}
                      title="No supporting passages matched"
                      description="Upload relevant documents or rephrase the claim with domain terms present in your sources."
                    />
                  ) : (
                    result.evidence.map((ev, i) => (
                      <EvidenceCard key={ev.id || i} item={ev} index={i + 1} />
                    ))
                  )}
                </section>
              </div>
            )}
          </div>

          {/* Right column: verification ledger */}
          <aside className="xl:col-span-4">
            <section className="wb-surface rounded-xl p-5">
              <h2 className="font-editorial text-xl font-medium">Recent checks</h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Persisted verification log for this workspace.
              </p>
              <div className="mt-4">
                {history.length === 0 ? (
                  <p className="wb-subtle rounded-lg px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
                    No claims checked in this workspace yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {history.map((h) => (
                      <li key={h.id} className="py-3 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setClaim(h.query_text)}
                          className="w-full text-left"
                        >
                          <p className="line-clamp-2 text-xs font-medium text-[var(--ink-primary)] hover:text-[var(--accent)]">
                            {h.query_text}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                            <StatusBadge label={h.status} tone={statusTone(h.status)} />
                            <span className="text-[11px] text-[var(--ink-muted)]">
                              {formatDateTime(h.created_at)}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </aside>
        </div>
      )}
    </PageShell>
  );
}
