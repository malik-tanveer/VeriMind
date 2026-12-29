# VeriMind — Literature Review

**Last Updated:** 2026-12-29  
**Metadata Catalog:** [`research_metadata/papers.json`](../research_metadata/papers.json)  
**Downloaded PDFs:** `research_papers/<category>/` (open-access arXiv PDFs only; publisher-gated/external classics are tracked with verified DOIs and URLs).

> **Integrity Note:** Every paper included here is grounded in verified arXiv API / DOI metadata. Quantitative benchmark claims are omitted unless directly extracted from verified paper metadata; no findings, authors, venues, or citations have been fabricated.

---

## A. Retrieval-Augmented Generation (RAG)

### 1. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (Lewis et al., 2020 — NeurIPS 2020 | arXiv:2005.11401)
1. **Research problem:** Parametric language models memorize facts imperfectly, struggle to update knowledge, and cannot provide provenance for generated answers.
2. **Proposed methodology:** Combines a pre-trained seq2seq generator (BART) with a non-parametric dense vector index (DPR over Wikipedia) queried dynamically at inference time (RAG-Sequence and RAG-Token).
3. **Dataset used:** Natural Questions, TriviaQA, WebQuestions, CuratedTrec, MS-MARCO, Jeopardy Question Generation, FEVER.
4. **Main findings:** Grounding generation in retrieved passages improves factuality, specificity, and diversity while enabling knowledge updates by replacing the index rather than retraining the model.
5. **Limitations:** Retrieval errors propagate to generation; assumes relevant passages exist in the index; does not natively detect cross-document contradictions.
6. **Potential applications:** Open-domain QA, enterprise search, scientific assistants, auditable reporting.
7. **How it improves VeriMind:** Forms the architectural blueprint for VeriMind's separation of retrieval index (`services/vector_store.py`) and grounded generation (`services/llm_provider.py`).

### 2. REALM: Retrieval-Augmented Language Model Pre-Training (Guu et al., 2020 — ICML 2020 | arXiv:2002.08909)
1. **Research problem:** Pre-trained language models pack world knowledge implicitly inside network weights without transparent citation.
2. **Proposed methodology:** Integrates a differentiable latent knowledge retriever into masked language model pre-training with asynchronous MIPS index refreshes.
3. **Dataset used:** Wikipedia corpus; Natural Questions, WebQuestions, CuratedTrec.
4. **Main findings:** End-to-end retrieval-augmented pre-training yields interpretable evidence selection and strong open-domain QA accuracy.
5. **Limitations:** High computational cost of asynchronous index refreshes during pre-training.
6. **Potential applications:** Knowledge-grounded pre-training and modular enterprise knowledge bases.
7. **How it improves VeriMind:** Motivates VeriMind's modular non-parametric index refresh design when documents are added or deleted per workspace.

### 3. Dense Passage Retrieval for Open-Domain Question Answering (Karpukhin et al., 2020 — EMNLP 2020 | arXiv:2004.04906)
1. **Research problem:** Lexical methods (BM25/TF-IDF) miss paraphrases and semantic matches when query and passage use different vocabulary.
2. **Proposed methodology:** Dual-encoder BERT framework trained with in-batch negative contrastive learning to map questions and passages into a shared dense embedding space searched via MIPS.
3. **Dataset used:** Natural Questions, TriviaQA, WebQuestions, CuratedTrec, SQuAD.
4. **Main findings:** Dense bi-encoder retrieval substantially outperforms BM25 on semantic recall across multiple open-domain QA benchmarks.
5. **Limitations:** Can struggle with exact rare identifiers, numbers, and out-of-domain terminology compared to BM25.
6. **Potential applications:** Semantic search, multi-document QA, FAQ matching.
7. **How it improves VeriMind:** Justifies combining dense Sentence-Transformer retrieval (`services/embeddings.py` + `ChromaVectorStore`) with sparse lexical retrieval in Stage 5.

### 4. ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT (Khattab & Zaharia, 2020 — SIGIR 2020 | arXiv:2004.12832)
1. **Research problem:** Cross-encoders are accurate but too slow for large corpora; single-vector bi-encoders compress too much token-level detail.
2. **Proposed methodology:** Encodes queries and documents independently into token-level embeddings and computes MaxSim late interaction at retrieval time, allowing offline document encoding.
3. **Dataset used:** MS MARCO Passage Ranking, TREC CAR.
4. **Main findings:** Matches or approaches cross-encoder effectiveness with orders-of-magnitude lower query latency.
5. **Limitations:** Larger storage footprint per passage than single-vector dense embeddings.
6. **Potential applications:** Low-latency neural reranking and high-precision document search.
7. **How it improves VeriMind:** Inspires VeriMind's two-stage retrieve-then-rerank pipeline and future late-interaction upgrade path.

### 5. Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection (Asai et al., 2023 — ICLR 2024 | arXiv:2310.11511)
1. **Research problem:** Standard RAG retrieves blindly for every prompt and cannot verify whether generated statements are actually supported by retrieved passages.
2. **Proposed methodology:** Trains an LM to emit special reflection tokens (`Retrieve`, `ISREL`, `ISSUP`, `ISUSE`) for adaptive retrieval and self-critique during decoding.
3. **Dataset used:** PopQA, TriviaQA, PubHealth, ARC-Challenge, Bio, ASQA.
4. **Main findings:** Improves factual accuracy and citation precision over vanilla RAG while reducing unsupported generation.
5. **Limitations:** Requires specialized fine-tuning of generator weights for native reflection tokens.
6. **Potential applications:** High-trust scientific, legal, and medical QA systems.
7. **How it improves VeriMind:** Inspires explicit post-retrieval relevance gating and support checking (`services/verify.py`) before presenting LLM answers.

### 6. Corrective Retrieval Augmented Generation (CRAG) (Yan et al., 2024 — arXiv:2401.15884)
1. **Research problem:** When initial retrieval returns irrelevant or low-quality passages, standard RAG hallucinates confidently from noisy context.
2. **Proposed methodology:** Adds a lightweight retrieval evaluator that classifies retrieved docs into Correct / Ambiguous / Incorrect, triggering knowledge refinement (decompose-then-recompose) or fallback retrieval.
3. **Dataset used:** PopQA, Bio, PubHealth, Arc-Challenge.
4. **Main findings:** Substantially boosts robustness across both short-form and long-form generation when retrieval quality varies.
5. **Limitations:** Web fallback introduces privacy/provenance risks unsuitable for closed-corpus evidence verification.
6. **Potential applications:** Enterprise document copilots, compliance QA.
7. **How it improves VeriMind:** VeriMind adopts CRAG's closed-corpus principle: when retrieval confidence is insufficient, refuse with `"Not Found in Uploaded Sources."` instead of guessing.

### 7. Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023 — TACL 2024 | arXiv:2307.03172)
1. **Research problem:** Long-context LLMs often ignore relevant information placed in the middle of large prompts.
2. **Proposed methodology:** Controlled multi-document QA and key-value retrieval experiments varying the position of gold evidence across prompt contexts.
3. **Dataset used:** Natural Questions multi-document QA and synthetic key-value retrieval.
4. **Main findings:** Performance exhibits a U-shaped curve—highest when evidence is at the very beginning or very end of the prompt, degraded significantly in the middle.
5. **Limitations:** Sensitivity varies across model architectures and context lengths.
6. **Potential applications:** Prompt engineering, chunk packing, reranked context assembly.
7. **How it improves VeriMind:** Guides VeriMind's context builder to place top-ranked passages at prompt edges and keep contexts concise.

### 8. Ragas: Automated Evaluation of Retrieval Augmented Generation (Es et al., 2023 — EACL 2024 Demo | arXiv:2309.15217)
1. **Research problem:** Evaluating RAG pipelines manually for faithfulness, relevance, and context quality is slow and expensive.
2. **Proposed methodology:** Reference-free evaluation metrics separating retrieval quality (context precision/recall) from generation quality (faithfulness, answer relevance).
3. **Dataset used:** WikiEval (human-annotated RAG evaluation pairs).
4. **Main findings:** Separates retrieval failures from generator hallucinations more diagnostically than single overlap metrics (e.g., ROUGE/BLEU).
5. **Limitations:** LLM-as-judge metrics inherit evaluator model bias and should complement—not replace—labeled benchmarks.
6. **Potential applications:** Continuous RAG regression testing and benchmark reporting.
7. **How it improves VeriMind:** Shapes Stage 12's RAG evaluation framework (`Recall@K`, `MRR`, `Hit Rate`, `Context Precision`, `Context Recall`, `Faithfulness`, `Answer Relevance`).

---

## B. Document AI and OCR

### 9. LayoutLM (Xu et al., 2019 — KDD 2020 | arXiv:1912.13318)
1. **Research problem:** Plain-text NLP models discard 2D spatial layout crucial for forms, invoices, and receipts.
2. **Proposed methodology:** Jointly pre-trains text and 2D bounding-box position embeddings (plus optional visual region features) using masked visual-language modeling.
3. **Dataset used:** IIT-CDIP, FUNSD, SROIE, RVL-CDIP.
4. **Main findings:** Adding 2D layout embeddings produces major gains on form understanding, receipt extraction, and document classification.
5. **Limitations:** Depends on upstream OCR quality.
6. **Potential applications:** Invoice parsing, contract metadata extraction, form QA.
7. **How it improves VeriMind:** Justifies preserving spatial/page/region provenance inside VeriMind's extraction schema.

### 10. LayoutLMv2 (Xu et al., 2020 — ACL-IJCNLP 2021 | arXiv:2012.14740)
1. **Research problem:** LayoutLM incorporated visual features only at fine-tuning rather than jointly during pre-training.
2. **Proposed methodology:** Integrates visual, text, and 2D layout tokens inside a single multi-modal Transformer with spatial-aware self-attention.
3. **Dataset used:** FUNSD, CORD, SROIE, Kleister-NDA, RVL-CDIP, DocVQA.
4. **Main findings:** Pre-training cross-modal spatial interactions advances visually rich document understanding across extraction and QA tasks.
5. **Limitations:** Still requires external OCR tokens and incurs higher compute cost.
6. **Potential applications:** Complex multi-column PDFs, scanned business reports.
7. **How it improves VeriMind:** Informs future OCR+layout fusion for scanned PDFs and table-heavy documents.

### 11. LayoutLMv3 (Huang et al., 2022 — ACM MM 2022 | arXiv:2204.08387)
1. **Research problem:** Prior document transformers relied on heavy CNN/ResNet visual backbones and mismatched pre-training objectives.
2. **Proposed methodology:** Unified text and image masking with word-patch alignment using a lightweight linear patch embedding.
3. **Dataset used:** FUNSD, CORD, DocVQA, RVL-CDIP, PubLayNet.
4. **Main findings:** Stronger generalization across both text-centric and image-centric document AI benchmarks with a simpler architecture.
5. **Limitations:** External OCR still required for text tokens.
6. **Potential applications:** Layout analysis, form extraction, document classification.
7. **How it improves VeriMind:** Guides layout-aware section and table detection in `services/process.py` and `build_chunks_from_refs()`.

### 12. Donut: OCR-free Document Understanding Transformer (Kim et al., 2021 — ECCV 2022 | arXiv:2111.15664)
1. **Research problem:** External OCR adds latency, licensing/setup complexity, and cascading transcription errors.
2. **Proposed methodology:** End-to-end Swin Transformer visual encoder + BART-style textual decoder mapping document images directly to structured outputs.
3. **Dataset used:** SynthDoG, CORD, RVL-CDIP, DocVQA, Ticket.
4. **Main findings:** Demonstrates competitive OCR-free document parsing and QA without running a separate OCR engine.
5. **Limitations:** Heavy GPU/memory requirements for high-resolution pages; struggles with very dense small text.
6. **Potential applications:** Receipt/invoice JSON extraction, OCR-free form QA.
7. **How it improves VeriMind:** Motivates VeriMind's optional VLM-based image extraction fallback when local OCR binaries are unavailable.

### 13. DocFormer (Appalaraju et al., 2021 — ICCV 2021 | arXiv:2106.11539)
1. **Research problem:** Naively concatenating text and visual vectors underutilizes cross-modal spatial relationships.
2. **Proposed methodology:** Multi-modal self-attention with shared spatial embeddings across text and vision streams, trained with multi-modal reconstruction objectives.
3. **Dataset used:** FUNSD, CORD, RVL-CDIP, Kleister-NDA.
4. **Main findings:** Strong sample efficiency and accuracy on visually rich document understanding.
5. **Limitations:** Requires pre-extracted OCR bounding boxes and multi-GPU pre-training.
6. **Potential applications:** Legal NDA parsing, form field extraction.
7. **How it improves VeriMind:** Reinforces keeping bounding-box/section metadata alongside extracted text.

### 14. TrOCR (Li et al., 2021 — AAAI 2023 | arXiv:2109.10282)
1. **Research problem:** Legacy CNN+RNN OCR pipelines need separate language post-processing and degrade on noisy or handwritten scans.
2. **Proposed methodology:** End-to-end encoder-decoder combining pre-trained image Transformers and pre-trained text Transformers.
3. **Dataset used:** IAM Handwriting, SROIE, synthetic printed/handwritten corpora.
4. **Main findings:** Competitive or superior recognition on printed and handwritten text lines without external LM post-processing.
5. **Limitations:** Requires line-level text detection first; slower on CPU than Tesseract.
6. **Potential applications:** Scanned invoice line recognition, handwritten note digitization.
7. **How it improves VeriMind:** Candidate future upgrade for `services/vision.py` when higher accuracy than Tesseract is needed.

---

## C. Fact Verification and Evidence Retrieval

### 15. FEVER (Thorne et al., 2018 — NAACL-HLT 2018 | arXiv:1803.05355)
1. **Research problem:** Lack of a large-scale benchmark pairing claims with explicit sentence-level evidence and three-way veracity labels.
2. **Proposed methodology:** Formulates the pipeline: document retrieval → sentence selection → recognizing textual entailment (`SUPPORTED`, `REFUTED`, `NOT ENOUGH INFO`).
3. **Dataset used:** 185,445 claims derived from Wikipedia pages.
4. **Main findings:** Joint evidence retrieval + verification establishes the standard paradigm for grounded fact-checking.
5. **Limitations:** Wikipedia-centric claims can exhibit annotation artifacts and differ from messy real-world multi-document conflicts.
6. **Potential applications:** Automated claim verification, audit support, misinformation detection.
7. **How it improves VeriMind:** Direct foundation for VeriMind's three-way evidence status model (supported/corroborated, conflict, not found / needs review).

### 16. SciFact (Wadden et al., 2020 — EMNLP 2020 | arXiv:2004.14974)
1. **Research problem:** General-domain Wikipedia fact-checkers fail to generalize to nuanced scientific claims and specialized terminology.
2. **Proposed methodology:** Scientific claim verification benchmark requiring abstract retrieval, sentence-level rationale extraction, and `SUPPORTS`/`REFUTES`/`NOINFO` labeling.
3. **Dataset used:** 1.4K expert-written scientific claims over a corpus of biomedical research abstracts (and CORD-19 case study).
4. **Main findings:** Domain-specific adaptation and sentence-level rationale selection significantly improve scientific verification quality.
5. **Limitations:** Primarily biomedical abstracts; requires domain adaptation for finance/legal corpora.
6. **Potential applications:** Research paper verification, literature review checking.
7. **How it improves VeriMind:** Matches VeriMind's academic research verification use case; listed in `Datasetnames.txt` for future real benchmarking.

### 17. HotpotQA (Yang et al., 2018 — EMNLP 2018 | arXiv:1809.09600)
1. **Research problem:** Single-passage QA benchmarks cannot evaluate reasoning that connects evidence across multiple documents.
2. **Proposed methodology:** Multi-hop QA dataset with explicit sentence-level supporting facts across two or more Wikipedia articles, plus distractor and full-wiki settings.
3. **Dataset used:** 113K Wikipedia-based multi-hop question-answer pairs.
4. **Main findings:** Jointly evaluating answer correctness and supporting-fact F1 ensures systems reason over genuine evidence rather than shortcuts.
5. **Limitations:** Crowd-sourced patterns may still permit lexical shortcuts without careful testing.
6. **Potential applications:** Cross-document comparison, investigative analysis.
7. **How it improves VeriMind:** Guides VeriMind's multi-document query and evidence-pairing architecture in Stage 6.

### 18. MultiFC (Augenstein et al., 2019 — EMNLP-IJCNLP 2019 | arXiv:1909.03242)
1. **Research problem:** Real-world claims come from diverse domains with heterogeneous veracity scales and noisy web evidence.
2. **Proposed methodology:** Multi-domain claim dataset collected from 26 fact-checking websites paired with retrieved evidence snippets and source metadata.
3. **Dataset used:** ~34,918 real-world claims with rich metadata and search snippets.
4. **Main findings:** Veracity prediction across multiple real-world domains is far harder than single-domain synthetic claims; metadata and source attribution matter greatly.
5. **Limitations:** Evidence snippets can reflect post-hoc fact-check phrasing rather than primary sources.
6. **Potential applications:** Multi-domain trustworthiness grading.
7. **How it improves VeriMind:** Reinforces displaying source provenance and avoiding opaque single-number truth claims.

### 19. AVeriTeC (Schuster et al., 2023 — NeurIPS 2023 D&B | arXiv:2305.13117)
1. **Research problem:** Earlier fact-checking benchmarks leaked evidence or ignored conflicting/insufficient real-world evidence.
2. **Proposed methodology:** Real-world claim verification benchmark using question-answer evidence decomposition and 4 labels including `Conflicting Evidence/Cherrypicking`.
3. **Dataset used:** 4,568 real-world claims from 50 fact-checking organizations with timestamped web evidence.
4. **Main findings:** Explicit modeling of conflicting evidence is essential for realistic verification.
5. **Limitations:** Open-web retrieval introduces temporal drift.
6. **Potential applications:** Evidence-balanced journalistic/audit verification.
7. **How it improves VeriMind:** Directly validates VeriMind's rule to surface **both** conflicting passages rather than silently selecting one.

---

## D. Chart and Table Understanding

### 20. ChartQA (Masry et al., 2022 — Findings of ACL 2022 | arXiv:2203.10244)
1. **Research problem:** Template-based chart datasets fail to capture real-world charts requiring visual + arithmetic reasoning.
2. **Proposed methodology:** Benchmark of real-world charts with human-written and augmented questions combining visual lookup and logical/numerical reasoning.
3. **Dataset used:** 9.6K human-written + 23.1K generated questions across real-world charts.
4. **Main findings:** Extracting underlying data tables before reasoning greatly outperforms pure pixel-level baselines.
5. **Limitations:** Errors in chart-to-table extraction cascade directly into numerical answers.
6. **Potential applications:** Automated report chart QA, executive dashboards.
7. **How it improves VeriMind:** Motivates distinguishing extracted numeric tables (deterministic computation) from visual chart images (flagged as VLM-interpreted / uncertain).

### 21. PlotQA (Methani et al., 2019 — WACV 2020 | arXiv:1909.00997)
1. **Research problem:** Scientific plots contain dense axes, legends, and multi-step calculations rarely handled by generic VQA models.
2. **Proposed methodology:** Large-scale scientific plot dataset with open-vocabulary questions and hybrid visual-detection + QA pipeline.
3. **Dataset used:** 224K+ scientific plots generated from real-world tabular data.
4. **Main findings:** Standard VQA models perform poorly on numerical extrapolation from plots without structured visual element parsing.
5. **Limitations:** Synthetic matplotlib/plot styles underrepresent diverse publication charts.
6. **Potential applications:** Scientific paper figure verification.
7. **How it improves VeriMind:** Supports Notebook 05's explicit uncertainty labeling when no chart vision model is active.

### 22. FinQA (Chen et al., 2021 — EMNLP 2021 | arXiv:2109.00122)
1. **Research problem:** Financial reports mix prose and tables and demand exact multi-step arithmetic reasoning (percentages, deltas, ratios).
2. **Proposed methodology:** Expert-annotated financial QA dataset generating explicit executable numerical programs grounded in retrieved report facts and table cells.
3. **Dataset used:** 8,281 financial QA pairs from S&P 500 earnings reports.
4. **Main findings:** Separating fact retrieval from deterministic arithmetic execution yields dramatic reliability improvements.
5. **Limitations:** Domain-specific financial phrasing.
6. **Potential applications:** Financial auditing, spreadsheet-report reconciliation.
7. **How it improves VeriMind:** Directly underpins Stage 9's assistant rule: route numerical questions to **actual Pandas computations**, never LLM guessing.

### 23. TAT-QA (Zhu et al., 2021 — ACL-IJCNLP 2021 | arXiv:2105.07624)
1. **Research problem:** Real-world answers often require combining cells from tables with explanatory footnotes in surrounding text.
2. **Proposed methodology:** Hybrid tabular-and-textual QA benchmark supporting extraction, counting, and arithmetic derivation.
3. **Dataset used:** 16,552 questions over 2,757 real financial reports.
4. **Main findings:** Models must jointly attend to both prose and structured table cells to achieve strong accuracy.
5. **Limitations:** Focuses heavily on financial statements.
6. **Potential applications:** Cross-checking PDF narratives against Excel tables.
7. **How it improves VeriMind:** Justifies indexing extracted PDF tables alongside text paragraphs with separate `content_type="table"` metadata.

### 24. TaPas (Herzig et al., 2020 — ACL 2020 | arXiv:2004.02349)
1. **Research problem:** Traditional table QA requires costly logical-form/SQL supervision.
2. **Proposed methodology:** Extends BERT with row/column/rank embeddings to select table cells and aggregation operators directly from weak supervision.
3. **Dataset used:** WikiTableQuestions, SQA, WikiSQL.
4. **Main findings:** Weakly supervised table parsing handles cell selection and simple aggregations effectively without SQL generation.
5. **Limitations:** Struggles with very large tables exceeding Transformer sequence limits.
6. **Potential applications:** Small-to-medium table QA inside documents.
7. **How it improves VeriMind:** Complements Pandas-based structured analytics for answering table-cell questions safely without arbitrary code execution.

### 25. PubTables-1M / Table Transformer (Smock et al., 2022 — CVPR 2022 | arXiv:2110.00061)
1. **Research problem:** Inconsistent table annotations cause poor table detection and cell-structure recognition in unstructured PDFs.
2. **Proposed methodology:** Canonicalized ~1M table dataset paired with DETR-based Table Transformer models for detection, structure recognition, and functional analysis.
3. **Dataset used:** PubTables-1M (scientific PDFs).
4. **Main findings:** Standard object-detection Transformers trained on canonicalized data achieve strong out-of-the-box table parsing.
5. **Limitations:** Primarily scientific PDF layouts.
6. **Potential applications:** PDF table extraction pipelines.
7. **How it improves VeriMind:** Motivates structured table extraction in `services/process.py` (currently via PyMuPDF `find_tables()`, upgradeable to Table Transformer).

---

## E. Data Science, Machine Learning & Explainability

### 26. Isolation Forest (Liu, Ting & Zhou, 2008 — IEEE ICDM 2008 | DOI: 10.1109/ICDM.2008.17)
1. **Research problem:** Distance- and density-based anomaly detectors scale poorly on large or high-dimensional tabular datasets.
2. **Proposed methodology:** Recursively partitions data using random splits; anomalies require shorter average path lengths to isolate in random trees.
3. **Dataset used:** Benchmark tabular anomaly datasets (synthetic and UCI).
4. **Main findings:** Linear time complexity, low memory usage, strong detection accuracy without assuming Gaussian distributions.
5. **Limitations:** Axis-aligned splits can miss subtle local or oblique anomalies.
6. **Potential applications:** Fraud detection, bad-record screening, data cleaning.
7. **How it improves VeriMind:** Directly used in Stage 7's Data Cleaning & Outlier Studio (`sklearn.ensemble.IsolationForest`).

### 27. Local Outlier Factor — LOF (Breunig et al., 2000 — ACM SIGMOD 2000 | DOI: 10.1145/342009.335388)
1. **Research problem:** Global outlier scores miss anomalies that are normal globally but unusual within their local cluster density.
2. **Proposed methodology:** Compares local reachability density of each point to the densities of its k-nearest neighbors to yield a continuous outlier score.
3. **Dataset used:** Synthetic multi-density clusters and real spatial/tabular datasets.
4. **Main findings:** Accurately identifies context-dependent local outliers across clusters of varying densities.
5. **Limitations:** Sensitive to choice of `k` and distance scaling; higher compute than Isolation Forest on large datasets.
6. **Potential applications:** Sensor/transaction anomaly detection, EDA diagnostics.
7. **How it improves VeriMind:** Directly offered alongside Isolation Forest, IQR, and z-score in VeriMind's Data Intelligence Engine (`sklearn.neighbors.LocalOutlierFactor`).

### 28. MICE — Multivariate Imputation by Chained Equations (van Buuren & Groothuis-Oudshoorn, 2011 — JSS | DOI: 10.18637/jss.v045.i03)
1. **Research problem:** Simple mean/median imputation distorts variance, correlations, and downstream ML performance when data is missing conditionally.
2. **Proposed methodology:** Models each feature with missing values as a function of other observed features iteratively across chained equations.
3. **Dataset used:** Clinical/epidemiological and benchmark incomplete datasets.
4. **Main findings:** Preserves multivariate feature relationships far better than univariate constant imputation.
5. **Limitations:** Higher runtime than mean/median; assumes Missing At Random (MAR) roughly holds.
6. **Potential applications:** Clinical, financial, and survey data cleaning.
7. **How it improves VeriMind:** Implemented via `sklearn.impute.IterativeImputer` in Stage 7 alongside mean, median, mode, and KNN imputation—with full audit tracking.

### 29. SHAP (Lundberg & Lee, 2017 — NeurIPS 2017 | arXiv:1705.07874)
1. **Research problem:** Complex ML models behave as black boxes, reducing user trust in predictions and analytics.
2. **Proposed methodology:** Unifies additive feature attribution methods using game-theoretic Shapley values guaranteeing local accuracy, missingness, and consistency.
3. **Dataset used:** Multiple tabular and text benchmarks (e.g., Census, sentiment, image tasks).
4. **Main findings:** Produces consistent, theoretically grounded local and global feature attributions.
5. **Limitations:** Exact computation is exponential; approximations (KernelSHAP/TreeSHAP) trade speed vs accuracy.
6. **Potential applications:** Explainable ML, feature importance auditing.
7. **How it improves VeriMind:** Guides Stage 8's ML Lab explainability (native feature/permutation importance built in immediately, optional SHAP upgrade).

### 30. LIME (Ribeiro, Singh & Guestrin, 2016 — KDD 2016 | arXiv:1602.04938)
1. **Research problem:** Users need intuitive explanations for individual predictions of arbitrary black-box classifiers and regressors.
2. **Proposed methodology:** Fits a simple interpretable surrogate model locally around perturbed samples near a prediction; SP-LIME summarizes global trust.
3. **Dataset used:** Text classification, image classification, and tabular benchmarks.
4. **Main findings:** Helps users diagnose spurious correlations and assess when to trust individual predictions.
5. **Limitations:** Local explanations can vary with perturbation sampling randomness.
6. **Potential applications:** Model debugging, transparent AI dashboards.
7. **How it improves VeriMind:** Complements SHAP as a model-agnostic explainability reference for Stage 8.

---

## F. NLP and Text Intelligence

### 31. BERT (Devlin et al., 2018 — NAACL-HLT 2019 | arXiv:1810.04805)
1. **Research problem:** Unidirectional/shallow language representations fail to capture full bidirectional sentence context.
2. **Proposed methodology:** Deep bidirectional Transformer encoder pre-trained with Masked Language Modeling (MLM) and Next Sentence Prediction (NSP).
3. **Dataset used:** BooksCorpus, English Wikipedia; evaluated on GLUE, SQuAD, SWAG.
4. **Main findings:** Fine-tuning a single pre-trained bidirectional encoder advances NLP tasks broadly including NER, classification, and QA.
5. **Limitations:** High memory/compute cost; raw CLS/mean pooling performs poorly for semantic similarity without Siamese fine-tuning.
6. **Potential applications:** NER, classification, sentiment, QA backbones.
7. **How it improves VeriMind:** Foundational backbone behind VeriMind's dense retriever, sentiment, and transformer NLP modules.

### 32. Sentence-BERT (Reimers & Gurevych, 2019 — EMNLP-IJCNLP 2019 | arXiv:1908.10084)
1. **Research problem:** Computing semantic similarity across thousands of sentences with BERT cross-encoders requires quadratic pairwise inference.
2. **Proposed methodology:** Siamese/triplet BERT architecture producing fixed-size semantically meaningful embeddings comparable via fast cosine similarity.
3. **Dataset used:** SNLI, MultiNLI, STS benchmarks.
4. **Main findings:** Dramatically reduces pairwise semantic search runtime while preserving strong similarity accuracy.
5. **Limitations:** Fixed context window limits very long passages—requiring clean chunking upstream.
6. **Potential applications:** Semantic search, deduplication, document clustering, similarity comparison.
7. **How it improves VeriMind:** Powers `services/models.py` / `services/embeddings.py` (`sentence-transformers/all-MiniLM-L6-v2`) and Stage 9 semantic similarity.

### 33. RoBERTa (Liu et al., 2019 — arXiv:1907.11692)
1. **Research problem:** Original BERT was significantly undertrained and constrained by static masking and NSP.
2. **Proposed methodology:** Dynamic masking, larger batch sizes, longer training on expanded corpora, removing NSP.
3. **Dataset used:** BookCorpus, CC-News, OpenWebText, Stories; evaluated on GLUE, RACE, SQuAD.
4. **Main findings:** Matches or exceeds contemporary BERT variants strictly through better pre-training optimization.
5. **Limitations:** Larger checkpoint footprint than distilled models.
6. **Potential applications:** High-accuracy sentiment, NLI contradiction detection, text classification.
7. **How it improves VeriMind:** Primary reference architecture for future local NLI contradiction detection upgrades in Stage 6.

### 34. DistilBERT (Sanh et al., 2019 — NeurIPS 2019 EMC² Workshop | arXiv:1910.01108)
1. **Research problem:** Full BERT models are slow and memory-intensive on CPU-only development laptops.
2. **Proposed methodology:** Knowledge distillation during pre-training combining masked LM loss, soft-target distillation loss, and cosine hidden-state loss.
3. **Dataset used:** Same corpus as BERT; evaluated on GLUE and SQuAD.
4. **Main findings:** ~40% smaller and ~60% faster than BERT while retaining the vast majority of language understanding capability.
5. **Limitations:** Slight accuracy drop on complex reasoning compared to full BERT/RoBERTa.
6. **Potential applications:** CPU-friendly sentiment analysis, text classification, local inference.
7. **How it improves VeriMind:** Default sentiment model in VeriMind (`distilbert/distilbert-base-uncased-finetuned-sst-2-english`).
