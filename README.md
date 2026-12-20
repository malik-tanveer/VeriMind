# VeriMind

Evidence-First Multi-Modal Intelligence & Data Verification Platform. SMIT FYP by Malik Tanveer (829410).

## Install (Windows PowerShell)
Use Python 3.11 or 3.12 for the best compatibility with optional ML packages, Node.js 20+, and a virtual environment:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python -m ipykernel install --user --name verimind --display-name "Python (VeriMind)"
cd ..\frontend
npm install
```

For optional spaCy NER, run `python -m spacy download en_core_web_sm`. For OCR, install Tesseract OCR for Windows and `pip install pytesseract`; configure `pytesseract.pytesseract.tesseract_cmd` if it is not on PATH. Sentence Transformer and Transformers models download from Hugging Face on first use and need internet/cache space. No paid provider is required for local lexical retrieval and extraction.

## Configuration and start
Copy `.env.example` to `.env`. Optional model variables are `VERIMIND_EMBED_MODEL`, `VERIMIND_SENTIMENT_MODEL`, `VERIMIND_SPACY_MODEL`, and `UPLOAD_DIR`. Start the API in one shell:

```powershell
cd backend
..\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

Start UI in another shell: `cd frontend; npm run dev`; open the Vite URL. API docs: `http://localhost:8000/docs`. Create/select a workspace, upload PDF/TXT/CSV/XLSX/image files, inspect evidence, and search or verify claims. PDF, text and spreadsheet extraction are implemented; image OCR depends on the optional Tesseract installation. Workspaces are in-memory and reset on API restart. Local files are retained under `backend/data/uploads`.

## Tests and notebook execution
From repository root, run `python -m pytest backend/tests -q`. Execute all notebooks in real IPython kernels using `python scripts/execute_notebooks.py`. Outputs are persisted in each notebook. A dataset-path bootstrap searches upward from the notebook directory so execution works from Jupyter and the repository root.

## Research and datasets
The 12 notebooks cover extraction, retrieval, RAG, OCR/chart limitations, profiling, imputation, sentiment, NER, verification, uncertainty and evaluation. The current baselines use deterministic lexical retrieval, scikit-learn TF-IDF/logistic regression, regex entity extraction, and synthetic fixtures. Optional pretrained integrations in the API are lazy-loaded. `datasets/samples/demo.csv` and `verification_benchmark.json` are synthetic and must not be described as real-world evaluation. `python scripts/download_imdb.py` optionally downloads a small IMDb sample through Hugging Face `datasets`; review the upstream dataset card and licensing first. No real-world metric is claimed.

## Limitations and privacy
This is a development app, not production-ready. There is no account system or durable database, and workspace isolation is process-memory scoped. Do not expose it to untrusted networks or use for sensitive data. Retrieval returns candidate evidence, not a generated or verified factual answer. Numeric comparisons need context-aware human review. Image OCR, model downloads, and NER require optional components. No hallucination-free guarantee is made.
