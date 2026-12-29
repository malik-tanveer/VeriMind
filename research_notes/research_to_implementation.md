# VeriMind — Research-to-Implementation Mapping

**Last Updated:** 2026-12-29  
**Purpose:** Directly trace every verified research paper in [`research_metadata/papers.json`](../research_metadata/papers.json) to concrete VeriMind backend modules, notebooks, API endpoints, and implementation stages.

---

## Mapping Matrix

| Paper (ID) | Category | VeriMind Module(s) | Concrete Design Principle Adopted | Status |
|---|---|---|---|---|
| **RAG** (`arxiv-2005.11401`) | RAG | `services/vector_store.py`, `services/llm_provider.py`, `main.py` (`/ask`) | Separate non-parametric vector index from LLM generator; update knowledge by indexing docs | **Foundation Ready** (Stage 3; hybrid Stage 5) |
| **REALM** (`arxiv-2002.08909`) | RAG | `services/vector_store.py`, `main.py` (delete/upload) | Dynamic workspace-scoped index refresh on document add/remove | **Foundation Ready** (Stage 3) |
| **DPR** (`arxiv-2004.04906`) | RAG | `services/embeddings.py`, `services/vector_store.py` | Bi-encoder dense vector retrieval using Sentence-Transformers + ChromaDB | **Planned** (Stage 5) |
| **ColBERT** (`arxiv-2004.12832`) | RAG | `services/retrieval.py` | Two-stage retrieve-then-rerank pattern (future late-interaction upgrade) | **Planned** (Stage 5) |
| **Self-RAG** (`arxiv-2310.11511`) | RAG | `services/verify.py`, `services/retrieval.py` | Post-retrieval relevance gating & support checking before answering | **Partially Implemented** (Stage 3/6) |
| **CRAG** (`arxiv-2401.15884`) | RAG | `services/retrieval.py`, `main.py` (`/ask`) | Closed-corpus abstention (`"Not Found in Uploaded Sources."`) on low evidence quality | **Implemented** (abstention baseline; evaluator Stage 5) |
| **Lost in the Middle** (`arxiv-2307.03172`) | RAG | `services/retrieval.py`, `main.py` (`_format_context_for_llm`) | Place highest-ranked evidence at prompt edges; limit context bloat | **Planned** (Stage 5) |
| **Ragas** (`arxiv-2309.15217`) | RAG | `evaluation`, Stage 12 eval harness | Separate retrieval metrics (precision/recall) from generation faithfulness | **Planned** (Stage 12) |
| **LayoutLM** (`arxiv-1912.13318`) | Doc AI / OCR | `services/process.py`, `services/vision.py` | Preserve page/region/bounding-box provenance during extraction | **Partially Implemented** (Stage 3) |
| **LayoutLMv2** (`arxiv-2012.14740`) | Doc AI / OCR | `services/process.py`, `services/vision.py` | Layout + text fusion concept for scanned PDFs | **Planned** (Stage 4 upgrade) |
| **LayoutLMv3** (`arxiv-2204.08387`) | Doc AI / OCR | `services/process.py`, `build_chunks_from_refs` | Structure-aware chunking preserving section/table boundaries | **Partially Implemented** (Stage 3) |
| **Donut** (`arxiv-2111.15664`) | Doc AI / OCR | `services/vision.py` | Optional OCR-free VLM fallback when local OCR binaries are missing | **Planned** (Stage 4) |
| **DocFormer** (`arxiv-2106.11539`) | Doc AI / OCR | `services/process.py` | Spatial/metadata preservation across multi-column & form docs | **Planned** (Future) |
| **TrOCR** (`arxiv-2109.10282`) | Doc AI / OCR | `services/vision.py` | Optional transformer OCR line reader upgrade beyond Tesseract | **Planned** (Future optional) |
| **FEVER** (`arxiv-1803.05355`) | Fact Verification | `services/verify.py` | Retrieve → select rationale → 3-way label paradigm | **Implemented** (heuristic baseline, Stage 3) |
| **SciFact** (`arxiv-2004.14974`) | Fact Verification | `services/verify.py`, Stage 12 eval | Sentence-level rationale extraction & domain claim verification | **Planned** (Stage 6 & 12) |
| **HotpotQA** (`arxiv-1809.09600`) | Fact Verification | `services/retrieval.py`, `services/verify.py` | Cross-document multi-hop evidence aggregation | **Planned** (Stage 6) |
| **MultiFC** (`arxiv-1909.03242`) | Fact Verification | `services/verify.py` | Source metadata attribution & transparent domain caveats | **Implemented** (Stage 3) |
| **AVeriTeC** (`arxiv-2305.13117`) | Fact Verification | `services/verify.py` | Explicit `CONFLICT DETECTED` state surfacing **both** sides | **Implemented** (Stage 3) |
| **ChartQA** (`arxiv-2203.10244`) | Chart & Table | `services/vision.py`, `notebooks/05_chart_document_analysis.ipynb` | Separate table extraction from uncertain visual chart parsing | **Baseline in NB05** (Stage 4/7) |
| **PlotQA** (`arxiv-1909.00997`) | Chart & Table | `services/vision.py` | Explicit uncertainty flag when no chart vision model is configured | **Baseline in NB05** |
| **FinQA** (`arxiv-2109.00122`) | Chart & Table | `services/data_engine.py`, `services/assistant_service.py` | Route numerical questions to deterministic Pandas computations | **Planned** (Stage 7 & 9) |
| **TAT-QA** (`arxiv-2105.07624`) | Chart & Table | `services/process.py`, `services/data_engine.py` | Index PDF tables alongside prose with `content_type="table"` | **Implemented** (PyMuPDF `find_tables()`, Stage 3) |
| **TaPas** (`arxiv-2004.02349`) | Chart & Table | `services/data_engine.py` | Structured aggregation over table columns/cells without arbitrary SQL | **Planned** (Stage 7) |
| **PubTables-1M** (`arxiv-2110.00061`) | Chart & Table | `services/process.py` | Canonical table row/header extraction from unstructured PDFs | **Partially Implemented** (Stage 3) |
| **Isolation Forest** (`liu-2008-iforest`) | Data Science / ML | `services/data_engine.py` | Unsupervised linear-time outlier detection in Cleaning Studio | **Planned** (Stage 7) |
| **LOF** (`breunig-2000-lof`) | Data Science / ML | `services/data_engine.py` | Density-based local outlier detection alongside Isolation Forest | **Planned** (Stage 7) |
| **MICE** (`vanbuuren-2011-mice`) | Data Science / ML | `services/data_engine.py`, `notebooks/07_missing_value_imputation.ipynb` | Multivariate `IterativeImputer` with audit trail & undo | **Planned** (Stage 7) |
| **SHAP** (`arxiv-1705.07874`) | Data Science / ML | `services/ml_engine.py` | Feature attribution & model interpretability (permutation/tree + optional SHAP) | **Planned** (Stage 8) |
| **LIME** (`arxiv-1602.04938`) | Data Science / ML | `services/ml_engine.py` | Local prediction explanation design reference for ML Lab | **Planned** (Stage 8) |
| **BERT** (`arxiv-1810.04805`) | NLP | `services/nlp_engine.py` | Bidirectional contextual representations backbone | **Reference** (Stage 9) |
| **Sentence-BERT** (`arxiv-1908.10084`) | NLP | `services/models.py`, `services/embeddings.py`, `services/nlp_engine.py` | Fast cosine semantic similarity & dense chunk embeddings | **Implemented** (`models.py`; cached Stage 5) |
| **RoBERTa** (`arxiv-1907.11692`) | NLP | `services/verify.py`, `services/nlp_engine.py` | Future NLI contradiction/entailment & classification backbone | **Planned** (Future optional) |
| **DistilBERT** (`arxiv-1910.01108`) | NLP | `services/models.py`, `services/nlp_engine.py` | Lightweight CPU-friendly sentiment analysis pipeline | **Implemented** (lazy HF adapter) |

---

## Summary by Current Status
- **Implemented / Foundation Ready in Stage 3:** Workspace-scoped persistence, non-parametric index separation (`ChromaVectorStore` + `PineconeVectorStore` adapter), CRAG closed-corpus abstention, PyMuPDF PDF table extraction (`content_type="table"`), unified FEVER/AVeriTeC-inspired conflict verifier, `llm_provider.py` (`Groq -> Gemini -> OpenAI -> Extractive`), and Sentence-BERT / DistilBERT adapters.
- **Next Up (Stages 4–6):** Scanned PDF/OCR fallback, cached Sentence-BERT embedding indexing, BM25 + dense hybrid retrieval with RRF & Lost-in-the-Middle context ordering, and cross-document comparison.
