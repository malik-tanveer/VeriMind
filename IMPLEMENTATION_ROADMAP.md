# VeriMind — Phased Implementation Roadmap

**Date:** 2026-12-29  
**Execution Principle:** Verify each stage with real tests before advancing. Preserve all 12 existing notebooks, keep existing `research.py` helpers backward-compatible, never fabricate metrics or citations, and prioritize free/open-source local execution.

---

## Dependency & Environment Strategy

- **Existing Python 3.14 environment** already provides: `fastapi`, `sqlalchemy`, `chromadb`, `pymupdf`, `pymupdf4llm`, `sentence-transformers`, `transformers`, `torch`, `scikit-learn`, `pandas`, `numpy`, `scipy`, `plotly`, `groq`, `google-genai`, `openpyxl`, `reportlab`, `pytest`.
- **Minimal optional additions (only where genuinely needed & Python 3.14-compatible):**
  - Backend: `python-docx` (`.docx` extraction), `xlrd` (`.xls` extraction), `rank-bm25` (or lightweight pure-Python BM25 — zero extra dependency!).
  - Frontend: `plotly.js-dist-min` + `@types/plotly.js` (or minimal typed wrapper), `lucide-react` (clean minimal icons).
- **No paid services required:** SQLite + local ChromaDB + PyMuPDF + Sentence-Transformers + scikit-learn + optional LLM keys already present in `.env` (with extractive-only fallback).
- **Note on sample datasets:** Commit `6a5f1d1` deleted `datasets/samples/demo.csv` and `datasets/samples/verification_benchmark.json`. Confirm with user before restoring them from git history so `notebooks/06_data_profiling.ipynb` works again.

---

## Stage-by-Stage Plan

### Stage 1 — Existing Project Audit *(COMPLETE)*
- Inspect entire codebase, notebooks, datasets, `.env` var names, git history, Python/Node environments, existing tests and build.
- Create `PROJECT_AUDIT.md`, `RESEARCH_GAP_ANALYSIS.md`, `SYSTEM_ARCHITECTURE.md`, `IMPLEMENTATION_ROADMAP.md`.
- **Gate:** Present audit, gaps, and roadmap to user before major architectural changes.

### Stage 2 — Research Paper Discovery & Organization
- Search legitimate scholarly sources (arXiv, ACL Anthology, Semantic Scholar, Papers with Code) across all 6 categories (RAG, Document AI & OCR, Fact Verification, Chart/Table QA, Data Science & ML, NLP).
- Verify authentic titles, authors, years, venues, DOIs, abstracts, and URLs. Download legally open-access PDFs (e.g., arXiv) into `research_papers/<category>/`.
- Produce:
  - `research_metadata/papers.json`
  - `research_notes/literature_review.md`
  - `research_notes/research_to_implementation.md`
- **Gate:** Every record has verified source URL; download status accurately logged.

### Stage 3 — Core Backend Foundation & Persistence
- Create `core/config.py` (`pydantic-settings` loading `.env`), `core/database.py` (SQLAlchemy + SQLite), `core/models.py`, `core/security.py`, `core/logging.py`.
- Replace in-memory `WORKSPACES` dict with SQLite persistence.
- Fix `GET /api/workspaces` data leak (never return `path` or raw `text`).
- Add live `/api/system/status` health checks (API, DB, Vector DB, Embedding Model, LLM Providers, OCR).
- Add real Activity Log recording.
- **Gate:** `pytest` passes persistence across app re-instantiation + upload security tests.

### Stage 4 — Document Processing, Chunking & OCR Pipeline
- Extend `services/process.py` for `.pdf`, scanned PDF detection, `.txt`, `.csv`, `.xlsx`, `.xls` (if `xlrd` present), `.docx` (if `python-docx` present), `.png`/`.jpg`/`.jpeg`.
- Extract tables from PDFs using `pymupdf` / `pymupdf4llm`.
- Build `services/chunking.py` (page- & section-aware overlapping chunker retaining full provenance).
- Upgrade `services/vision.py` (Tesseract if available, optional Gemini Vision hook for OCR/chart inspection when explicitly enabled, honest status when unavailable).
- Move heavy extraction/indexing off event loop via `BackgroundTasks` / threadpool with tracked DB status.
- **Gate:** Upload + chunk + provenance tests pass across PDF, TXT, CSV, XLSX, and image error handling.

### Stage 5 — Complete Hybrid RAG Engine
- Build `services/embeddings.py` (cached Sentence-Transformers, batch encoding, model health).
- Build `services/vector_store.py` (abstract interface + persistent `ChromaVectorStore` + optional `PineconeVectorStore` when `PINECONE_API_KEY` is configured).
- Build `services/retrieval.py` (BM25 sparse + dense semantic + Reciprocal Rank Fusion + metadata filtering + optional cross-encoder reranking + query rewriting).
- Build `services/llm_provider.py` (Groq / Gemini / OpenAI REST / extractive-only fallback — fix Groq default model name).
- Add RAG Studio endpoints (`/chunks`, `/retrieval/explorer`, `/vector/status`, `/rag/eval`).
- **Gate:** Retrieval tests verify persistent indexing, hybrid RRF ranking, workspace isolation, and `"Not Found in Uploaded Sources."` abstention.

### Stage 6 — Evidence Verification & Multi-Document Intelligence
- Unify `services/research.py::verify_claim` and `services/verify.py::verify` into one canonical verification engine; fix dead branch and false-conflict bug.
- Implement structured response separation: `facts`, `interpretations`, `conflicts`, `uncertainty`, `evidence`.
- Add cross-document retrieval, multi-document comparison endpoint, and conflict pairing (always surface both conflicting sources).
- Add diagnostic confidence breakdown (never present cosine similarity as calibrated probability).
- **Gate:** Conflict, multi-support, partial-number, and missing-evidence unit + API tests pass.

### Stage 7 — Data Cleaning, Profiling & EDA Engine
- Build `services/data_engine.py`:
  - Full exploration (shape, dtypes, memory, missing, duplicates, unique counts, numeric/categorical summaries, data quality score).
  - Non-destructive Cleaning Studio: preview → approve/reject → apply → versioned CSV snapshot → transformation history → undo.
  - Operations: mean/median/mode/KNN/Iterative imputation, deduplication, dtype cast, rename, string norm, date parsing, IQR/z-score/IsolationForest/LOF outlier detection, one-hot/label encoding, standard/minmax scaling.
  - EDA: correlation matrix, distributions, group-by, aggregation, trends, outlier summary.
  - Export: cleaned CSV (formula-safe), cleaned Excel, JSON/HTML/PDF quality report.
- **Gate:** Cleaning preview does not mutate original file; undo restores exact prior version; export verified.

### Stage 8 — Interactive Visualization & Machine Learning Lab
- Add Plotly JSON spec generators in backend for Bar, Line, Pie/Donut, Scatter, Histogram, Box, Violin, Heatmap, Correlation Matrix, Area, Time-series.
- Build `services/ml_engine.py`:
  - Supervised Regression: Linear, Random Forest, Decision Tree (`MAE`, `MSE`, `RMSE`, `R²`).
  - Supervised Classification: Logistic Regression, Random Forest, Decision Tree, KNN, Naive Bayes, SVM (`Accuracy`, `Precision`, `Recall`, `F1`, Confusion Matrix, `ROC-AUC`).
  - Unsupervised: K-Means, DBSCAN, PCA.
  - Leak-free `Pipeline` + `ColumnTransformer` fit strictly on training split, model run persistence, side-by-side comparison, artifact/report export.
- **Gate:** ML tests verify zero leakage, accurate metrics on held-out split, and proper error messages on invalid targets.

### Stage 9 — Text Intelligence, NLP Lab & Unified AI Assistant
- Build `services/nlp_engine.py`: Sentiment Analysis, NER (spaCy/HF if available, honest rule-based fallback labeled clearly), Text Classification, Keyword Extraction (TF-IDF/RAKE), Extractive/LLM Summarization, Semantic Similarity, Text Comparison, Topic Analysis (TF-IDF + NMF/LDA).
- Build `services/assistant_service.py`: Context-aware assistant routing numeric dataset questions to real Pandas computations, document questions to RAG citations, and comparison/verification questions to the verification engine.
- **Gate:** NLP & assistant API tests pass with clear attribution labels (`computed`, `retrieved`, `interpreted`, `unsupported`).

### Stage 10 — Professional Dark-Theme Frontend & Interactive Dashboard
- Redesign `frontend/` into a modular, responsive dark-theme SaaS workspace (black/charcoal surfaces, crisp white text, subtle gray borders, minimal accents, smooth transitions).
- Build collapsible sidebar, top bar, contextual evidence/assistant panel, and mobile nav.
- Implement all 9 views: Dashboard, Document Intelligence, RAG Studio, Data Intelligence, Machine Learning, NLP Lab, Research Center, AI Assistant, System.
- Integrate Plotly interactive charts, PDF page viewer/preview, diff/conflict cards, cleaning preview/undo table, and real empty/loading/error states.
- **Gate:** `tsc -b && vite build` succeeds cleanly with zero unused dead buttons or fake metrics.

### Stage 11 — Full Frontend–Backend Integration & Polish
- Wire every control, upload, chart, filter, export, and health badge to real backend API endpoints.
- Fix Vite ESM config warning and verify API URL configuration via `VITE_API_BASE_URL`.
- Verify live end-to-end flow: upload PDF + CSV → multi-doc ask → verify conflict → clean dataset → EDA chart → train ML model → NLP analyze → browse research papers → inspect dashboard KPIs & system health.

### Stage 12 — Testing, Evaluation, Optimization & Final Documentation
- Expand automated tests (unit + API + RAG eval + data/ML/NLP tests).
- Run real RAG evaluation metrics (`Recall@K`, `MRR`, `Hit Rate`, `Context Precision`, `Context Recall`) on verified evaluation fixtures / subsets—clearly distinguishing synthetic vs real benchmark runs.
- Finalize all required docs:
  - `README.md`, `PROJECT_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `IMPLEMENTATION_ROADMAP.md`, `RESEARCH_GAP_ANALYSIS.md`
  - `API_DOCUMENTATION.md`, `RAG_DOCUMENTATION.md`, `DATA_ANALYTICS_DOCUMENTATION.md`, `ML_DOCUMENTATION.md`, `SETUP_GUIDE.md`
- **Gate:** Clean test run, clean frontend build, exact Windows setup commands verified.
