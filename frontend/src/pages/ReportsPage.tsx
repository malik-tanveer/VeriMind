import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import type { ReportSummary } from "../types";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageShell,
  StatusBadge,
} from "../components/ui/Primitives";
import { formatDateTime, formatNumber, statusTone } from "../utils/format";

export function ReportsPage() {
  const { activeWorkspaceId } = useWorkspace();
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!activeWorkspaceId) {
        setSummary(null);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const res = await api.reportSummary(activeWorkspaceId);
        if (active) setSummary(res);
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
  }, [activeWorkspaceId]);

  function exportJson() {
    if (!summary) return;
    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `verimind-report-${summary.workspace.name.toLowerCase().replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <PageShell
      eyebrow="Module 07 · Audit & Export"
      title="Reports"
      description="Printable research dossier compiled strictly from persisted workspace records in SQLite."
      actions={
        summary && (
          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={exportJson}
              className="wb-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="wb-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              <Printer className="h-3.5 w-3.5" />
              Print report
            </button>
          </div>
        )
      }
    >
      {!activeWorkspaceId ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No workspace selected"
          description="Select or create a workspace to generate an audit report from persisted activity."
          action={
            <Link
              to="/sources"
              className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
            >
              Go to Sources
            </Link>
          }
        />
      ) : loading ? (
        <LoadingState label="Aggregating workspace report…" />
      ) : error ? (
        <ErrorBanner message={error} />
      ) : summary ? (
        <div className="space-y-6">
          {/* Totals strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Documents", value: formatNumber(summary.totals.documents) },
              { label: "Chunks", value: formatNumber(summary.totals.chunks) },
              { label: "Queries", value: formatNumber(summary.totals.queries) },
              { label: "Cleaning steps", value: formatNumber(summary.totals.cleaning_steps) },
              { label: "ML runs", value: formatNumber(summary.totals.ml_runs) },
              { label: "Avg latency", value: `${summary.totals.avg_latency_ms} ms` },
            ].map((k) => (
              <div key={k.label} className="wb-surface rounded-xl px-4 py-3.5">
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  {k.label}
                </p>
                <p className="font-editorial mt-1 text-2xl font-medium">{k.value}</p>
              </div>
            ))}
          </div>

          {/* Real distribution charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="wb-surface rounded-xl p-5">
              <h2 className="font-editorial text-xl font-medium">Sources by type</h2>
              <div className="mt-4 h-[230px]">
                {summary.documents_by_type.length === 0 ? (
                  <div className="wb-subtle flex h-full items-center justify-center rounded-lg text-xs text-[var(--ink-muted)]">
                    No documents uploaded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.documents_by_type}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                      <XAxis dataKey="type" tick={{ fontSize: 11, fill: "var(--ink-secondary)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--ink-secondary)" }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#24635f" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="wb-surface rounded-xl p-5">
              <h2 className="font-editorial text-xl font-medium">Verification outcomes</h2>
              <div className="mt-4 h-[230px]">
                {summary.verification_statuses.length === 0 ? (
                  <div className="wb-subtle flex h-full items-center justify-center rounded-lg text-xs text-[var(--ink-muted)]">
                    No claim verifications logged yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.verification_statuses}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                      <XAxis dataKey="status" tick={{ fontSize: 10, fill: "var(--ink-secondary)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--ink-secondary)" }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#24635f" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>

          {/* Query audit table */}
          <section className="wb-surface overflow-hidden rounded-xl">
            <div className="border-b border-[var(--border-hairline)] px-4 py-3">
              <h2 className="font-editorial text-xl font-medium">Recent query & verification log</h2>
            </div>
            {summary.recent_queries.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--ink-muted)]">
                Run a search in Research Assistant or a check in Evidence Room to populate this log.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-[var(--bg-subtle)] font-mono-tech text-[10.5px] uppercase text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">Mode</th>
                      <th className="px-3 py-2.5">Query / Claim</th>
                      <th className="px-3 py-2.5">Provider</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Latency</th>
                      <th className="px-4 py-2.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {summary.recent_queries.map((q) => (
                      <tr key={q.id}>
                        <td className="font-mono-tech px-4 py-2.5 uppercase text-[var(--accent)]">
                          {q.mode}
                        </td>
                        <td className="max-w-[300px] truncate px-3 py-2.5 text-[var(--ink-primary)]">
                          {q.query_text}
                        </td>
                        <td className="font-mono-tech px-3 py-2.5 text-[var(--ink-secondary)]">
                          {q.provider}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge label={q.status} tone={statusTone(q.status)} />
                        </td>
                        <td className="font-mono-tech px-3 py-2.5 text-right text-[var(--ink-secondary)]">
                          {q.latency_ms} ms
                        </td>
                        <td className="px-4 py-2.5 text-[var(--ink-muted)]">
                          {formatDateTime(q.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </PageShell>
  );
}
