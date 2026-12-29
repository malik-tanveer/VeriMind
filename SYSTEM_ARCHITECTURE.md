# VeriMind — Target System Architecture

**Version:** 1.0 (Architecture Proposal following Phase 1 Audit)  
**Date:** 2026-12-29

---

## 1. Architectural Principles

1. **Evidence-First, Zero Fabrication:** Retrieved facts, computed statistics, LLM-generated interpretations, and unsupported claims are returned in distinct structured fields. When evidence is absent, the system explicitly returns `"Not Found in Uploaded Sources."`
2. **Non-Destructive Data Integrity:** Original uploaded files and raw datasets are immutable. Data cleaning operates on versioned derived copies with preview, approve/reject, audit history, and undo.
3. **Local-First & Free-Tier Friendly:** SQLite (SQLAlchemy), local ChromaDB, PyMuPDF, Sentence-Transformers, scikit-learn, and Plotly work offline/locally with zero mandatory paid APIs. External services (Pinecone, Groq, Gemini, OpenAI) are pluggable optional providers behind clean interfaces.
4. **Honest Health & Transparency:** Every system status indicator, metric, and model label reflects real runtime state—never hardcoded or synthetic claims.
5. **Modular Separation:** Thin FastAPI routers delegate to cohesive domain services; frontend consumes typed REST APIs with zero business logic or secrets in client code.

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TD
    UI["React + TypeScript + Vite UI (Dark Theme, Plotly)"]
    API["FastAPI Application Layer (REST + OpenAPI + Validation)"]

    subgraph Core["Core Infrastructure"]
        CFG["Config & Env Loader (pydantic-settings)"]
        DB["SQLAlchemy + SQLite (verimind.db)"]
        FS["Secure File Store (data/uploads/{ws_id})"]
        LOG["Activity & Audit Logger"]
        HEALTH["Live System Health Service"]
    end

    subgraph DocRAG["Document, RAG & Verification Engine"]
        PROC["Ingestion & Extraction (PyMuPDF, pymupdf4llm, DOCX, CSV, XLSX, XLS)"]
        OCR["OCR / Vision Adapter (Tesseract / Optional Gemini Vision)"]
        CHUNK["Page- & Section-Aware Chunker + Provenance"]
        EMB["Embedding Service (Sentence-Transformers, Cached)"]
        VDB["Vector Store Abstraction (ChromaDB Local | Optional Pinecone)"]
        HYB["Hybrid Retriever (BM25 + Dense + RRF + Reranker)"]
        VER["Evidence Verification & Contradiction Engine"]
        LLM["LLM Router (Groq | Gemini | OpenAI | Extractive Fallback)"]
    end

    subgraph DataML["Data Intelligence, ML & NLP Engine"]
        PROF["Data Explorer & Quality Scorer"]
        CLEAN["Cleaning Studio (Preview / Apply / History / Undo)"]
        EDA["EDA & Plotly Chart Spec Builder"]
        ML["ML Lab (Regression, Classification, Clustering, PCA)"]
        NLP["NLP Lab (Sentiment, NER, Keywords, Summary, Similarity, Topics)"]
    end

    RES["Research Center (papers.json, PDFs, Literature Review, Compare)"]

    UI --> API
    API --> Core
    API --> DocRAG
    API --> DataML
    API --> RES
    PROC --> OCR
    PROC --> CHUNK
    CHUNK --> EMB
    EMB --> VDB
    HYB --> VDB
    HYB --> VER
    VER --> LLM
    PROF --> CLEAN
    CLEAN --> EDA
    EDA --> ML
    Core --> DB
    Core --> FS
```

---

## 3. Backend Module Layout (`backend/app/`)

```text
backend/app/
├── main.py                     # App factory, CORS, exception handlers, router registration
├── core/
│   ├── config.py               # pydantic-settings loading .env safely (no hardcoded secrets)
│   ├── database.py             # SQLAlchemy engine, SessionLocal, Base, init_db()
│   ├── models.py               # ORM models (Workspace, Document, Chunk, DatasetVersion,
│   │                           #   CleaningStep, QueryLog, MLRun, ResearchPaper, ActivityLog)
│   ├── security.py             # Upload validation (magic bytes, size, filename), formula escaping
│   └── logging.py              # Structured logging + DB activity log helper
├── api/
│   ├── system.py               # /health, /api/system/status, /api/system/activity, /api/dashboard
│   ├── workspaces.py           # /api/workspaces CRUD
│   ├── documents.py            # Upload (bg task option), list, detail, delete, PDF page preview
│   ├── rag.py                  # /ask, /multi-ask, /compare, /verify, /chunks, /retrieval/eval
│   ├── datasets.py             # /explore, /clean/preview, /clean/apply, /clean/undo, /eda, /viz, /export
│   ├── ml.py                   # /train, /runs, /compare, /export
│   ├── nlp.py                  # /sentiment, /ner, /keywords, /summarize, /similarity, /topics
│   ├── assistant.py            # /api/assistant/chat (context-aware router)
│   └── research.py             # /papers, /papers/compare, /papers/{id}/pdf, /literature-review
└── services/
    ├── process.py              # Existing extraction entrypoints (extended with DOCX, XLS, tables)
    ├── vision.py               # OCR adapter + scanned PDF detection + optional VLM hook
    ├── chunking.py             # Semantic / overlapping page- & section-aware chunker
    ├── embeddings.py           # Cached Sentence-Transformers wrapper (batch encode, model info)
    ├── vector_store.py         # Abstract VectorStore + ChromaVectorStore + PineconeVectorStore
    ├── retrieval.py            # BM25 sparse + dense + RRF hybrid + metadata filter + reranker
    ├── llm_provider.py         # Unified Groq / Gemini / OpenAI / None fallback adapter
    ├── verify.py               # Unified Evidence Verification & Conflict Detection (replaces dup)
    ├── research.py             # Preserved deterministic primitives for notebooks compatibility
    ├── models.py               # Preserved lazy adapter facade for backwards compatibility
    ├── data_engine.py          # Profiling, quality score, cleaning ops, EDA, Plotly JSON specs
    ├── ml_engine.py            # Leak-free sklearn Pipelines, CV/split, metrics, comparisons
    ├── nlp_engine.py           # Sentiment, NER, keywords, summary, similarity, topic modeling
    ├── assistant_service.py    # Intent router: tabular calc vs RAG evidence vs NLP vs explain
    └── research_library.py     # Loader/search/compare over research_metadata/papers.json
```

---

## 4. Data Persistence Schema (SQLite via SQLAlchemy)

| Table | Purpose | Key Fields |
|---|---|---|
| `workspaces` | Logical isolation unit | `id`, `name`, `description`, `created_at` |
| `documents` | Uploaded file metadata & status | `id`, `workspace_id`, `filename`, `file_ext`, `mime_type`, `file_size`, `storage_path`, `doc_type`, `status`, `page_count`, `char_count`, `chunk_count`, `ocr_used`, `error_message`, `created_at` |
| `chunks` | Extracted text/table units with provenance | `id`, `document_id`, `workspace_id`, `chunk_index`, `text`, `page`, `sheet`, `row_start`, `row_end`, `section`, `content_type` (`text`/`table`/`ocr`), `ocr_confidence`, `embedding_id` |
| `dataset_versions` | Non-destructive CSV/XLSX snapshots | `id`, `document_id`, `version_num`, `storage_path`, `row_count`, `col_count`, `quality_score`, `created_at` |
| `cleaning_steps` | Full transformation audit & undo log | `id`, `document_id`, `version_id`, `operation`, `params_json`, `affected_rows`, `affected_cols`, `summary`, `applied_at` |
| `query_logs` | RAG query/verification history & telemetry | `id`, `workspace_id`, `mode`, `query_text`, `method`, `hit_count`, `status`, `latency_ms`, `created_at` |
| `ml_runs` | Trained ML experiments & metrics | `id`, `workspace_id`, `document_id`, `task_type`, `algorithm`, `target_col`, `feature_cols_json`, `params_json`, `metrics_json`, `artifacts_json`, `created_at` |
| `activity_logs` | Unified dashboard activity feed | `id`, `workspace_id`, `event_type`, `entity_type`, `entity_id`, `message`, `level`, `created_at` |

*Note: Raw uploaded files stay immutable under `data/uploads/{workspace_id}/{doc_id}{ext}`; cleaned versions live separately under `data/derived/{workspace_id}/{doc_id}/v{n}.csv`.*

---

## 5. RAG & Evidence-First Response Contract

Every `/ask`, `/multi-ask`, and `/verify` response separates factual provenance from synthesis:

```json
{
  "query": "What was January revenue?",
  "answer": "January revenue is reported as 1200 in report.pdf (p. 2), while ledger.csv (row 3) reports 1250.",
  "found": true,
  "retrieval_method": "hybrid_rrf_bm25_dense",
  "synthesis_provider": "groq | gemini | openai | extractive_only",
  "facts": [
    {
      "statement": "January revenue was 1200 dollars.",
      "source": "report.pdf",
      "page": 2,
      "sheet": null,
      "row": null,
      "content_type": "text",
      "retrieval_score": 0.84,
      "lexical_score": 0.72
    }
  ],
  "interpretations": ["The two sources differ by 50 dollars (4.2%)."],
  "conflicts": [
    {
      "type": "numeric_mismatch",
      "values": ["1200", "1250"],
      "sources": ["report.pdf (p. 2)", "ledger.csv (row 3)"]
    }
  ],
  "uncertainty": {
    "level": "medium",
    "reason": "Conflicting numeric values found across 2 sources.",
    "diagnostics": {
      "top_dense_score": 0.84,
      "source_count": 2,
      "has_conflict": true,
      "note": "Diagnostic retrieval signals only — not calibrated factual probability."
    }
  },
  "evidence": []
}
```

When no chunk passes the relevance threshold, `found: false` and `answer: "Not Found in Uploaded Sources."`.

---

## 6. Frontend Architecture (`frontend/src/`)

- **Design System:** Modern dark theme — `#0a0a0c` canvas, `#121216` elevated panels, `#1e1e24` hairline borders, crisp `#f4f4f5` typography, muted `#9ca3af` labels, restrained emerald/amber/red semantic status indicators.
- **Navigation Shell:** Collapsible left sidebar + slim top header (workspace selector, live API health dot, quick upload) + scrollable main workspace + optional contextual evidence/assistant drawer + responsive mobile drawer.
- **Visualization:** Interactive Plotly charts (`plotly.js-dist-min` wrapper component) rendering backend-computed JSON specs with hover, zoom, legends, and export.
- **Route/View Map:**
  1. **Dashboard** — Overview KPIs (real DB counts), upload/processing/activity charts, live System Health.
  2. **Document Intelligence** — Document Library, Upload, PDF/Page Reader, Multi-Document Chat, Document Comparison, Evidence Explorer.
  3. **RAG Studio** — RAG Playground (lexical / dense / hybrid toggle), Retrieval Explorer, Chunk Explorer, Embeddings & Vector DB Status, Retrieval Eval.
  4. **Data Intelligence** — Dataset Library, Data Explorer, Data Cleaning Studio (preview/approve/undo), EDA Studio, Plotly Visualization Studio, Export.
  5. **Machine Learning** — ML Workspace, Model Training, Evaluation (metrics + plots), Model Comparison.
  6. **NLP Lab** — Sentiment, NER, Text Analysis (keywords, summary, similarity, topics).
  7. **Research Center** — Paper Library (search/filter), PDF Preview, Literature Review, Research-to-Implementation Mapping, Side-by-Side Comparison.
  8. **AI Assistant** — Unified workspace-aware chat distinguishing evidence, computations, interpretations, and unsupported claims.
  9. **System** — Activity Logs, Settings / API Configuration status (masked — never exposes keys), System Health.

---

## 7. Security & Reliability Controls

- **Zero Secrets in Frontend:** API keys live strictly in backend `.env`, loaded via `pydantic-settings`. Settings UI shows only `configured: true/false` and provider name.
- **Strict Upload Validation:** Extension allowlist + magic-byte signature checks + max file size (`20 MB` default, configurable) + UUID disk names + path-containment check inside `UPLOAD_DIR`.
- **Safe Tabular Execution:** Zero `eval()` / `exec()` / arbitrary LLM-generated Python execution. Data operations use explicit allowlisted Pandas/scikit-learn APIs.
- **Export Sanitization:** Neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`) on CSV exports.
- **CORS & Error Hygiene:** Env-configurable allowed origins; clean structured error messages without leaking tracebacks or filesystem paths.
- **Background Processing:** Heavy ingestion/indexing runs safely via threadpool / FastAPI `BackgroundTasks` with tracked DB document statuses (`pending` → `processing` → `ready` / `failed`).
