import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PageShell, StatusBadge } from "../components/ui/Primitives";

export function AboutPage() {
  return (
    <PageShell
      eyebrow="About VeriMind"
      title="Evidence-first research intelligence."
      description="SMIT Final Year Project by Malik Tanveer (Roll No. 829410) — built to replace ungrounded AI guesses with auditable provenance, statistical transparency, and reproducible data workflows."
    >
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <section className="wb-surface space-y-4 rounded-xl p-6 lg:col-span-7">
          <h2 className="font-editorial text-2xl font-medium">Core principles</h2>
          <div className="divide-y divide-[var(--border-hairline)] text-sm leading-relaxed text-[var(--ink-secondary)]">
            <div className="py-3 first:pt-0">
              <h3 className="font-semibold text-[var(--ink-primary)]">1. Provenance before synthesis</h3>
              <p className="mt-1">
                Every extracted chunk retains its filename, page, sheet, section, or row reference so answers can be checked directly against primary material.
              </p>
            </div>
            <div className="py-3">
              <h3 className="font-semibold text-[var(--ink-primary)]">2. Honest capability boundaries</h3>
              <p className="mt-1">
                Optional models (OCR via Tesseract, DistilBERT sentiment, spaCy NER, and remote LLM providers) are explicitly labeled as unavailable when unconfigured rather than simulated.
              </p>
            </div>
            <div className="py-3">
              <h3 className="font-semibold text-[var(--ink-primary)]">3. Diagnostic, not disguised probability</h3>
              <p className="mt-1">
                Claim verification reports lexical overlap, supporting source count, negation cues, and numeric disagreements transparently as heuristic signals requiring human review.
              </p>
            </div>
            <div className="py-3 last:pb-0">
              <h3 className="font-semibold text-[var(--ink-primary)]">4. Reproducible data engineering</h3>
              <p className="mt-1">
                Tabular cleaning operations never overwrite raw uploads; each transformation creates a persisted CSV version and logs real metrics inside SQLite.
              </p>
            </div>
          </div>
        </section>

        <aside className="space-y-5 lg:col-span-5">
          <div className="wb-surface rounded-xl p-6">
            <h2 className="font-editorial text-xl font-medium">Project metadata</h2>
            <dl className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--ink-muted)]">Project</dt>
                <dd className="font-medium text-[var(--ink-primary)]">VeriMind Workbench</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--ink-muted)]">Program</dt>
                <dd className="font-medium text-[var(--ink-primary)]">SMIT Final Year Project</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--ink-muted)]">Author</dt>
                <dd className="font-medium text-[var(--ink-primary)]">Malik Tanveer (829410)</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--ink-muted)]">Backend</dt>
                <dd className="font-mono-tech text-[var(--ink-primary)]">FastAPI · SQLAlchemy · ChromaDB</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[var(--ink-muted)]">Frontend</dt>
                <dd className="font-mono-tech text-[var(--ink-primary)]">React · TypeScript · Tailwind v4</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              <StatusBadge label="No fake metrics" tone="ok" />
              <StatusBadge label="Local persistence" tone="ok" />
              <StatusBadge label="Development build" tone="warn" />
            </div>
          </div>

          <div className="wb-subtle rounded-xl p-5">
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Need troubleshooting instructions or supported file formats? Check the Help reference.
            </p>
            <Link
              to="/help"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Open Help & Troubleshooting
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
