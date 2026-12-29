"""Fetch verified academic metadata from the official arXiv API and download open-access PDFs.

Organizes PDFs under research_papers/<category>/ and writes research_metadata/papers.json.
Only legally open-access arXiv PDFs are downloaded; non-arXiv papers are stored with verified metadata and DOIs.
"""
from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAPERS_DIR = ROOT / "research_papers"
META_DIR = ROOT / "research_metadata"
USER_AGENT = "VeriMind-FYP-Research-Collector/1.0 (Academic Literature Review)"

# (arxiv_id, category, venue_override, doi_override, verimind_modules)
ARXIV_PAPERS = [
    # A. Retrieval-Augmented Generation (RAG)
    ("2005.11401", "rag", "NeurIPS 2020", "10.48550/arXiv.2005.11401", ["services/retrieval.py", "services/llm_provider.py", "api/rag.py"]),
    ("2002.08909", "rag", "ICML 2020", "10.48550/arXiv.2002.08909", ["services/embeddings.py", "services/retrieval.py"]),
    ("2004.04906", "rag", "EMNLP 2020", "10.18653/v1/2020.emnlp-main.550", ["services/embeddings.py", "services/vector_store.py"]),
    ("2004.12832", "rag", "SIGIR 2020", "10.1145/3397271.3401075", ["services/retrieval.py"]),
    ("2310.11511", "rag", "ICLR 2024", "10.48550/arXiv.2310.11511", ["services/verify.py", "services/retrieval.py"]),
    ("2401.15884", "rag", "arXiv 2024", "10.48550/arXiv.2401.15884", ["services/retrieval.py", "services/verify.py"]),
    ("2307.03172", "rag", "TACL 2024", "10.1162/tacl_a_00638", ["services/retrieval.py", "services/llm_provider.py"]),
    ("2309.15217", "rag", "EACL 2024 Demo", "10.48550/arXiv.2309.15217", ["api/rag.py", "evaluation"]),
    # B. Document AI and OCR
    ("1912.13318", "document_ai_ocr", "KDD 2020", "10.1145/3394486.3403172", ["services/process.py", "services/vision.py"]),
    ("2012.14740", "document_ai_ocr", "ACL-IJCNLP 2021", "10.18653/v1/2021.acl-long.201", ["services/process.py", "services/vision.py"]),
    ("2204.08387", "document_ai_ocr", "ACM MM 2022", "10.1145/3503161.3548112", ["services/process.py", "services/chunking.py"]),
    ("2111.15664", "document_ai_ocr", "ECCV 2022", "10.1007/978-3-031-19815-1_29", ["services/vision.py"]),
    ("2106.11539", "document_ai_ocr", "ICCV 2021", "10.1109/ICCV48922.2021.00103", ["services/process.py"]),
    ("2109.10282", "document_ai_ocr", "AAAI 2023", "10.1609/aaai.v37i11.26538", ["services/vision.py"]),
    # C. Fact Verification and Evidence Retrieval
    ("1803.05355", "fact_verification", "NAACL-HLT 2018", "10.18653/v1/N18-1074", ["services/verify.py"]),
    ("2004.14974", "fact_verification", "EMNLP 2020", "10.18653/v1/2020.emnlp-main.609", ["services/verify.py", "api/rag.py"]),
    ("1809.09600", "fact_verification", "EMNLP 2018", "10.18653/v1/D18-1259", ["services/retrieval.py", "services/verify.py"]),
    ("1909.03242", "fact_verification", "EMNLP-IJCNLP 2019", "10.18653/v1/D19-1475", ["services/verify.py"]),
    ("2305.13117", "fact_verification", "NeurIPS 2023 Datasets & Benchmarks", "10.48550/arXiv.2305.13117", ["services/verify.py"]),
    # D. Chart and Table Understanding
    ("2203.10244", "chart_table", "Findings of ACL 2022", "10.18653/v1/2022.findings-acl.177", ["services/vision.py", "notebooks/05_chart_document_analysis.ipynb"]),
    ("1909.00997", "chart_table", "WACV 2020", "10.1109/WACV45572.2020.9093574", ["services/vision.py"]),
    ("2109.00122", "chart_table", "EMNLP 2021", "10.18653/v1/2021.emnlp-main.300", ["services/data_engine.py", "services/assistant_service.py"]),
    ("2105.07624", "chart_table", "ACL-IJCNLP 2021", "10.18653/v1/2021.acl-long.254", ["services/process.py", "services/data_engine.py"]),
    ("2004.02349", "chart_table", "ACL 2020", "10.18653/v1/2020.acl-main.398", ["services/data_engine.py"]),
    ("2110.00061", "chart_table", "CVPR 2022", "10.1109/CVPR52688.2022.00459", ["services/process.py"]),
    # E. Data Science, ML & Explainability (arXiv subset)
    ("1705.07874", "data_science_ml", "NeurIPS 2017", "10.48550/arXiv.1705.07874", ["services/ml_engine.py"]),
    ("1602.04938", "data_science_ml", "KDD 2016", "10.1145/2939672.2939778", ["services/ml_engine.py"]),
    # F. NLP and Text Intelligence
    ("1810.04805", "nlp", "NAACL-HLT 2019", "10.18653/v1/N19-1423", ["services/nlp_engine.py"]),
    ("1908.10084", "nlp", "EMNLP-IJCNLP 2019", "10.18653/v1/D19-1410", ["services/embeddings.py", "services/nlp_engine.py"]),
    ("1907.11692", "nlp", "arXiv 2019", "10.48550/arXiv.1907.11692", ["services/nlp_engine.py"]),
    ("1910.01108", "nlp", "NeurIPS 2019 EMC2 Workshop", "10.48550/arXiv.1910.01108", ["services/nlp_engine.py", "services/models.py"]),
]

NON_ARXIV_PAPERS = [
    {
        "id": "liu-2008-iforest",
        "title": "Isolation Forest",
        "authors": ["Fei Tony Liu", "Kai Ming Ting", "Zhi-Hua Zhou"],
        "year": 2008,
        "doi": "10.1109/ICDM.2008.17",
        "venue": "IEEE International Conference on Data Mining (ICDM 2008)",
        "category": "data_science_ml",
        "abstract": "Proposes Isolation Forest, an unsupervised anomaly detection algorithm that isolates anomalies directly using random recursive partitioning rather than profiling normal instances via distance or density. Achieves linear time complexity and low memory footprint, suited for large tabular datasets.",
        "url": "https://doi.org/10.1109/ICDM.2008.17",
        "pdf_url": None,
        "pdf_path": None,
        "download_status": "metadata_only_publisher_gated",
        "verimind_modules": ["services/data_engine.py"],
    },
    {
        "id": "breunig-2000-lof",
        "title": "LOF: Identifying Density-Based Local Outliers",
        "authors": ["Markus M. Breunig", "Hans-Peter Kriegel", "Raymond T. Ng", "Jörg Sander"],
        "year": 2000,
        "doi": "10.1145/342009.335388",
        "venue": "ACM SIGMOD 2000",
        "category": "data_science_ml",
        "abstract": "Introduces the Local Outlier Factor (LOF), assigning each data point a degree of being an outlier based on how isolated the object is relative to its local neighborhood density, rather than a binary global threshold.",
        "url": "https://doi.org/10.1145/342009.335388",
        "pdf_url": None,
        "pdf_path": None,
        "download_status": "metadata_only_publisher_gated",
        "verimind_modules": ["services/data_engine.py"],
    },
    {
        "id": "vanbuuren-2011-mice",
        "title": "mice: Multivariate Imputation by Chained Equations in R",
        "authors": ["Stef van Buuren", "Karin Groothuis-Oudshoorn"],
        "year": 2011,
        "doi": "10.18637/jss.v045.i03",
        "venue": "Journal of Statistical Software, Vol. 45, Issue 3",
        "category": "data_science_ml",
        "abstract": "Presents the multivariate imputation by chained equations (MICE / iterative imputation) methodology for handling missing values in tabular data through conditional feature-by-feature regression models.",
        "url": "https://doi.org/10.18637/jss.v045.i03",
        "pdf_url": "https://www.jstatsoft.org/index.php/jss/article/view/v045i03/550",
        "pdf_path": None,
        "download_status": "metadata_only_external_oa",
        "verimind_modules": ["services/data_engine.py", "notebooks/07_missing_value_imputation.ipynb"],
    },
]


def slugify(text: str, max_len: int = 48) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return s[:max_len].strip("_")


def fetch_arxiv_batch(ids: list[str]) -> dict[str, dict]:
    url = "https://export.arxiv.org/api/query?id_list=" + urllib.parse.quote(",".join(ids)) + "&max_results=" + str(len(ids))
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        xml_bytes = resp.read()
    ns = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}
    root = ET.fromstring(xml_bytes)
    out: dict[str, dict] = {}
    for entry in root.findall("a:entry", ns):
        raw_id = entry.findtext("a:id", "", ns)
        match = re.search(r"abs/([^v]+)", raw_id)
        if not match:
            continue
        aid = match.group(1)
        title = re.sub(r"\s+", " ", entry.findtext("a:title", "", ns)).strip()
        abstract = re.sub(r"\s+", " ", entry.findtext("a:summary", "", ns)).strip()
        authors = [a.findtext("a:name", "", ns).strip() for a in entry.findall("a:author", ns)]
        published = entry.findtext("a:published", "", ns)
        year = int(published[:4]) if published[:4].isdigit() else None
        doi_el = entry.find("arxiv:doi", ns)
        arxiv_doi = doi_el.text.strip() if doi_el is not None and doi_el.text else None
        out[aid] = {
            "title": title,
            "authors": authors,
            "year": year,
            "published": published,
            "abstract": abstract,
            "arxiv_doi": arxiv_doi,
            "url": f"https://arxiv.org/abs/{aid}",
            "pdf_url": f"https://arxiv.org/pdf/{aid}.pdf",
        }
    return out


def download_pdf(pdf_url: str, dest: Path) -> tuple[bool, str]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 10_000 and dest.read_bytes()[:5] == b"%PDF-":
        return True, "already_downloaded"
    try:
        req = urllib.request.Request(pdf_url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = resp.read()
        if data[:5] != b"%PDF-":
            return False, "invalid_pdf_header"
        dest.write_bytes(data)
        return True, "downloaded"
    except Exception as exc:
        return False, f"download_failed: {type(exc).__name__}"


def main() -> None:
    META_DIR.mkdir(parents=True, exist_ok=True)
    PAPERS_DIR.mkdir(parents=True, exist_ok=True)
    ids = [p[0] for p in ARXIV_PAPERS]
    meta_map = fetch_arxiv_batch(ids)
    print(f"Fetched metadata for {len(meta_map)}/{len(ids)} arXiv papers", flush=True)

    records: list[dict] = []
    seen_titles: set[str] = set()

    for aid, category, venue, doi_fallback, modules in ARXIV_PAPERS:
        info = meta_map.get(aid)
        if not info:
            print(f"MISS metadata: {aid}", flush=True)
            continue
        norm_t = info["title"].lower()
        if norm_t in seen_titles:
            continue
        seen_titles.add(norm_t)

        filename = f"{aid.replace('.', '_')}_{slugify(info['title'])}.pdf"
        dest = PAPERS_DIR / category / filename
        ok, status = download_pdf(info["pdf_url"], dest)
        print(f"[{status}] {aid} -> {category}/{filename}", flush=True)
        time.sleep(0.35)

        records.append({
            "id": f"arxiv-{aid}",
            "title": info["title"],
            "authors": info["authors"],
            "year": info["year"],
            "doi": info["arxiv_doi"] or doi_fallback,
            "venue": venue,
            "category": category,
            "abstract": info["abstract"],
            "url": info["url"],
            "pdf_url": info["pdf_url"],
            "pdf_path": str(dest.relative_to(ROOT)).replace("\\", "/") if ok else None,
            "download_status": status,
            "verimind_modules": modules,
        })

    for p in NON_ARXIV_PAPERS:
        if p["title"].lower() not in seen_titles:
            seen_titles.add(p["title"].lower())
            records.append(p)

    out_path = META_DIR / "papers.json"
    out_path.write_text(
        json.dumps({"schema_version": "1.0", "paper_count": len(records), "papers": records}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    downloaded = sum(1 for r in records if r["download_status"] in {"downloaded", "already_downloaded"})
    print(f"Saved {len(records)} papers to {out_path} ({downloaded} PDFs downloaded).", flush=True)


if __name__ == "__main__":
    main()
