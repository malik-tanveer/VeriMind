"""Real catalog reader for research_metadata/papers.json, research_papers/, and notebooks/."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.core.config import REPO_ROOT


def list_research_papers(
    *,
    category: str | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    meta_path = REPO_ROOT / "research_metadata" / "papers.json"
    if not meta_path.is_file():
        return {"paper_count": 0, "downloaded_count": 0, "categories": [], "papers": []}

    raw = json.loads(meta_path.read_text(encoding="utf-8"))
    all_papers: list[dict[str, Any]] = raw.get("papers", []) if isinstance(raw, dict) else []

    categories: dict[str, int] = {}
    enriched: list[dict[str, Any]] = []
    downloaded_count = 0

    cat_filter = (category or "").strip().lower()
    q_filter = (query or "").strip().lower()

    for p in all_papers:
        cat = str(p.get("category") or "general")
        categories[cat] = categories.get(cat, 0) + 1
        rel_pdf = str(p.get("pdf_path") or "")
        pdf_exists = False
        if rel_pdf:
            candidate = (REPO_ROOT / rel_pdf).resolve()
            pdf_root = (REPO_ROOT / "research_papers").resolve()
            pdf_exists = pdf_root in candidate.parents and candidate.is_file()
        if pdf_exists:
            downloaded_count += 1

        if cat_filter and cat_filter != "all" and cat.lower() != cat_filter:
            continue
        if q_filter:
            haystack = " ".join([
                str(p.get("title", "")),
                str(p.get("abstract", "")),
                " ".join(p.get("authors") or []),
                cat,
                str(p.get("venue", "")),
            ]).lower()
            if q_filter not in haystack:
                continue

        enriched.append({
            "id": p.get("id"),
            "title": p.get("title"),
            "authors": p.get("authors", []),
            "year": p.get("year"),
            "venue": p.get("venue"),
            "doi": p.get("doi"),
            "category": cat,
            "abstract": p.get("abstract", ""),
            "url": p.get("url"),
            "pdf_available": pdf_exists,
            "verimind_modules": p.get("verimind_modules", []),
        })

    return {
        "paper_count": len(all_papers),
        "downloaded_count": downloaded_count,
        "filtered_count": len(enriched),
        "categories": [{"name": k, "count": v} for k, v in sorted(categories.items())],
        "papers": enriched,
    }


def resolve_paper_pdf(paper_id: str) -> Path | None:
    meta_path = REPO_ROOT / "research_metadata" / "papers.json"
    if not meta_path.is_file():
        return None
    raw = json.loads(meta_path.read_text(encoding="utf-8"))
    for p in raw.get("papers", []):
        if p.get("id") == paper_id:
            rel = str(p.get("pdf_path") or "")
            if not rel:
                return None
            pdf_root = (REPO_ROOT / "research_papers").resolve()
            candidate = (REPO_ROOT / rel).resolve()
            if pdf_root in candidate.parents and candidate.is_file():
                return candidate
    return None


def list_notebooks() -> list[dict[str, Any]]:
    nb_dir = REPO_ROOT / "notebooks"
    if not nb_dir.is_dir():
        return []

    results: list[dict[str, Any]] = []
    for path in sorted(nb_dir.glob("*.ipynb")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        cells = data.get("cells", [])
        title = path.stem.replace("_", " ").title()
        for c in cells:
            if c.get("cell_type") == "markdown":
                src = "".join(c.get("source", [])) if isinstance(c.get("source"), list) else str(c.get("source", ""))
                first = next((ln.strip() for ln in src.splitlines() if ln.strip()), "")
                if first:
                    title = first.lstrip("#").strip()
                    break
        code_cells = [c for c in cells if c.get("cell_type") == "code"]
        md_cells = [c for c in cells if c.get("cell_type") == "markdown"]
        outputs: list[str] = []
        for c in code_cells:
            for o in c.get("outputs", []):
                if o.get("output_type") == "stream":
                    txt = "".join(o.get("text", [])) if isinstance(o.get("text"), list) else str(o.get("text", ""))
                    cleaned = " ".join(txt.split())
                    if cleaned:
                        outputs.append(cleaned[:220])
        results.append({
            "filename": path.name,
            "title": title,
            "cell_count": len(cells),
            "code_cells": len(code_cells),
            "markdown_cells": len(md_cells),
            "executed_outputs": len(outputs),
            "output_preview": outputs[:3],
            "status": "executed_baseline" if outputs else "not_executed",
            "note": "Baseline notebook with saved outputs; see notebook file for synthetic/fixture scope.",
        })
    return results
