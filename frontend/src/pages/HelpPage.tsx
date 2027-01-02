import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { PageShell, StatusBadge } from "../components/ui/Primitives";
import { API_BASE } from "../services/api";

const FAQS = [
  {
    q: "How do I start the VeriMind backend and connect the UI?",
    a: "From the repository root, start FastAPI via `cd backend; uvicorn app.main:app --reload`. The frontend targets http://localhost:8000 (or VITE_API_BASE when configured).",
  },
  {
    q: "Which file formats are validated and indexed?",
    a: "PDF, DOCX, TXT, CSV, XLSX, XLS, PNG, JPG, and JPEG up to 20 MB per file. Uploads undergo extension, size, null-byte, and magic-byte signature validation before extraction.",
  },
  {
    q: "Why does OCR or spaCy show as unavailable?",
    a: "Tesseract OCR (pytesseract + Windows binary) and spaCy (en_core_web_sm) are optional dependencies. VeriMind surfaces their actual runtime status from `/api/system/status` instead of simulating results.",
  },
  {
    q: "Does Data Lab overwrite my original CSV/XLSX upload?",
    a: "No. Every cleaning step writes a new versioned CSV inside `data/derived/` and records its metadata in SQLite `dataset_versions` and `cleaning_steps`.",
  },
  {
    q: "How are LLM synthesis keys handled?",
    a: "API keys for Groq, Gemini, and OpenAI are loaded strictly on the backend from `.env` and never returned to the browser. If none are configured, VeriMind falls back to extractive passage retrieval.",
  },
];

export function HelpPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <PageShell
      eyebrow="Help & Reference"
      title="Help"
      description="Quick-start instructions, supported formats, and honest capability boundaries for the VeriMind workbench."
    >
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-8">
          <h2 className="font-editorial text-2xl font-medium">Frequently asked questions</h2>
          <div className="wb-surface divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl">
            {FAQS.map((item, idx) => {
              const open = openIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenIdx(open ? null : idx)}
                    aria-expanded={open}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]/50"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {open && (
                    <div className="px-5 pb-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <aside className="space-y-5 lg:col-span-4">
          <div className="wb-surface rounded-xl p-5">
            <h2 className="font-editorial text-xl font-medium">Supported formats</h2>
            <ul className="mt-3 space-y-2 text-xs text-[var(--ink-secondary)]">
              <li className="flex items-center justify-between">
                <span className="font-mono-tech font-medium text-[var(--ink-primary)]">.pdf</span>
                <StatusBadge label="PyMuPDF + tables" tone="ok" />
              </li>
              <li className="flex items-center justify-between">
                <span className="font-mono-tech font-medium text-[var(--ink-primary)]">.docx</span>
                <StatusBadge label="python-docx" tone="ok" />
              </li>
              <li className="flex items-center justify-between">
                <span className="font-mono-tech font-medium text-[var(--ink-primary)]">.txt</span>
                <StatusBadge label="UTF-8 lines" tone="ok" />
              </li>
              <li className="flex items-center justify-between">
                <span className="font-mono-tech font-medium text-[var(--ink-primary)]">.csv / .xlsx / .xls</span>
                <StatusBadge label="Data Lab + ML" tone="ok" />
              </li>
              <li className="flex items-center justify-between">
                <span className="font-mono-tech font-medium text-[var(--ink-primary)]">.png / .jpg</span>
                <StatusBadge label="Optional OCR" tone="warn" />
              </li>
            </ul>
          </div>

          <div className="wb-surface rounded-xl p-5">
            <h2 className="font-editorial text-xl font-medium">Interactive API Docs</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Inspect every live endpoint schema directly on FastAPI Swagger UI.
            </p>
            <a
              href={`${API_BASE}/docs`}
              target="_blank"
              rel="noreferrer"
              className="wb-btn-secondary mt-3 inline-flex rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              Open {API_BASE}/docs
            </a>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
