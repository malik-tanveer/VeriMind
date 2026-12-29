"""Document ingestion & extraction pipeline with page/sheet/row provenance.

Supports: PDF (native + scanned detection), TXT, CSV, XLSX, XLS (xlrd), DOCX (python-docx), PNG/JPG/JPEG.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

from app.services.research import chunk_text, clean_text


def _extract_pdf(path: Path, filename: str) -> tuple[str, list[dict[str, Any]], dict[str, Any]]:
    try:
        import fitz
    except ImportError as exc:
        raise RuntimeError("PDF processing requires PyMuPDF; install backend requirements.") from exc

    out: list[str] = []
    refs: list[dict[str, Any]] = []
    tables_found = 0
    low_text_pages = 0

    with fitz.open(path) as doc:
        page_count = len(doc)
        pdf_meta = {k: str(v) for k, v in (doc.metadata or {}).items() if v}
        for i, page in enumerate(doc):
            text = page.get_text("text").strip()
            if len(text) < 25:
                low_text_pages += 1
            if text:
                out.append(text)
                refs.append({
                    "source": filename,
                    "page": i + 1,
                    "content_type": "text",
                    "text": text,
                })
            # Extract structured tables when PyMuPDF finds them
            try:
                finder = page.find_tables()
                for t_idx, tbl in enumerate(getattr(finder, "tables", []) or []):
                    rows = tbl.extract()
                    if not rows:
                        continue
                    tables_found += 1
                    header = [clean_text(str(c or "")) for c in rows[0]]
                    table_lines = [" | ".join(header)]
                    for row in rows[1:]:
                        table_lines.append(" | ".join(clean_text(str(c or "")) for c in row))
                    table_text = "\n".join(line for line in table_lines if line.strip(" |"))
                    if table_text:
                        refs.append({
                            "source": filename,
                            "page": i + 1,
                            "section": f"Table {t_idx + 1}",
                            "content_type": "table",
                            "text": table_text,
                        })
            except Exception:
                pass

    meta = {
        "doc_type": "pdf_scanned_candidate" if (page_count > 0 and low_text_pages == page_count) else "pdf",
        "page_count": page_count,
        "low_text_pages": low_text_pages,
        "tables_extracted": tables_found,
        "ocr_used": False,
        "pdf_metadata": pdf_meta,
    }
    return "\n".join(out), refs, meta


def _extract_docx(path: Path, filename: str) -> tuple[str, list[dict[str, Any]], dict[str, Any]]:
    try:
        from docx import Document as DocxDocument
    except ImportError as exc:
        raise RuntimeError("DOCX processing requires python-docx; install backend requirements.") from exc

    doc = DocxDocument(str(path))
    refs: list[dict[str, Any]] = []
    out: list[str] = []
    current_section = "Body"
    para_num = 0
    for para in doc.paragraphs:
        txt = para.text.strip()
        if not txt:
            continue
        para_num += 1
        style_name = (para.style.name or "") if para.style else ""
        if style_name.lower().startswith("heading"):
            current_section = txt[:120]
        out.append(txt)
        refs.append({
            "source": filename,
            "page": None,
            "section": current_section,
            "paragraph": para_num,
            "content_type": "text",
            "text": txt,
        })
    for t_idx, table in enumerate(doc.tables):
        lines = []
        for row in table.rows:
            lines.append(" | ".join(clean_text(cell.text) for cell in row.cells))
        t_text = "\n".join(line for line in lines if line.strip(" |"))
        if t_text:
            out.append(t_text)
            refs.append({
                "source": filename,
                "section": f"Table {t_idx + 1}",
                "content_type": "table",
                "text": t_text,
            })
    return "\n".join(out), refs, {
        "doc_type": "docx",
        "page_count": None,
        "tables_extracted": len(doc.tables),
        "ocr_used": False,
    }


def _extract_spreadsheet(path: Path, filename: str, ext: str) -> tuple[str, list[dict[str, Any]], dict[str, Any]]:
    if ext == ".csv":
        sheets = {"CSV": pd.read_csv(path)}
    elif ext == ".xlsx":
        sheets = pd.read_excel(path, sheet_name=None, engine="openpyxl")
    elif ext == ".xls":
        try:
            sheets = pd.read_excel(path, sheet_name=None, engine="xlrd")
        except ImportError as exc:
            raise RuntimeError("XLS processing requires xlrd; install backend requirements.") from exc
    else:
        raise ValueError(f"Unsupported spreadsheet extension: {ext}")

    out: list[str] = []
    refs: list[dict[str, Any]] = []
    total_rows = 0
    max_indexed_rows_per_sheet = 500  # keep RAG index fast; full dataset remains intact on disk for analytics
    for name, df in sheets.items():
        cols = [str(c) for c in df.columns]
        total_rows += len(df)
        subset = df.head(max_indexed_rows_per_sheet)
        records = subset.to_dict(orient="records")
        for idx, row_dict in enumerate(records):
            parts = [f"{k}: {v}" for k, v in row_dict.items() if pd.notna(v)]
            if not parts:
                continue
            text = " | ".join(parts)
            out.append(text)
            refs.append({
                "source": filename,
                "sheet": str(name),
                "row": idx + 2,
                "row_start": idx + 2,
                "row_end": idx + 2,
                "columns": cols,
                "content_type": "table",
                "text": text,
            })
    return "\n".join(out), refs, {
        "doc_type": "spreadsheet",
        "page_count": len(sheets),
        "sheets": list(sheets.keys()),
        "total_rows": int(total_rows),
        "indexed_rows": len(refs),
        "truncated_for_index": total_rows > len(refs),
        "ocr_used": False,
    }


def extract_document(path: Path, filename: str) -> tuple[str, list[dict[str, Any]], dict[str, Any]]:
    """Extended extraction returning (full_text, references, metadata)."""
    ext = path.suffix.lower()
    if ext == ".pdf":
        return _extract_pdf(path, filename)
    if ext == ".docx":
        return _extract_docx(path, filename)
    if ext == ".txt":
        text = path.read_text(encoding="utf-8", errors="replace")
        refs = [
            {"source": filename, "paragraph": i + 1, "content_type": "text", "text": line.strip()}
            for i, line in enumerate(text.splitlines())
            if line.strip()
        ]
        return text, refs, {"doc_type": "text", "page_count": None, "ocr_used": False}
    if ext in {".csv", ".xlsx", ".xls"}:
        return _extract_spreadsheet(path, filename, ext)
    if ext in {".png", ".jpg", ".jpeg"}:
        from app.services.vision import ocr_image
        text, refs = ocr_image(path, filename)
        return text, refs, {"doc_type": "image", "page_count": 1, "ocr_used": True}
    raise ValueError("Unsupported file type")


def extract_text(path: Path, filename: str):
    """Backwards-compatible wrapper returning (full_text, references)."""
    text, refs, _ = extract_document(path, filename)
    return text, refs


def build_chunks_from_refs(
    refs: list[dict[str, Any]],
    *,
    chunk_size: int = 180,
    overlap: int = 35,
) -> list[dict[str, Any]]:
    """Split extracted references into overlapping provenance-preserving chunks."""
    chunks: list[dict[str, Any]] = []
    idx = 0
    for ref in refs:
        text = str(ref.get("text", "")).strip()
        if not text:
            continue
        content_type = str(ref.get("content_type", "text"))
        # Preserve spreadsheet/table rows cleanly without breaking short rows
        if content_type == "table" or len(text.split()) <= chunk_size:
            chunks.append({
                "chunk_index": idx,
                "text": text,
                "page": ref.get("page"),
                "sheet": ref.get("sheet"),
                "row_start": ref.get("row_start") or ref.get("row"),
                "row_end": ref.get("row_end") or ref.get("row"),
                "section": ref.get("section"),
                "content_type": content_type,
                "ocr_confidence": ref.get("extraction_confidence"),
            })
            idx += 1
        else:
            for part in chunk_text(text, size=chunk_size, overlap=overlap):
                if not part:
                    continue
                chunks.append({
                    "chunk_index": idx,
                    "text": part,
                    "page": ref.get("page"),
                    "sheet": ref.get("sheet"),
                    "row_start": ref.get("row_start") or ref.get("row"),
                    "row_end": ref.get("row_end") or ref.get("row"),
                    "section": ref.get("section"),
                    "content_type": content_type,
                    "ocr_confidence": ref.get("extraction_confidence"),
                })
                idx += 1
    return chunks
