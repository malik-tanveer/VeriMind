import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Hash, Loader2, Sparkles, Tag } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { api, extractApiError } from "../services/api";
import {
  ErrorBanner,
  PageShell,
  StatusBadge,
  UnavailableNotice,
} from "../components/ui/Primitives";

export function NLPLabPage() {
  const { systemStatus } = useWorkspace();

  const [sentimentInput, setSentimentInput] = useState("");
  const [sentimentRes, setSentimentRes] = useState<{
    model: string;
    results: Array<{ label: string; score: number }>;
  } | null>(null);
  const [sentimentErr, setSentimentErr] = useState("");
  const [sentimentBusy, setSentimentBusy] = useState(false);

  const [nerInput, setNerInput] = useState("");
  const [nerMode, setNerMode] = useState<"regex" | "spacy">("regex");
  const [nerRes, setNerRes] = useState<{
    method: string;
    note?: string;
    entities: Array<{ text: string; label: string; start: number; end: number }>;
  } | null>(null);
  const [nerErr, setNerErr] = useState("");
  const [nerBusy, setNerBusy] = useState(false);

  const [kwInput, setKwInput] = useState("");
  const [kwRes, setKwRes] = useState<Array<{ term: string; count: number; frequency_pct: number }>>([]);
  const [kwErr, setKwErr] = useState("");
  const [kwBusy, setKwBusy] = useState(false);

  const transformersInstalled = !!systemStatus?.nlp_packages.transformers;
  const spacyInstalled = !!systemStatus?.nlp_packages.spacy;

  async function runSentiment() {
    const lines = sentimentInput
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;
    setSentimentBusy(true);
    setSentimentErr("");
    setSentimentRes(null);
    try {
      const data = await api.sentiment(lines);
      setSentimentRes(data);
    } catch (err) {
      setSentimentErr(extractApiError(err, "Sentiment model unavailable."));
    } finally {
      setSentimentBusy(false);
    }
  }

  async function runNer() {
    if (!nerInput.trim()) return;
    setNerBusy(true);
    setNerErr("");
    setNerRes(null);
    try {
      if (nerMode === "spacy") {
        const data = await api.ner(nerInput.trim());
        setNerRes({ method: "spacy", entities: data.entities });
      } else {
        const data = await api.regexNer(nerInput.trim());
        setNerRes(data);
      }
    } catch (err) {
      setNerErr(extractApiError(err, "Entity extraction failed."));
    } finally {
      setNerBusy(false);
    }
  }

  async function runKeywords() {
    if (!kwInput.trim()) return;
    setKwBusy(true);
    setKwErr("");
    try {
      const data = await api.keywords(kwInput.trim(), 12);
      setKwRes(data.keywords);
    } catch (err) {
      setKwErr(extractApiError(err, "Keyword extraction failed."));
    } finally {
      setKwBusy(false);
    }
  }

  return (
    <PageShell
      eyebrow="Module 04 · Language Analysis"
      title="NLP Lab"
      description="Run optional transformer/spaCy models when installed on the backend, or deterministic frequency and pattern heuristics with explicit method labeling."
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Sentiment Analysis */}
        <section className="wb-surface flex flex-col gap-4 rounded-xl p-5 xl:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial flex items-center gap-2 text-2xl font-medium">
                <Sparkles className="h-5 w-5 text-[var(--accent)]" />
                Sentiment Analysis
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Calls <code>POST /api/sentiment</code> (one sentence per line). First run may download Hugging Face weights.
              </p>
            </div>
            <StatusBadge
              label={transformersInstalled ? "transformers ready" : "unavailable"}
              tone={transformersInstalled ? "ok" : "warn"}
            />
          </div>

          {!transformersInstalled && (
            <UnavailableNotice
              title="DistilBERT Sentiment"
              reason="The transformers package is not installed in the backend Python environment."
            />
          )}

          <textarea
            rows={4}
            value={sentimentInput}
            onChange={(e) => setSentimentInput(e.target.value)}
            placeholder={"Enter one text line per sample…\ne.g. Revenue rose steadily with lower churn."}
            className="wb-input w-full px-3 py-2.5 text-sm"
          />

          <button
            type="button"
            disabled={sentimentBusy || !sentimentInput.trim()}
            onClick={runSentiment}
            className="wb-btn-primary inline-flex w-fit items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
          >
            {sentimentBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            Analyze sentiment
          </button>

          {sentimentErr && <ErrorBanner message={sentimentErr} />}

          {sentimentRes && (
            <div className="wb-subtle space-y-2 rounded-lg p-3.5">
              <p className="font-mono-tech text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Model: {sentimentRes.model}
              </p>
              {sentimentRes.results.map((r, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs first:border-0 first:pt-0"
                >
                  <span className="truncate pr-3 text-[var(--ink-primary)]">Line {i + 1}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={r.label}
                      tone={r.label.toUpperCase().includes("POS") ? "ok" : "danger"}
                    />
                    <span className="font-mono-tech text-[var(--ink-secondary)]">
                      {(r.score * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Named Entity Recognition */}
        <section className="wb-surface flex flex-col gap-4 rounded-xl p-5 xl:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial flex items-center gap-2 text-2xl font-medium">
                <Tag className="h-5 w-5 text-[var(--accent)]" />
                Entity Extraction (NER)
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Switch explicitly between deterministic regex heuristics and optional spaCy NER.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setNerMode("regex")}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  nerMode === "regex" ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm" : "text-[var(--ink-secondary)]"
                }`}
              >
                Regex heuristic
              </button>
              <button
                type="button"
                onClick={() => setNerMode("spacy")}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  nerMode === "spacy" ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm" : "text-[var(--ink-secondary)]"
                }`}
              >
                spaCy
              </button>
            </div>
          </div>

          {nerMode === "spacy" && !spacyInstalled && (
            <UnavailableNotice
              title="spaCy NER"
              reason="spaCy is not installed in the backend environment. Install spacy and en_core_web_sm, or use the labeled regex heuristic mode."
            />
          )}

          <textarea
            rows={4}
            value={nerInput}
            onChange={(e) => setNerInput(e.target.value)}
            placeholder="Paste a passage containing names, dates, currencies, percentages, URLs, or emails…"
            className="wb-input w-full px-3 py-2.5 text-sm"
          />

          <button
            type="button"
            disabled={nerBusy || !nerInput.trim()}
            onClick={runNer}
            className="wb-btn-primary inline-flex w-fit items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
          >
            {nerBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            Extract entities
          </button>

          {nerErr && <ErrorBanner message={nerErr} />}

          {nerRes && (
            <div className="wb-subtle space-y-2.5 rounded-lg p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tech text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Method: {nerRes.method}
                </span>
                <span className="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
                  {nerRes.entities.length} found
                </span>
              </div>
              {nerRes.note && <p className="text-[11px] text-[var(--ink-muted)]">{nerRes.note}</p>}
              {nerRes.entities.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">No entities detected.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {nerRes.entities.map((ent, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs"
                    >
                      <span className="font-medium text-[var(--ink-primary)]">{ent.text}</span>
                      <span className="font-mono-tech text-[10px] font-semibold text-[var(--accent)]">
                        {ent.label}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Keyword frequency extraction */}
        <section className="wb-surface rounded-xl p-5 xl:col-span-12">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial flex items-center gap-2 text-2xl font-medium">
                <Hash className="h-5 w-5 text-[var(--accent)]" />
                Term Frequency Keywords
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Deterministic stopword-filtered frequency counts via <code>POST /api/nlp/keywords</code>.
              </p>
            </div>
            <StatusBadge label="statistical_frequency" tone="ok" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <textarea
                rows={6}
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                placeholder="Paste any passage, excerpt, or research abstract to inspect dominant terms…"
                className="wb-input w-full px-3 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={kwBusy || !kwInput.trim()}
                onClick={runKeywords}
                className="wb-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
              >
                {kwBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Extract terms
              </button>
              {kwErr && <ErrorBanner message={kwErr} />}
            </div>

            <div className="lg:col-span-7">
              {kwRes.length === 0 ? (
                <div className="wb-subtle flex h-full min-h-[180px] items-center justify-center rounded-xl px-4 text-center text-xs text-[var(--ink-muted)]">
                  Submit text to plot actual term counts.
                </div>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={kwRes} layout="vertical" margin={{ left: 20, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "var(--ink-secondary)" }} />
                      <YAxis
                        type="category"
                        dataKey="term"
                        width={110}
                        tick={{ fontSize: 11, fill: "var(--ink-primary)" }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--bg-surface)",
                          border: "1px solid var(--border-strong)",
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" fill="#24635f" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
