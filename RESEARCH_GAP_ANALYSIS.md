# VeriMind — Research Gap Analysis

**Date:** 2026-12-29  
**Purpose:** Compare VeriMind's current implementation and 12 baseline notebooks against the 6 core academic research domains required for a credible, research-backed FYP platform.

> **Verification Notice:** No citations, DOIs, authors, or findings are fabricated here. Phase 2 will search legitimate scholarly sources (arXiv, ACL Anthology, Semantic Scholar, IEEE/ACM, Papers with Code), verify metadata/DOIs, download legally accessible PDFs into `research_papers/`, and populate `research_metadata/papers.json`, `research_notes/literature_review.md`, and `research_notes/research_to_implementation.md`.

---

## 1. Gap Summary Matrix

| Domain | Existing VeriMind Asset | Current Maturity | Key Research / Engineering Gaps | Target Priority |
|---|---|---|---|---|
| **A. Retrieval-Augmented Generation (RAG)** | `services/research.py`, `services/models.py`, Notebooks 02, 03, 12 | **Baseline (Lexical BoW)** | No dense vector DB, no BM25 + dense hybrid (RRF), no reranking, no semantic chunking, no query rewriting, no LLM grounding, no hallucination guardrails, no real benchmark (SciFact/BEIR) | **Critical (P0)** |
| **B. Document AI & OCR** | `services/process.py`, `services/vision.py`, Notebooks 01, 04 | **Minimal (Text PDFs)** | No table extraction, no layout-aware chunking, no `.docx`/`.xls`, no working OCR (Tesseract/EasyOCR/PaddleOCR missing), no scanned-PDF auto-detection, no OCR confidence surfacing | **High (P1)** |
| **C. Fact Verification & Evidence Retrieval** | `services/research.py::verify_claim`, `services/verify.py`, Notebooks 10, 11 | **Heuristic (Numeric Token Check)** | Duplicate logic, false conflict bug, no NLI/contradiction model, no entity/metric/temporal alignment, no cross-document conflict matrix, no calibrated uncertainty (ECE/Brier) | **Critical (P0)** |
| **D. Chart & Table Understanding** | Notebook 05 (matplotlib bar chart from table) | **Conceptual Demo** | No table extraction in ingestion, no structured spreadsheet querying, no chart-to-table / visual QA pipeline, no FinQA/TAT-QA/ChartQA grounding | **Medium (P2)** |
| **E. Data Science & Machine Learning** | `research.py::profile_frame`, Notebooks 06, 07 | **Basic Profiling Only** | No data quality score, no cleaning studio / undo / transformation log, no IterativeImputer, no outlier detection (IsolationForest/LOF), no EDA/Plotly, no ML Lab (supervised/unsupervised), no SHAP/LIME explainability | **High (P1)** |
| **F. NLP & Text Intelligence** | `services/models.py`, Notebooks 08, 09 | **Lazy Stubs / Synthetic** | `spacy` not installed, sentiment not benchmarked on IMDb, no keyword extraction, no summarization, no topic modeling, no semantic similarity / text comparison workspace | **Medium (P2)** |

---

## 2. Domain-by-Domain Analysis

### A. Retrieval-Augmented Generation (RAG)
- **What exists:**
  - `research.py::retrieve()` computes bag-of-words cosine similarity with a hardcoded `>= 0.45` threshold.
  - `models.py::semantic_retrieve()` wraps `sentence-transformers/all-MiniLM-L6-v2` on CPU with no caching.
  - `Notebook 02` & `12` report MRR/Recall@K = `1.0` on a tiny synthetic fixture.
- **Target foundational literature to verify in Phase 2:**
  - *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks* (Lewis et al.)
  - *REALM: Retrieval-Augmented Language Model Pre-Training* (Guu et al.)
  - *Dense Passage Retrieval for Open-Domain Question Answering* (Karpukhin et al.)
  - *ColBERT: Efficient and Effective Passage Search* (Khattab & Zaharia)
  - *Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection* (Asai et al.)
  - *Corrective Retrieval Augmented Generation (CRAG)* (Yan et al.)
  - *Lost in the Middle: How Language Models Use Long Contexts* (Liu et al.)
- **Gaps to close in VeriMind:**
  1. Persist embeddings in ChromaDB (local default) behind a vector-store abstraction supporting optional Pinecone.
  2. Replace unchunked page storage with sentence/section-aware chunking keeping page/sheet/row provenance.
  3. Combine sparse BM25 + dense cosine via Reciprocal Rank Fusion (RRF), plus optional cross-encoder reranking.
  4. Apply context ordering / compression inspired by *Lost in the Middle* and retrieval-quality gating inspired by *CRAG* / *Self-RAG* (explicitly abstain with `"Not Found in Uploaded Sources."`).
  5. Evaluate using genuine retrieval metrics: Recall@K, MRR, Hit Rate, Context Precision, Context Recall, Faithfulness, Answer Relevance.

### B. Document AI and OCR
- **What exists:**
  - `fitz` page-level text extraction for native PDFs; line-by-line TXT; row-by-row CSV/XLSX.
  - `pytesseract` adapter written in `vision.py`, non-functional because neither `pytesseract` nor Tesseract executable is installed.
- **Target foundational literature to verify in Phase 2:**
  - *LayoutLM*, *LayoutLMv2*, *LayoutLMv3*
  - *Donut: OCR-Free Document Understanding Transformer*
  - *DocFormer*
  - *TrOCR*
- **Gaps to close in VeriMind:**
  1. Leverage already-installed `pymupdf` + `pymupdf4llm` for layout-aware Markdown and table extraction.
  2. Add `.docx` (`python-docx`) and `.xls` (`xlrd`) readers plus file magic-byte validation.
  3. Implement OCR fallback for scanned PDFs/images with clear provider status (`pytesseract` / `easyocr` / optional VLM via Gemini vision when API key is configured, returning explicit unavailability if no OCR engine is present).
  4. Track per-page/region extraction confidence so low-confidence OCR is visibly flagged in answers.

### C. Fact Verification and Evidence Retrieval
- **What exists:**
  - Two divergent lexical/numeric checks (`research.py::verify_claim` and `verify.py::verify`).
  - `Notebook 11` prints raw diagnostic components (`top_relevance`, `supporting_sources`, `retrieved_count`).
- **Target foundational literature & benchmarks to verify in Phase 2:**
  - *FEVER: a Large-scale Dataset for Fact Extraction and VERification*
  - *SciFact: A Dataset for Scientific Claim Verification*
  - *HotpotQA* (multi-hop QA & supporting facts)
  - *MultiFC*
  - *AVeriTeC*
- **Gaps to close in VeriMind:**
  1. Unify `verify_claim()` and `verify()` into one transparent, tested verification engine.
  2. Fix the false-conflict bug when claims carry multiple numbers across partial passages.
  3. Group retrieved evidence by source document and detect real numeric/directional disagreements (e.g., same metric/entity across two sources with differing numbers).
  4. Add multi-document comparison & contradiction display (always show **both** conflicting passages).
  5. Add optional NLI cross-encoder verification (when weights are available) while clearly distinguishing heuristic vs NLI vs LLM-assisted verdicts.
  6. Separate **evidence strength diagnostics** from factual probability; never label cosine similarity as "95% true".

### D. Chart and Table Understanding
- **What exists:**
  - `Notebook 05` plots a synthetic 3-row bar chart and notes `"uncertainty": "chart vision model not configured"`.
- **Target foundational literature & benchmarks to verify in Phase 2:**
  - *ChartQA*, *PlotQA*, *FinQA*, *TAT-QA*, *TaPas*, *Table Transformer*
- **Gaps to close in VeriMind:**
  1. Extract structured tables from PDFs and serialize table rows cleanly with headers and table index metadata.
  2. For uploaded CSV/XLSX, route numerical/aggregation questions to deterministic Pandas computation rather than approximate LLM reading.
  3. For chart images (PNG/JPG), provide metadata/OCR inspection plus optional vision-language extraction (clearly labeled as VLM-interpreted and requiring verification) when `GEMINI_API_KEY` or `OPENAI_API_KEY` is configured.

### E. Data Science and Machine Learning
- **What exists:**
  - `profile_frame()` returns basic shape, missing counts, duplicates, and `describe()`.
  - `Notebook 07` runs mean/median/KNN imputation on 5 synthetic rows.
- **Target foundational methods/literature to verify in Phase 2:**
  - KNN Imputation, Iterative Imputation (MICE), Isolation Forest, Local Outlier Factor (LOF), SHAP, LIME.
- **Gaps to close in VeriMind:**
  1. Build non-destructive Data Cleaning Studio with preview/approve/reject, transformation history, undo, and CSV/XLSX/report export.
  2. Implement Iterative Imputation (`sklearn.impute.IterativeImputer`), Isolation Forest, LOF, IQR/z-score outlier detection, encoding, scaling, and date parsing.
  3. Build EDA engine (correlations, distributions, group-by, trends, data quality score) paired with interactive Plotly charts.
  4. Build leak-free Machine Learning Lab (Regression, Classification, Clustering, PCA) with cross-validation/split diagnostics and model comparison.
  5. Add feature importance / permutation importance immediately (and SHAP/LIME if installed).

### F. NLP and Text Intelligence
- **What exists:**
  - Lazy `transformers` sentiment adapter (untested against real model download in offline audit) and `spaCy` NER adapter (blocked because `spacy` is not installed).
  - `Notebook 08` (24-row repeated synthetic TF-IDF/LogReg) and `Notebook 09` (regex NER).
- **Target foundational literature to verify in Phase 2:**
  - *BERT*, *Sentence-BERT*, *RoBERTa*, *DistilBERT*, spaCy NER pipeline architecture.
- **Gaps to close in VeriMind:**
  1. Provide graceful, honestly labeled fallback engines (e.g., rule/TF-IDF baseline labeled as such when transformer/spaCy weights aren't loaded) alongside real pretrained Hugging Face / Sentence-BERT models.
  2. Add keyword extraction, extractive/LLM summarization, semantic similarity, text comparison, and topic analysis (LDA/TF-IDF clustering).
  3. Enable analyzing both pasted text and uploaded workspace documents.

---

## 3. Existing Asset Alignment with `Datasetnames.txt`

The workspace file `Datasetnames.txt` lists 8 intended external benchmarks:
1. SciFact, BEIR → Addresses Gaps A & C
2. FEVER → Addresses Gap C
3. FUNSD → Addresses Gap B (form understanding / OCR)
4. DocVQA → Addresses Gap B (document QA)
5. ChartQA → Addresses Gap D (chart QA)
6. IMDb → Addresses Gap F (sentiment; `scripts/download_imdb.py` exists)
7. CoNLL-2003 → Addresses Gap F (NER)
8. UCI datasets → Addresses Gap E (tabular ML/EDA/imputation)

None of these datasets are currently downloaded locally (`datasets/` is empty). Phase 2 & Phase 15 should decide which lightweight subsets are practical for local benchmarking on available hardware.
