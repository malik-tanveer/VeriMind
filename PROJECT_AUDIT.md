# VeriMind — Complete Project Audit

**Project:** VeriMind — Evidence-First Multi-Modal Intelligence & Data Verification Platform  
**Author / FYP:** Malik Tanveer (SMIT Roll No. 829410)  
**Audit Date:** 2026-12-29  
**Repository Root:** `d:\VeriMind`  
**Git HEAD:** `771ad52` (`Updated the UI and Upgraded`)

> **Scope & Safety Note:** This audit is strictly read-only. No existing notebooks, datasets, backend modules, or frontend files were modified or deleted. Secret values in `.env` were never inspected or printed—only variable names and presence status were checked.

---

## 1. Executive Summary

VeriMind currently exists as a **functional early-stage prototype (v0.2.0)** with a minimal FastAPI backend, a single-page React/Vite frontend, 12 synthetic baseline Jupyter notebooks with saved outputs, and stub documentation files. The existing test suite passes (`5 passed` in `backend/tests`), and the frontend production build succeeds (`vite build`, 1.03s).

However, **significant gaps exist between the current prototype and the SMIT FYP Proposal / target platform**:
- **Zero database persistence** (all workspaces/documents live in a Python dict `WORKSPACES = {}`).
- **No vector database integration** (embeddings are recomputed from scratch on CPU per query; `chromadb` is installed locally, `pinecone` is neither installed nor configured).
- **No LLM synthesis layer** (API keys for Groq, Gemini, and OpenAI are present in `.env`, but `.env` is never loaded and no LLM SDK is invoked).
- **No Data Cleaning, EDA, Plotly Visualization, ML Lab, Multi-Document Comparison, or Research Center**.
- **Broken reproducibility:** `datasets/samples/demo.csv` and `datasets/samples/verification_benchmark.json` were deleted in commit `6a5f1d1`, leaving `notebooks/06_data_profiling.ipynb` referencing a missing file.
- **Duplicate/diverging verification logic** across `services/research.py` and `services/verify.py`.
- **Frontend gaps:** Exposes only 4 basic endpoints in a light-theme single view; omits `/documents`, `/profile`, `/sentiment`, `/ner`, semantic search toggle, charts, and navigation.

---

## 2. Repository Inventory

### 2.1 Directory & File Summary

| Path | Role | Status |
|---|---|---|
| `VeriMind — SMIT FYP Project Proposal.pdf` | 3-page SMIT FYP proposal defining scope & stack | Present (read in full) |
| `backend/app/main.py` | FastAPI app (72 lines, 10 endpoints) | Prototype, in-memory state |
| `backend/app/services/process.py` | Text extraction (PDF, TXT, CSV, XLSX, image delegation) | Basic, no chunking/DOCX/XLS/tables |
| `backend/app/services/research.py` | `clean_text`, `chunk_text`, `bow_vector`, `cosine`, `retrieve`, `verify_claim`, `profile_frame` | Prototype; `chunk_text` unused |
| `backend/app/services/verify.py` | Alternate lexical `verify()` function | Duplicate, unused by API |
| `backend/app/services/models.py` | Lazy adapters: `semantic_retrieve`, `sentiment`, `entities` | Uncached per-query embeddings |
| `backend/app/services/vision.py` | Optional `pytesseract` OCR adapter | Blocked (package + binary missing) |
| `backend/requirements.txt` | 16 core Python dependencies | Present |
| `backend/requirements-optional-models.txt` | 4 optional ML/OCR dependencies | Present |
| `backend/tests/` | `conftest.py`, `test_api.py` (3 tests), `test_verify.py` (2 tests) | 5/5 passing (48 deprecation warnings) |
| `frontend/src/main.tsx` | Single-component React UI (341 lines) | Partial API coverage, light theme |
| `frontend/src/style.css` | Custom CSS (559 lines), light teal/cream theme | Does not match requested dark UI |
| `frontend/package.json` | React, Vite, TS, `recharts`, `axios` | `recharts` & `axios` unused |
| `notebooks/01`–`12_*.ipynb` | 12 research baseline notebooks with executed outputs | Synthetic baselines only |
| `scripts/download_imdb.py` | Optional Hugging Face IMDb sample downloader | Unused; `datasets/external/` missing |
| `scripts/execute_notebooks.py` | Batch IPython notebook runner (`nbclient`) | Present |
| `data/uploads/` | 2 orphaned UUID-named CSV files (`month,revenue\nJan,120\nFeb,140`) | Orphaned after API restart |
| `datasets/` | Empty directory | Missing `samples/demo.csv` & `verification_benchmark.json` |
| `docs/` | Empty directory | No docs stored inside |
| `Datasetnames.txt` | Reference list of 8 target benchmarks (gitignored) | List only, none downloaded |
| Root `*.md` (12 files) | `README.md`, `EVALUATION_REPORT.md`, + 10 tiny 2-line stubs | Heavily under-documented |

### 2.2 Existing API Endpoints (`backend/app/main.py`)

| Method | Path | Function | Notes |
|---|---|---|---|
| `GET` | `/health` | Health check | Returns hardcoded `mode: 'local'` and in-memory `workspace_count` |
| `POST` | `/api/workspaces` | Create workspace | Stores in `WORKSPACES` dict |
| `GET` | `/api/workspaces` | List workspaces | Returns full workspace objects including raw `text` & `path`! |
| `POST` | `/api/workspaces/{workspace_id}/documents` | Upload & extract | Sync extraction in async handler; 20 MB cap; extensions only |
| `GET` | `/api/workspaces/{workspace_id}/documents` | List documents | Strips `path` and `text`, returns `evidence` |
| `POST` | `/api/workspaces/{workspace_id}/ask` | Retrieve passages | Supports `semantic: bool`; no LLM synthesis, no hybrid search |
| `POST` | `/api/workspaces/{workspace_id}/verify` | Verify claim | Uses `research.verify_claim()`; no NLI or cross-doc pairing |
| `GET` | `/api/workspaces/{workspace_id}/profile/{document_id}` | Basic CSV/XLSX profile | Rows, cols, missing, duplicates, `describe()` |
| `POST` | `/api/sentiment` | DistilBERT sentiment | Lazy HF pipeline; returns 503 if unavailable |
| `POST` | `/api/ner` | spaCy NER | Returns 503 (`spacy` not installed) |

### 2.3 Notebook Audit (`notebooks/`)

All 12 notebooks currently contain saved outputs from synthetic/rule-based demonstrations (executed in commit `6a5f1d1`):

| # | Notebook | Outputs | Current Implementation | Limitation |
|---|---|---|---|---|
| 01 | `01_document_processing.ipynb` | 7 | Synthetic 2-page text cleaning & fixed word chunking (`CHUNK_SIZE=6`) | No real PDF/table/DOCX extraction |
| 02 | `02_embeddings_vector_search.ipynb` | 1 | BoW cosine toy retrieval (`MRR=1.000`) | No dense embeddings or vector DB |
| 03 | `03_multi_document_rag.ipynb` | 1 | Lexical citation retrieval over 2-item toy corpus | No LLM grounding, reranking, or synthesis |
| 04 | `04_ocr_image_intelligence.ipynb` | 1 | Synthetic PIL image check (`OCR provider installed: False`) | No OCR engine / CER / WER |
| 05 | `05_chart_document_analysis.ipynb` | 2 | Matplotlib bar chart from 3-row table | No VLM/chart extraction |
| 06 | `06_data_profiling.ipynb` | 3 | Reads `datasets/samples/demo.csv` (3 rows) | **File deleted in `6a5f1d1` — will fail on rerun** |
| 07 | `07_missing_value_imputation.ipynb` | 2 | 5-row synthetic mask test (mean/median/KNN) | Tiny sample, no IterativeImputer |
| 08 | `08_sentiment_analysis.ipynb` | 2 | 24-row repeated synthetic TF-IDF + LogReg (`acc=1.0`) | Not evaluated on IMDb / real text |
| 09 | `09_named_entity_recognition.ipynb` | 1 | Regex NER demo | No spaCy/Transformer NER or CoNLL-2003 eval |
| 10 | `10_cross_source_verification.ipynb` | 1 | BoW + numeric check on toy claim | Flags missing tokens as conflict |
| 11 | `11_confidence_scoring.ipynb` | 1 | Raw diagnostic dict (top relevance, source count) | No calibration set / ECE / Brier |
| 12 | `12_model_evaluation.ipynb` | 1 | Toy Recall@K and MRR (`1.0` for K=1..3) | No BEIR/SciFact/FEVER benchmark |

### 2.4 Environment, Runtime & Dependency Audit

- **OS:** Windows (PowerShell 5.1)
- **Python:** `3.14.8` (no `backend\.venv` exists; global/user site-packages used). *Note: `README.md` recommends Python 3.11/3.12 for maximum ML package compatibility.*
- **Node.js / npm:** `v24.21.0` / `11.19.0` (`frontend/node_modules` installed)
- **CLI Tools:** `git` present; `tesseract` and `pdftoppm` **not found** on PATH.
- **`.env` Variable Check (values NOT displayed):**
  - `DATABASE_URL` — set (len 23) — *unused by backend*
  - `SECRET_KEY` — **placeholder**
  - `UPLOAD_DIR` — set (len 12) — *unused unless loaded into shell*
  - `GROQ_API_KEY` — set (len 56) — *unused by backend*
  - `GROQ_MODEL` — set (len 19) — *note: `.env.example` lists `openai/gpt-4o-mini`, which is not a standard Groq model ID*
  - `GEMINI_API_KEY` — set (len 53) — *unused by backend*
  - `OPENAI_API_KEY` — set (len 164) — *unused by backend*
  - `PINECONE_API_KEY` — **not present**
  - `.env` is correctly listed in `.gitignore` and confirmed **untracked** by `git ls-files .env`.

**Key Python Packages — Installed vs Missing:**

| Category | Already Installed (Python 3.14) | Missing |
|---|---|---|
| Backend / DB | `fastapi`, `uvicorn`, `pydantic-settings`, `python-dotenv`, `SQLAlchemy`, `python-multipart` | `psycopg2`, `pymongo` |
| Vector / RAG | `chromadb`, `langchain`, `langchain_core` | `pinecone`, `faiss`, `qdrant_client`, `rank_bm25`, `llama_index` |
| ML / DL / NLP | `sentence-transformers`, `transformers`, `torch`, `torchvision`, `tensorflow`, `scikit-learn`, `scipy` | `spacy` (+ `en_core_web_sm`), `nltk`, `shap`, `lime` |
| Document / OCR | `pymupdf` (`fitz`), `pymupdf_layout`, `pymupdf4llm`, `pypdf`, `openpyxl`, `reportlab`, `PIL` | `pytesseract`, `easyocr`, `paddleocr`, `pdfplumber`, `python-docx`, `xlrd` |
| Data / Viz | `pandas`, `numpy`, `plotly`, `matplotlib`, `seaborn`, `altair` | `duckdb` |
| LLM SDKs | `groq`, `google-genai` | `openai` |
| Testing / Dev | `pytest`, `httpx`, `nbformat`, `nbclient`, `ipykernel` | — |

---

## 3. Categorized Audit Findings

### 3.1 Completed Functionality
- Basic FastAPI scaffold with CORS middleware and OpenAPI `/docs`.
- Workspace creation/listing (in-memory only).
- File upload with 20 MB cap and extension allowlist (`.pdf`, `.txt`, `.csv`, `.xlsx`, `.png`, `.jpg`, `.jpeg`).
- Basic text extraction for PDF (PyMuPDF page-by-page), TXT (line-by-line), CSV/XLSX (row-by-row with sheet/row metadata).
- Deterministic lexical BoW cosine retrieval (`research.retrieve`).
- Basic CSV/XLSX profiling (`rows`, `columns`, `missing`, `duplicates`, `describe`).
- Lazy-loaded adapter stubs for `sentence-transformers`, Hugging Face `transformers` sentiment pipeline, and `spaCy` NER.
- 5 passing unit/API tests (`backend/tests/`).
- 12 executed baseline research notebooks with saved outputs.
- Working Vite + TypeScript + React build pipeline.

### 3.2 Partially Implemented Functionality
- **OCR (`services/vision.py`):** Code exists for `pytesseract` bounding-box extraction, but neither `pytesseract` nor Tesseract binary is installed.
- **Semantic Retrieval (`services/models.py`):** Works if `sentence-transformers` model can download, but has no persistence, no caching, and no vector store; frontend hardcodes `semantic: false`.
- **Verification (`services/research.py`):** Returns candidate evidence and checks exact numeric tokens, but has no negation handling, no entity/metric alignment, no NLI contradiction model, and no calibrated confidence.
- **Frontend UI (`frontend/src/main.tsx`):** Clean visual craft, drag-and-drop upload, error toasts, and loading states—but only connects to 4 of 10 endpoints and lacks dark theme, dashboard, navigation, charts, and multi-module workflows.
- **Configuration (`.env.example` / `.env`):** Variables defined for SQLite, Groq, Gemini, OpenAI, and secret key, but none are read by the backend.
- **Documentation:** `README.md` and `EVALUATION_REPORT.md` are honest and clear; the other 10 root `.md` files are 2-line placeholders.

### 3.3 Broken Functionality
1. **Deleted sample datasets break Notebook 06:** `datasets/samples/demo.csv` and `datasets/samples/verification_benchmark.json` were deleted in commit `6a5f1d1`. Running `scripts/execute_notebooks.py` will fail on `06_data_profiling.ipynb`. (`README.md`, `EVALUATION_REPORT.md`, and `DATASET_DOCUMENTATION.md` still claim they exist.)
2. **Dead branch in `research.verify_claim()` (lines 38–39):** `elif len(hits) > 1: status = "PARTIALLY VERIFIED"` and `else: status = "PARTIALLY VERIFIED"` return the exact same value.
3. **False conflict detection in `verify_claim()`:** If a claim contains two numbers (e.g., `"120 and 140"`) and a single supporting sentence contains only `"120"`, `not nums.issubset(...)` triggers `CONFLICT DETECTED` instead of `PARTIALLY VERIFIED` / `INSUFFICIENT EVIDENCE`.
4. **State loss on restart & orphaned uploads:** `WORKSPACES = {}` resets every restart while uploaded files stay on disk (2 orphaned CSVs already sit in `data/uploads/`).
5. **`.env` mismatch:** `GROQ_MODEL=openai/gpt-4o-mini` in `.env.example` is not a standard Groq model ID (needs explicit provider-aware model mapping/validation).
6. **Stale `.pytest_cache` permission warning:** Running pytest emits `PytestCacheWarning` (`WinError 183`) and 47 FastAPI/Starlette/LangSmith Python 3.14 deprecation warnings.
7. **Vite config warning:** `vite.config.ts` uses ESM syntax without `"type": "module"` in `frontend/package.json`.

### 3.4 Missing Functionality (vs. Target Platform)
- **Persistence & Database:** SQLAlchemy models for workspaces, documents, chunks, queries, cleaning jobs, transformation history, ML runs, research papers, activity logs.
- **Vector Database Abstraction:** Persistent ChromaDB local store + optional Pinecone adapter when `PINECONE_API_KEY` is configured.
- **Document Processing:** `.docx` and `.xls` support, scanned-PDF OCR fallback, table extraction (`pymupdf` / `pymupdf4llm`), metadata extraction, semantic/overlap chunking wired into ingestion, document classification, background processing.
- **Hybrid RAG Engine:** BM25 sparse retrieval + dense embeddings + Reciprocal Rank Fusion (RRF) + reranking + metadata filtering + query rewriting + multi-document retrieval + grounded LLM synthesis with strict `"Not Found in Uploaded Sources."` guardrail and separate Facts / Interpretations / Conflicts / Uncertainty blocks.
- **Evidence Verification:** Cross-document comparison, contradiction detection (numeric-metric alignment + optional NLI), claim-level citation tracing, diagnostic confidence breakdown (never arbitrary similarity disguised as probability).
- **Data Science & Cleaning Studio:** Full column stats, memory usage, data quality score, preview-before-apply cleaning pipeline (mean/median/mode/KNN/iterative imputation, dedup, dtype conversion, rename, string normalization, date parsing, IQR/z-score/IsolationForest/LOF outliers, encoding, scaling), cleaning history + undo, CSV/XLSX/report export.
- **EDA & Interactive Visualization:** Correlation matrix, distributions, group-by/aggregation, trends, Plotly interactive charts (frontend + backend specs).
- **Machine Learning Lab:** Supervised regression (Linear, RF, DT) & classification (LogReg, RF, DT, KNN, NB, SVM), unsupervised (K-Means, DBSCAN, PCA), leak-free `sklearn.pipeline.Pipeline`, proper metrics (MAE/MSE/RMSE/R²; Accuracy/Precision/Recall/F1/Confusion Matrix/ROC-AUC), model comparison & export.
- **NLP Lab:** Unified workspace for Sentiment, NER (with transformer/spaCy/rule fallback clearly labeled), classification, keyword extraction, summarization, semantic similarity, text comparison, topic modeling.
- **Unified AI Assistant:** Context-aware assistant routing numerical queries to real Pandas computations and factual queries to RAG citations.
- **Research Center:** `research_papers/`, `research_metadata/papers.json`, `research_notes/literature_review.md`, `research_notes/research_to_implementation.md`, paper search/filter/comparison UI.
- **Professional Dark-Theme UI/UX:** Collapsible sidebar, top bar, dashboard with real metrics/charts, contextual panel, mobile responsiveness, full backend integration.
- **System Health & Activity Logs:** Real health checks for Backend, DB, Vector DB, Embedding Model, LLM Providers, OCR/Extraction pipeline.
- **Authentication / Authorization & Security hardening:** Optional workspace scoping/auth, magic-byte validation, safe export sanitization, audit logging.
- **Comprehensive Testing & Real Evaluation:** End-to-end tests + RAG eval harness (Recall@K, MRR, Hit Rate, Context Precision/Recall, Faithfulness, Answer Relevance).

### 3.5 Duplicate Code & Unused Imports/Packages
- **Duplicate verification logic:** `backend/app/services/research.py::verify_claim()` vs `backend/app/services/verify.py::verify()`. API uses `research.py`; `test_verify.py` tests `verify.py`.
- **Unused code:**
  - `backend/app/main.py`: `import shutil` (unused).
  - `backend/app/services/verify.py`: `from difflib import SequenceMatcher` (unused).
  - `backend/app/services/research.py`: `chunk_text()` (defined, never invoked in API/process pipeline).
- **Unused frontend dependencies:** `recharts` and `axios` in `frontend/package.json` are never imported.
- **Unused backend dependencies:** `SQLAlchemy` and `pydantic-settings` in `backend/requirements.txt` are never imported.

### 3.6 Potential Performance Issues
1. **Per-query full re-embedding on CPU:** `models.semantic_retrieve()` calls `SentenceTransformer.encode([query] + all_records)` on every request with zero caching or vector storage.
2. **`O(N × V)` BoW vector construction per query:** `research.retrieve()` rebuilds full vocabulary and dense Python float lists on every call.
3. **Unbounded RAM storage:** Full document text + evidence lists sit in `WORKSPACES` dict.
4. **Event loop blocking:** `async def upload()` executes synchronous file parsing (`fitz`, `pd.read_excel`, OCR) directly on the FastAPI event loop thread.
5. **Unchunked PDF pages:** Entire pages stored as single evidence blocks degrade retrieval precision and inflate token usage.
6. **Large spreadsheet row iteration:** `df.iterrows()` in `process.py` is slow on large CSV/XLSX files (should vectorize or cap indexed rows while storing full file for analytics).

### 3.7 Security Issues
1. **Data leak in `GET /api/workspaces`:** Returns the full `WORKSPACES` dict values including server-side filesystem `path` and full extracted `text` for every uploaded document!
2. **No authentication / authorization:** Any client can list/read/upload across all workspaces.
3. **Missing file content validation:** Upload checks only filename extension—not magic bytes/MIME header or XLSX zip-bomb limits.
4. **Hardcoded CORS origin:** `allow_origins=['http://localhost:5173']` with `allow_methods=['*']`, `allow_headers=['*']`.
5. **Placeholder `SECRET_KEY` in `.env`:** Must be replaced with a cryptographically random key before adding JWT/session signing.
6. **CSV/Excel export formula injection risk:** Future exports must neutralize cells starting with `=`, `+`, `-`, `@`.
7. **Error leakage:** `HTTPException(422, str(exc))` and `503` return raw exception strings directly to clients.
8. **Upload directory hygiene:** `main.py` defaults `UPLOAD_DIR` to `data/uploads`, while `README.md` mentions `backend/data/uploads` (depends on CWD when launching `uvicorn`).

### 3.8 Integration Opportunities (Existing Assets Ready to Reuse)
- **Local Vector DB:** `chromadb 1.5.9` is already installed — immediate persistent vector store with zero paid API dependency.
- **High-quality PDF + Layout Parsing:** `pymupdf 2.3`, `pymupdf_layout 2.3`, and `pymupdf4llm 2.3` are already installed — can extract Markdown, page structure, and tables without extra installs!
- **Embeddings & Transformers:** `sentence-transformers 5.7.0`, `transformers 5.26.0`, `torch 2.14.1` are already installed.
- **LLM Clients:** `groq 1.7.0` and `google-genai 1.75.0` are already installed, and `.env` already has `GROQ_API_KEY`, `GEMINI_API_KEY`, and `OPENAI_API_KEY` configured (can support OpenAI via `httpx` REST client if `openai` SDK is not installed).
- **Analytics & Viz:** `pandas`, `numpy`, `scipy`, `scikit-learn 1.9.1`, `plotly`, `reportlab` are already installed.
- **Existing Frontend Scaffold:** Vite + TypeScript + React 18/19 is already installed and builds cleanly in ~1s; we just add `plotly.js-dist-min` (or reuse `recharts` + add `plotly.js` + `lucide-react`) and restructure into a dark-theme multi-view app.
- **Existing Notebooks:** All 12 notebooks stay preserved untouched; core deterministic helpers from `research.py` remain compatible so notebooks keep working cleanly.
