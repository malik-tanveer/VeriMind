import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Cpu,
  Download,
  History,
  Loader2,
  Play,
  TableProperties,
  Wand2,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import type { DatasetHistory, DatasetPreview, MLRun } from "../types";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageShell,
  StatusBadge,
} from "../components/ui/Primitives";
import { formatDateTime, formatNumber } from "../utils/format";

const CLUSTER_COLORS = ["#24635f", "#b0732a", "#8f3a32", "#4a6280", "#6f5980", "#3a7d5e"];

type TabId = "profile" | "clean" | "ml";

export function DataLabPage() {
  const { activeWorkspaceId, documents } = useWorkspace();
  const { notify } = useToast();
  const [params, setParams] = useSearchParams();

  const tabularDocs = useMemo(
    () => documents.filter((d) => [".csv", ".xlsx", ".xls"].includes(d.file_ext.toLowerCase())),
    [documents]
  );

  const requestedDoc = params.get("doc") || "";
  const [selectedId, setSelectedId] = useState(requestedDoc);
  const [tab, setTab] = useState<TabId>("profile");

  const [preview, setPreview] = useState<DatasetPreview | null>(null);
  const [history, setHistory] = useState<DatasetHistory | null>(null);
  const [mlRuns, setMlRuns] = useState<MLRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Cleaning controls
  const [fillStrategy, setFillStrategy] = useState("median");
  const [fillConstant, setFillConstant] = useState("0");
  const [selectedCols, setSelectedCols] = useState<string[]>([]);
  const [cleaning, setCleaning] = useState(false);

  // ML controls
  const [taskType, setTaskType] = useState<"classification" | "regression" | "clustering">("classification");
  const [algorithm, setAlgorithm] = useState("logistic_regression");
  const [targetCol, setTargetCol] = useState("");
  const [featureCols, setFeatureCols] = useState<string[]>([]);
  const [nClusters, setNClusters] = useState(3);
  const [training, setTraining] = useState(false);

  useEffect(() => {
    if (requestedDoc && tabularDocs.some((d) => d.id === requestedDoc)) {
      setSelectedId(requestedDoc);
    } else if (!selectedId && tabularDocs.length > 0) {
      setSelectedId(tabularDocs[0].id);
    } else if (selectedId && !tabularDocs.some((d) => d.id === selectedId)) {
      setSelectedId(tabularDocs[0]?.id || "");
    }
  }, [requestedDoc, tabularDocs, selectedId]);

  async function loadAll(docId: string) {
    if (!activeWorkspaceId || !docId) return;
    setLoading(true);
    setError("");
    try {
      const [prev, hist, runs] = await Promise.all([
        api.datasetPreview(activeWorkspaceId, docId, 40, 0),
        api.datasetHistory(activeWorkspaceId, docId),
        api.listMLRuns(activeWorkspaceId, docId),
      ]);
      setPreview(prev);
      setHistory(hist);
      setMlRuns(runs);
      const cols = prev.columns_meta.map((c) => c.name);
      if (cols.length >= 2) {
        setTargetCol(cols[cols.length - 1]);
        setFeatureCols(cols.slice(0, -1));
      } else {
        setFeatureCols(cols);
        setTargetCol("");
      }
      setSelectedCols([]);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (activeWorkspaceId && selectedId) {
      loadAll(selectedId);
    } else {
      setPreview(null);
      setHistory(null);
      setMlRuns([]);
    }
  }, [activeWorkspaceId, selectedId]);

  useEffect(() => {
    if (taskType === "classification") setAlgorithm("logistic_regression");
    else if (taskType === "regression") setAlgorithm("linear_regression");
    else setAlgorithm("kmeans");
  }, [taskType]);

  async function applyClean(operation: string, extra: Record<string, unknown> = {}) {
    if (!activeWorkspaceId || !selectedId) return;
    setCleaning(true);
    try {
      const res = await api.cleanDataset(activeWorkspaceId, selectedId, operation, extra);
      setPreview(res.preview);
      const hist = await api.datasetHistory(activeWorkspaceId, selectedId);
      setHistory(hist);
      notify(res.step.summary, "success");
    } catch (err) {
      notify(extractApiError(err), "error");
    } finally {
      setCleaning(false);
    }
  }

  async function handleTrain(e: React.FormEvent) {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedId || featureCols.length === 0) return;
    setTraining(true);
    try {
      const run = await api.trainModel(activeWorkspaceId, selectedId, {
        task_type: taskType,
        algorithm,
        target_col: taskType === "clustering" ? null : targetCol || null,
        feature_cols: featureCols,
        n_clusters: nClusters,
      });
      setMlRuns((prev) => [run, ...prev]);
      notify(`Trained ${run.algorithm} (${run.task_type}).`, "success");
    } catch (err) {
      notify(extractApiError(err), "error");
    } finally {
      setTraining(false);
    }
  }

  const toggleCol = (col: string, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter((prev) => (prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]));
  };

  const missingChartData = useMemo(
    () => (preview?.missing_by_column || []).filter((m) => m.missing > 0),
    [preview]
  );

  const latestRun = mlRuns[0] || null;

  return (
    <PageShell
      eyebrow="Module 03 · Profiling, Cleaning & ML"
      title="Data Lab"
      description="Inspect real tabular uploads, execute versioned cleaning pipelines with formula-safe CSV export, and train leak-free scikit-learn models."
      actions={
        preview && activeWorkspaceId && selectedId ? (
          <a
            href={api.datasetExportUrl(activeWorkspaceId, selectedId)}
            className="wb-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            Export v{preview.version_num} CSV
          </a>
        ) : undefined
      }
    >
      {tabularDocs.length === 0 ? (
        <EmptyState
          icon={TableProperties}
          title="No tabular datasets uploaded"
          description="Upload a CSV, XLSX, or XLS file inside Sources to inspect statistics, run cleaning operations, and train models."
          action={
            <Link
              to="/sources"
              className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
            >
              Upload dataset
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Dataset selector + tabs */}
          <div className="wb-surface flex flex-col gap-3 rounded-xl p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 items-center gap-3">
              <label className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Dataset
              </label>
              <select
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setParams({ doc: e.target.value });
                }}
                className="wb-input min-w-[200px] flex-1 px-3 py-1.5 text-sm font-medium md:max-w-md"
              >
                {tabularDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.filename}
                  </option>
                ))}
              </select>
            </div>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
              {[
                { id: "profile", label: "Profile", icon: TableProperties },
                { id: "clean", label: "Clean", icon: Wand2 },
                { id: "ml", label: "ML Studio", icon: Cpu },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as TabId)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === t.id
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {error && <ErrorBanner message={error} onRetry={() => loadAll(selectedId)} />}

          {loading ? (
            <LoadingState label="Profiling dataset from disk…" />
          ) : preview ? (
            <>
              {/* Real computed KPI strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: "Rows", value: formatNumber(preview.rows) },
                  { label: "Columns", value: formatNumber(preview.columns) },
                  { label: "Missing cells", value: formatNumber(preview.total_missing) },
                  { label: "Duplicates", value: formatNumber(preview.duplicates) },
                  { label: "Quality score", value: `${preview.quality_score}%` },
                  { label: "Active version", value: `v${preview.version_num}` },
                ].map((k) => (
                  <div key={k.label} className="wb-surface rounded-xl px-4 py-3.5">
                    <p className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                      {k.label}
                    </p>
                    <p className="font-editorial mt-1 text-2xl font-medium text-[var(--ink-primary)]">
                      {k.value}
                    </p>
                  </div>
                ))}
              </div>

              {tab === "profile" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                    {/* Column metadata */}
                    <section className="wb-surface overflow-hidden rounded-xl xl:col-span-7">
                      <div className="border-b border-[var(--border-hairline)] px-4 py-3">
                        <h2 className="font-editorial text-xl font-medium">Column profile</h2>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[540px] text-left text-xs">
                          <thead className="bg-[var(--bg-subtle)] font-mono-tech text-[10.5px] uppercase text-[var(--ink-muted)]">
                            <tr>
                              <th className="px-4 py-2.5">Column</th>
                              <th className="px-3 py-2.5">Type</th>
                              <th className="px-3 py-2.5 text-right">Missing</th>
                              <th className="px-3 py-2.5 text-right">Unique</th>
                              <th className="px-3 py-2.5">Summary</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-hairline)]">
                            {preview.columns_meta.map((c) => (
                              <tr key={c.name}>
                                <td className="px-4 py-2.5 font-medium text-[var(--ink-primary)]">
                                  {c.name}
                                </td>
                                <td className="font-mono-tech px-3 py-2.5 text-[var(--ink-secondary)]">
                                  {c.dtype}
                                </td>
                                <td className="font-mono-tech px-3 py-2.5 text-right">
                                  {c.missing} ({c.missing_pct}%)
                                </td>
                                <td className="font-mono-tech px-3 py-2.5 text-right">
                                  {c.unique}
                                </td>
                                <td className="font-mono-tech px-3 py-2.5 text-[var(--ink-secondary)]">
                                  {c.is_numeric
                                    ? `mean ${c.mean ?? "—"} · min ${c.min ?? "—"} · max ${c.max ?? "—"}`
                                    : `top "${c.top_value ?? "—"}" (${c.top_count ?? 0})`}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    {/* Missing values chart (only real missing columns) */}
                    <section className="wb-surface rounded-xl p-5 xl:col-span-5">
                      <h2 className="font-editorial text-xl font-medium">Missing values</h2>
                      <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                        Computed directly from the active dataframe.
                      </p>
                      <div className="mt-4 h-[240px]">
                        {missingChartData.length === 0 ? (
                          <div className="wb-subtle flex h-full items-center justify-center rounded-lg px-4 text-center text-xs text-[var(--ok-text)]">
                            Zero missing values detected in v{preview.version_num}.
                          </div>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={missingChartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                              <XAxis dataKey="column" tick={{ fontSize: 11, fill: "var(--ink-secondary)" }} />
                              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--ink-secondary)" }} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: "var(--bg-surface)",
                                  border: "1px solid var(--border-strong)",
                                  borderRadius: 8,
                                  fontSize: 12,
                                }}
                              />
                              <Bar dataKey="missing" fill="#24635f" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </section>
                  </div>

                  {/* Correlation matrix (real numeric columns only) */}
                  {preview.correlation.length >= 2 && (
                    <section className="wb-surface overflow-hidden rounded-xl">
                      <div className="border-b border-[var(--border-hairline)] px-4 py-3">
                        <h2 className="font-editorial text-xl font-medium">Numeric correlation matrix</h2>
                      </div>
                      <div className="overflow-x-auto p-4">
                        <table className="w-full min-w-[400px] border-collapse text-center font-mono-tech text-xs">
                          <thead>
                            <tr>
                              <th className="p-2 text-left text-[var(--ink-muted)]">Column</th>
                              {preview.numeric_columns.map((c) => (
                                <th key={c} className="p-2 text-[var(--ink-secondary)]">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {preview.correlation.map((row) => (
                              <tr key={String(row.column)}>
                                <td className="p-2 text-left font-medium text-[var(--ink-primary)]">
                                  {String(row.column)}
                                </td>
                                {preview.numeric_columns.map((col) => {
                                  const val = Number(row[col] ?? 0);
                                  const alpha = Math.min(0.65, Math.abs(val) * 0.55);
                                  const bg =
                                    val >= 0
                                      ? `rgba(36, 99, 95, ${alpha.toFixed(2)})`
                                      : `rgba(156, 52, 43, ${alpha.toFixed(2)})`;
                                  return (
                                    <td
                                      key={col}
                                      style={{
                                        backgroundColor: bg,
                                        color: Math.abs(val) > 0.55 ? "#fffdfa" : "var(--ink-primary)",
                                      }}
                                      className="border border-[var(--border-hairline)] p-2"
                                    >
                                      {val.toFixed(2)}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Paginated raw rows preview */}
                  <section className="wb-surface overflow-hidden rounded-xl">
                    <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
                      <h2 className="font-editorial text-xl font-medium">Row preview</h2>
                      <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                        Showing {preview.preview_rows.length} of {formatNumber(preview.rows)} rows
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-xs">
                        <thead className="bg-[var(--bg-subtle)] font-mono-tech text-[10.5px] uppercase text-[var(--ink-muted)]">
                          <tr>
                            <th className="px-3 py-2.5">#</th>
                            {preview.columns_meta.map((c) => (
                              <th key={c.name} className="px-3 py-2.5">
                                {c.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-hairline)]">
                          {preview.preview_rows.map((r, idx) => (
                            <tr key={idx}>
                              <td className="font-mono-tech px-3 py-2 text-[var(--ink-muted)]">
                                {idx + 1}
                              </td>
                              {preview.columns_meta.map((c) => {
                                const val = r[c.name];
                                return (
                                  <td key={c.name} className="max-w-[200px] truncate px-3 py-2 text-[var(--ink-primary)]">
                                    {val == null ? (
                                      <span className="font-mono-tech text-[var(--warn-text)]">null</span>
                                    ) : (
                                      String(val)
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {tab === "clean" && (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                  <section className="wb-surface space-y-5 rounded-xl p-5 xl:col-span-7">
                    <div>
                      <h2 className="font-editorial text-2xl font-medium">Cleaning pipeline</h2>
                      <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                        Every step creates a new persisted CSV version without overwriting the original upload.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={cleaning}
                        onClick={() => applyClean("drop_duplicates")}
                        className="wb-btn-secondary flex flex-col items-start gap-1 rounded-xl p-4 text-left"
                      >
                        <span className="text-sm font-semibold">Drop duplicate rows</span>
                        <span className="text-xs text-[var(--ink-secondary)]">
                          {preview.duplicates} duplicate row(s) currently detected
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={cleaning}
                        onClick={() =>
                          applyClean("strip_whitespace", {
                            columns: selectedCols.length ? selectedCols : undefined,
                          })
                        }
                        className="wb-btn-secondary flex flex-col items-start gap-1 rounded-xl p-4 text-left"
                      >
                        <span className="text-sm font-semibold">Trim text whitespace</span>
                        <span className="text-xs text-[var(--ink-secondary)]">
                          Applies to selected or all object columns
                        </span>
                      </button>
                    </div>

                    <div className="wb-subtle space-y-3 rounded-xl p-4">
                      <p className="text-xs font-semibold text-[var(--ink-primary)]">
                        Target columns (leave empty to auto-apply across matching columns)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {preview.columns_meta.map((c) => {
                          const active = selectedCols.includes(c.name);
                          return (
                            <button
                              key={c.name}
                              type="button"
                              onClick={() => toggleCol(c.name, setSelectedCols)}
                              className={`font-mono-tech rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                                active
                                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                              }`}
                            >
                              {c.name}
                              {c.missing > 0 ? ` (${c.missing})` : ""}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <select
                          value={fillStrategy}
                          onChange={(e) => setFillStrategy(e.target.value)}
                          className="wb-input px-3 py-2 text-xs font-medium"
                        >
                          <option value="median">Impute: Median (numeric)</option>
                          <option value="mean">Impute: Mean (numeric)</option>
                          <option value="knn">Impute: KNNImputer (numeric)</option>
                          <option value="mode">Impute: Mode (any)</option>
                          <option value="constant">Impute: Constant value</option>
                        </select>
                        {fillStrategy === "constant" && (
                          <input
                            value={fillConstant}
                            onChange={(e) => setFillConstant(e.target.value)}
                            placeholder="Fill value"
                            className="wb-input w-28 px-2.5 py-2 text-xs"
                          />
                        )}
                        <button
                          type="button"
                          disabled={cleaning}
                          onClick={() =>
                            applyClean("fill_missing", {
                              strategy: fillStrategy,
                              columns: selectedCols.length ? selectedCols : undefined,
                              value: fillStrategy === "constant" ? fillConstant : undefined,
                            })
                          }
                          className="wb-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
                        >
                          {cleaning && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Fill missing
                        </button>
                        <button
                          type="button"
                          disabled={cleaning || selectedCols.length === 0}
                          onClick={() => applyClean("drop_columns", { columns: selectedCols })}
                          className="wb-btn-secondary rounded-lg px-3.5 py-2 text-xs font-medium"
                        >
                          Drop selected columns
                        </button>
                      </div>
                    </div>
                  </section>

                  <section className="wb-surface rounded-xl p-5 xl:col-span-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="font-editorial text-xl font-medium">Transformation history</h2>
                      <History className="h-4 w-4 text-[var(--ink-muted)]" />
                    </div>
                    {!history || history.steps.length === 0 ? (
                      <p className="wb-subtle rounded-lg px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
                        No cleaning steps applied yet. Original file is v0.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border-hairline)]">
                        {history.steps.map((s) => (
                          <li key={s.id} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-tech text-[11px] font-semibold uppercase text-[var(--accent)]">
                                {s.operation}
                              </span>
                              <span className="text-[11px] text-[var(--ink-muted)]">
                                {formatDateTime(s.applied_at)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[var(--ink-primary)]">{s.summary}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {tab === "ml" && (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                  {/* Training form */}
                  <form onSubmit={handleTrain} className="wb-surface space-y-4 rounded-xl p-5 xl:col-span-5">
                    <div>
                      <h2 className="font-editorial text-2xl font-medium">Train pipeline</h2>
                      <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                        Runs leak-free scikit-learn Pipeline (Imputer + Scaler/OHE + Estimator) on v
                        {preview.version_num} and persists metrics in SQLite.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          Task
                        </label>
                        <select
                          value={taskType}
                          onChange={(e) => setTaskType(e.target.value as typeof taskType)}
                          className="wb-input w-full px-3 py-2 text-xs font-medium"
                        >
                          <option value="classification">Classification</option>
                          <option value="regression">Regression</option>
                          <option value="clustering">Clustering</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          Algorithm
                        </label>
                        <select
                          value={algorithm}
                          onChange={(e) => setAlgorithm(e.target.value)}
                          className="wb-input w-full px-3 py-2 text-xs font-medium"
                        >
                          {taskType === "classification" && (
                            <>
                              <option value="logistic_regression">Logistic Regression</option>
                              <option value="random_forest">Random Forest</option>
                              <option value="decision_tree">Decision Tree</option>
                              <option value="knn">KNN</option>
                              <option value="svm">SVM</option>
                            </>
                          )}
                          {taskType === "regression" && (
                            <>
                              <option value="linear_regression">Linear Regression</option>
                              <option value="random_forest">Random Forest</option>
                              <option value="decision_tree">Decision Tree</option>
                            </>
                          )}
                          {taskType === "clustering" && <option value="kmeans">K-Means + PCA</option>}
                        </select>
                      </div>
                    </div>

                    {taskType !== "clustering" ? (
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          Target column
                        </label>
                        <select
                          value={targetCol}
                          onChange={(e) => setTargetCol(e.target.value)}
                          className="wb-input w-full px-3 py-2 text-xs font-medium"
                        >
                          <option value="">Select target…</option>
                          {preview.columns_meta.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name} ({c.dtype})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          Clusters (k = {nClusters})
                        </label>
                        <input
                          type="range"
                          min={2}
                          max={8}
                          value={nClusters}
                          onChange={(e) => setNClusters(Number(e.target.value))}
                          className="w-full accent-[var(--accent)]"
                        />
                      </div>
                    )}

                    <div>
                      <p className="mb-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                        Feature columns ({featureCols.length} selected)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {preview.columns_meta
                          .filter((c) => taskType === "clustering" || c.name !== targetCol)
                          .map((c) => {
                            const active = featureCols.includes(c.name);
                            return (
                              <button
                                key={c.name}
                                type="button"
                                onClick={() => toggleCol(c.name, setFeatureCols)}
                                className={`font-mono-tech rounded-full border px-2.5 py-1 text-[11px] ${
                                  active
                                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                                }`}
                              >
                                {c.name}
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={
                        training ||
                        featureCols.length === 0 ||
                        (taskType !== "clustering" && !targetCol)
                      }
                      className="wb-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
                    >
                      {training ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      {training ? "Training model…" : "Run training"}
                    </button>
                  </form>

                  {/* Real ML run outputs */}
                  <section className="space-y-4 xl:col-span-7">
                    {!latestRun ? (
                      <EmptyState
                        icon={Cpu}
                        title="No ML runs yet"
                        description="Select features and click Run training to compute real held-out evaluation metrics or PCA cluster projections."
                      />
                    ) : (
                      <div className="wb-surface space-y-5 rounded-xl p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                          <div>
                            <h3 className="font-editorial text-2xl font-medium">
                              {latestRun.algorithm.replace(/_/g, " ")}
                            </h3>
                            <p className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                              {latestRun.task_type} · features: {latestRun.feature_cols.join(", ")}
                            </p>
                          </div>
                          <StatusBadge label="Persisted run" tone="ok" />
                        </div>

                        {latestRun.task_type === "classification" && (
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {[
                              { k: "Accuracy", v: latestRun.metrics.accuracy },
                              { k: "Precision", v: latestRun.metrics.precision_weighted },
                              { k: "Recall", v: latestRun.metrics.recall_weighted },
                              { k: "F1 (weighted)", v: latestRun.metrics.f1_weighted },
                            ].map((m) => (
                              <div key={m.k} className="wb-subtle rounded-lg p-3">
                                <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                                  {m.k}
                                </p>
                                <p className="font-editorial mt-1 text-2xl font-medium">
                                  {m.v != null ? String(m.v) : "—"}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {latestRun.task_type === "regression" && (
                          <>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                              {[
                                { k: "MAE", v: latestRun.metrics.mae },
                                { k: "MSE", v: latestRun.metrics.mse },
                                { k: "RMSE", v: latestRun.metrics.rmse },
                                { k: "R²", v: latestRun.metrics.r2 },
                              ].map((m) => (
                                <div key={m.k} className="wb-subtle rounded-lg p-3">
                                  <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                                    {m.k}
                                  </p>
                                  <p className="font-editorial mt-1 text-2xl font-medium">
                                    {m.v != null ? String(m.v) : "—"}
                                  </p>
                                </div>
                              ))}
                            </div>
                            {Array.isArray(latestRun.metrics.actual_vs_predicted) && (
                              <div className="h-[240px]">
                                <ResponsiveContainer width="100%" height="100%">
                                  <LineChart data={latestRun.metrics.actual_vs_predicted as Array<Record<string, number>>}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                                    <XAxis dataKey="index" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Legend />
                                    <Line type="monotone" dataKey="actual" stroke="#1b1c1e" strokeWidth={2} dot={false} />
                                    <Line type="monotone" dataKey="predicted" stroke="#24635f" strokeWidth={2} dot={false} />
                                  </LineChart>
                                </ResponsiveContainer>
                              </div>
                            )}
                          </>
                        )}

                        {latestRun.task_type === "clustering" && (
                          <>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                              <div className="wb-subtle rounded-lg p-3">
                                <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                                  Silhouette
                                </p>
                                <p className="font-editorial mt-1 text-2xl font-medium">
                                  {latestRun.metrics.silhouette_score != null
                                    ? String(latestRun.metrics.silhouette_score)
                                    : "—"}
                                </p>
                              </div>
                              <div className="wb-subtle rounded-lg p-3">
                                <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                                  Inertia
                                </p>
                                <p className="font-editorial mt-1 text-2xl font-medium">
                                  {String(latestRun.metrics.inertia ?? "—")}
                                </p>
                              </div>
                              <div className="wb-subtle rounded-lg p-3">
                                <p className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                                  Clusters
                                </p>
                                <p className="font-editorial mt-1 text-2xl font-medium">
                                  {String(latestRun.metrics.n_clusters ?? "—")}
                                </p>
                              </div>
                            </div>
                            {Array.isArray(latestRun.metrics.points_2d) && (
                              <div className="h-[260px]">
                                <ResponsiveContainer width="100%" height="100%">
                                  <ScatterChart>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                                    <XAxis type="number" dataKey="x" name="PCA 1" tick={{ fontSize: 11 }} />
                                    <YAxis type="number" dataKey="y" name="PCA 2" tick={{ fontSize: 11 }} />
                                    <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                                    <Scatter
                                      data={latestRun.metrics.points_2d as Array<{ x: number; y: number; cluster: number }>}
                                    >
                                      {(latestRun.metrics.points_2d as Array<{ cluster: number }>).map((pt, i) => (
                                        <Cell key={i} fill={CLUSTER_COLORS[pt.cluster % CLUSTER_COLORS.length]} />
                                      ))}
                                    </Scatter>
                                  </ScatterChart>
                                </ResponsiveContainer>
                              </div>
                            )}
                          </>
                        )}

                        {latestRun.artifacts.feature_importances &&
                          latestRun.artifacts.feature_importances.length > 0 && (
                            <div>
                              <h4 className="font-mono-tech mb-2 text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                                Feature importances
                              </h4>
                              <div className="h-[200px]">
                                <ResponsiveContainer width="100%" height="100%">
                                  <BarChart data={latestRun.artifacts.feature_importances} layout="vertical">
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                                    <XAxis type="number" tick={{ fontSize: 11 }} />
                                    <YAxis type="category" dataKey="feature" width={110} tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Bar dataKey="importance" fill="#24635f" radius={[0, 4, 4, 0]} />
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>
                            </div>
                          )}
                      </div>
                    )}

                    {mlRuns.length > 1 && (
                      <div className="wb-surface rounded-xl p-4">
                        <h4 className="font-editorial mb-2.5 text-lg font-medium">Run history</h4>
                        <div className="divide-y divide-[var(--border-hairline)] text-xs">
                          {mlRuns.map((r) => (
                            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                              <span className="font-medium text-[var(--ink-primary)]">
                                {r.algorithm} · {r.task_type}
                              </span>
                              <span className="font-mono-tech text-[var(--ink-muted)]">
                                {formatDateTime(r.created_at)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </PageShell>
  );
}
