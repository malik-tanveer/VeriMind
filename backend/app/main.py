"""VeriMind API — Persistent, evidence-first document intelligence & data verification backend."""
from __future__ import annotations

import importlib.util
import json
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import check_db_health, get_db, init_db
from app.core.logging import logger, record_activity
from app.core.models import ActivityLog, Chunk, Document, QueryLog, Workspace
from app.core.security import build_safe_storage_path, safe_error_detail, validate_upload
from app.services.llm_provider import generate_grounded_answer, get_provider_status
from app.services.models import entities, semantic_retrieve, sentiment
from app.services.process import build_chunks_from_refs, extract_document
from app.services.research import profile_frame, retrieve
from app.services.vector_store import get_vector_store
from app.services.verify import verify as unified_verify

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    settings.derived_path.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Evidence-first multi-modal document intelligence and data verification platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------
class WorkspaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)


class QuestionIn(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    semantic: bool = False
    top_k: int = Field(default=5, ge=1, le=20)
    synthesize: bool = False
    provider: str | None = None


class ClaimIn(BaseModel):
    claim: str = Field(min_length=2, max_length=2000)


class TextIn(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=100)


# ---------------------------------------------------------------------------
# Helpers & Safe Serializers (never leak filesystem paths or full raw text)
# ---------------------------------------------------------------------------
def _get_workspace_or_404(db: Session, workspace_id: str) -> Workspace:
    ws = db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    return ws


def _serialize_workspace(db: Session, ws: Workspace) -> dict[str, Any]:
    doc_count = db.scalar(select(func.count(Document.id)).where(Document.workspace_id == ws.id)) or 0
    chunk_count = db.scalar(select(func.count(Chunk.id)).where(Chunk.workspace_id == ws.id)) or 0
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
        "document_count": int(doc_count),
        "chunk_count": int(chunk_count),
        "created_at": ws.created_at.isoformat() if ws.created_at else None,
    }


def _serialize_document(doc: Document, include_chunks: bool = False) -> dict[str, Any]:
    meta = {}
    try:
        meta = json.loads(doc.metadata_json or "{}")
    except json.JSONDecodeError:
        meta = {}
    payload: dict[str, Any] = {
        "id": doc.id,
        "document_id": doc.id,
        "workspace_id": doc.workspace_id,
        "filename": doc.filename,
        "file_ext": doc.file_ext,
        "mime_type": doc.mime_type,
        "file_size": doc.file_size,
        "doc_type": doc.doc_type,
        "status": doc.status,
        "page_count": doc.page_count,
        "characters": doc.char_count,
        "chunk_count": doc.chunk_count,
        "evidence_count": doc.chunk_count,
        "ocr_used": doc.ocr_used,
        "metadata": meta,
        "error_message": doc.error_message,
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
    }
    if include_chunks:
        payload["evidence"] = [_serialize_chunk(c, doc.filename) for c in doc.chunks]
    return payload


def _serialize_chunk(c: Chunk, filename: str) -> dict[str, Any]:
    rec: dict[str, Any] = {
        "id": c.id,
        "document_id": c.document_id,
        "filename": filename,
        "source": filename,
        "chunk_index": c.chunk_index,
        "text": c.text,
        "content_type": c.content_type,
    }
    if c.page is not None:
        rec["page"] = c.page
    if c.sheet:
        rec["sheet"] = c.sheet
    if c.row_start is not None:
        rec["row"] = c.row_start
        rec["row_start"] = c.row_start
    if c.row_end is not None:
        rec["row_end"] = c.row_end
    if c.section:
        rec["section"] = c.section
    if c.ocr_confidence is not None:
        rec["extraction_confidence"] = c.ocr_confidence
    return rec


def _workspace_records(db: Session, workspace_id: str) -> list[dict[str, Any]]:
    rows = db.execute(
        select(Chunk, Document.filename)
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.workspace_id == workspace_id)
        .order_by(Chunk.document_id, Chunk.chunk_index)
    ).all()
    return [_serialize_chunk(chunk, filename) for chunk, filename in rows]


def _format_context_for_llm(hits: list[dict[str, Any]]) -> str:
    blocks = []
    for idx, h in enumerate(hits, 1):
        loc_parts = [str(h.get("filename") or h.get("source") or "unknown")]
        if h.get("page") is not None:
            loc_parts.append(f"p.{h['page']}")
        if h.get("sheet"):
            loc_parts.append(str(h["sheet"]))
        if h.get("row") is not None:
            loc_parts.append(f"row {h['row']}")
        blocks.append(f"[{idx}] ({', '.join(loc_parts)})\n{h.get('text', '')}")
    return "\n\n".join(blocks)


# ---------------------------------------------------------------------------
# Health, System Status & Activity
# ---------------------------------------------------------------------------
@app.get("/health")
def health(db: Session = Depends(get_db)):
    ws_count = db.scalar(select(func.count(Workspace.id))) or 0
    doc_count = db.scalar(select(func.count(Document.id))) or 0
    db_info = check_db_health()
    return {
        "status": "ok" if db_info["status"] == "ok" else "degraded",
        "mode": "local_persistent",
        "version": settings.app_version,
        "workspace_count": int(ws_count),
        "document_count": int(doc_count),
        "database": db_info,
    }


@app.get("/api/system/status")
def system_status(db: Session = Depends(get_db)):
    ws_count = db.scalar(select(func.count(Workspace.id))) or 0
    doc_count = db.scalar(select(func.count(Document.id))) or 0
    chunk_count = db.scalar(select(func.count(Chunk.id))) or 0
    query_count = db.scalar(select(func.count(QueryLog.id))) or 0
    vdb_health = get_vector_store().health()
    flags = settings.provider_flags()
    return {
        "api": {"status": "ok", "version": settings.app_version},
        "database": check_db_health(),
        "vector_store": vdb_health,
        "pinecone_adapter": {
            "configured": flags["pinecone_configured"],
            "sdk_installed": importlib.util.find_spec("pinecone") is not None,
            "active": settings.vector_db_provider.lower() == "pinecone" and flags["pinecone_configured"],
        },
        "embeddings": {
            "model": settings.verimind_embed_model,
            "package_installed": importlib.util.find_spec("sentence_transformers") is not None,
        },
        "llm_providers": get_provider_status(),
        "document_pipeline": {
            "pymupdf": importlib.util.find_spec("fitz") is not None,
            "python_docx": importlib.util.find_spec("docx") is not None,
            "xlrd": importlib.util.find_spec("xlrd") is not None,
            "openpyxl": importlib.util.find_spec("openpyxl") is not None,
            "pytesseract": importlib.util.find_spec("pytesseract") is not None,
        },
        "nlp_packages": {
            "transformers": importlib.util.find_spec("transformers") is not None,
            "spacy": importlib.util.find_spec("spacy") is not None,
        },
        "security": {
            "secret_key_configured": flags["secret_key_configured"],
            "max_upload_mb": settings.max_upload_bytes // (1024 * 1024),
        },
        "counts": {
            "workspaces": int(ws_count),
            "documents": int(doc_count),
            "chunks": int(chunk_count),
            "queries": int(query_count),
        },
    }


@app.get("/api/system/activity")
def system_activity(workspace_id: str | None = None, limit: int = 50, db: Session = Depends(get_db)):
    stmt = select(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(min(max(1, limit), 200))
    if workspace_id:
        stmt = stmt.where(ActivityLog.workspace_id == workspace_id)
    rows = db.scalars(stmt).all()
    return [
        {
            "id": r.id,
            "workspace_id": r.workspace_id,
            "event_type": r.event_type,
            "entity_type": r.entity_type,
            "entity_id": r.entity_id,
            "message": r.message,
            "level": r.level,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Workspaces (persistent SQLite, zero raw document/path leaks)
# ---------------------------------------------------------------------------
@app.post("/api/workspaces", status_code=201)
def create_workspace(data: WorkspaceIn, db: Session = Depends(get_db)):
    ws = Workspace(name=data.name.strip(), description=data.description.strip())
    db.add(ws)
    db.commit()
    db.refresh(ws)
    record_activity(
        db,
        event_type="workspace_created",
        workspace_id=ws.id,
        entity_type="workspace",
        entity_id=ws.id,
        message=f"Created workspace '{ws.name}'",
    )
    return _serialize_workspace(db, ws)


@app.get("/api/workspaces")
def list_workspaces(db: Session = Depends(get_db)):
    spaces = db.scalars(select(Workspace).order_by(Workspace.created_at.desc())).all()
    return [_serialize_workspace(db, ws) for ws in spaces]


@app.delete("/api/workspaces/{workspace_id}")
def delete_workspace(workspace_id: str, db: Session = Depends(get_db)):
    ws = _get_workspace_or_404(db, workspace_id)
    vdb = get_vector_store()
    for doc in ws.documents:
        try:
            Path(doc.storage_path).unlink(missing_ok=True)
        except OSError:
            pass
        try:
            vdb.delete_document(workspace_id, doc.id)
        except Exception:
            pass
    name = ws.name
    db.delete(ws)
    db.commit()
    record_activity(db, event_type="workspace_deleted", entity_type="workspace", entity_id=workspace_id, message=f"Deleted workspace '{name}'")
    return {"deleted": True, "workspace_id": workspace_id}


# ---------------------------------------------------------------------------
# Documents (validated upload, threadpool extraction, chunk persistence)
# ---------------------------------------------------------------------------
@app.post("/api/workspaces/{workspace_id}/documents")
async def upload(workspace_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    raw = await file.read(settings.max_upload_bytes + 1)
    try:
        safe_name, ext = validate_upload(file.filename, raw, settings.max_upload_bytes)
    except ValueError as exc:
        msg = str(exc)
        status_code = 413 if "limit" in msg.lower() else 415
        raise HTTPException(status_code=status_code, detail=msg) from exc

    try:
        doc_id, dest = build_safe_storage_path(settings.upload_path, workspace_id, ext)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=safe_error_detail(exc)) from exc

    dest.write_bytes(raw)
    try:
        text, refs, doc_meta = await run_in_threadpool(extract_document, dest, safe_name)
        chunk_dicts = build_chunks_from_refs(
            refs,
            chunk_size=settings.chunk_size_words,
            overlap=settings.chunk_overlap_words,
        )
    except Exception as exc:
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail=safe_error_detail(exc, "Document extraction failed.")) from exc

    doc = Document(
        id=doc_id,
        workspace_id=workspace_id,
        filename=safe_name,
        file_ext=ext,
        mime_type=file.content_type or "application/octet-stream",
        file_size=len(raw),
        storage_path=str(dest),
        doc_type=str(doc_meta.get("doc_type", "unknown")),
        status="ready",
        page_count=doc_meta.get("page_count"),
        char_count=len(text),
        chunk_count=len(chunk_dicts),
        ocr_used=bool(doc_meta.get("ocr_used", False)),
        metadata_json=json.dumps(doc_meta),
    )
    db.add(doc)
    chunk_rows = []
    for cd in chunk_dicts:
        chunk_rows.append(
            Chunk(
                document_id=doc_id,
                workspace_id=workspace_id,
                chunk_index=cd["chunk_index"],
                text=cd["text"],
                page=cd.get("page"),
                sheet=cd.get("sheet"),
                row_start=cd.get("row_start"),
                row_end=cd.get("row_end"),
                section=cd.get("section"),
                content_type=cd.get("content_type", "text"),
                ocr_confidence=cd.get("ocr_confidence"),
            )
        )
    db.add_all(chunk_rows)
    db.commit()
    db.refresh(doc)

    record_activity(
        db,
        event_type="document_uploaded",
        workspace_id=workspace_id,
        entity_type="document",
        entity_id=doc.id,
        message=f"Uploaded '{safe_name}' ({len(chunk_rows)} chunks)",
    )
    return {
        "document_id": doc.id,
        "filename": doc.filename,
        "doc_type": doc.doc_type,
        "file_size": doc.file_size,
        "characters": doc.char_count,
        "evidence_count": len(chunk_rows),
        "chunk_count": len(chunk_rows),
        "metadata": doc_meta,
        "evidence": [_serialize_chunk(c, doc.filename) for c in chunk_rows],
    }


@app.get("/api/workspaces/{workspace_id}/documents")
def list_documents(workspace_id: str, db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    docs = db.scalars(
        select(Document).where(Document.workspace_id == workspace_id).order_by(Document.created_at.desc())
    ).all()
    return [_serialize_document(d, include_chunks=False) for d in docs]


@app.get("/api/workspaces/{workspace_id}/documents/{document_id}")
def get_document_detail(workspace_id: str, document_id: str, db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    doc = db.scalar(select(Document).where(Document.id == document_id, Document.workspace_id == workspace_id))
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return _serialize_document(doc, include_chunks=True)


@app.delete("/api/workspaces/{workspace_id}/documents/{document_id}")
def delete_document(workspace_id: str, document_id: str, db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    doc = db.scalar(select(Document).where(Document.id == document_id, Document.workspace_id == workspace_id))
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    try:
        Path(doc.storage_path).unlink(missing_ok=True)
    except OSError:
        pass
    try:
        get_vector_store().delete_document(workspace_id, document_id)
    except Exception as exc:
        logger.warning("Vector delete warning for %s: %s", document_id, type(exc).__name__)
    filename = doc.filename
    db.delete(doc)
    db.commit()
    record_activity(
        db,
        event_type="document_deleted",
        workspace_id=workspace_id,
        entity_type="document",
        entity_id=document_id,
        message=f"Deleted '{filename}'",
    )
    return {"deleted": True, "document_id": document_id}


# ---------------------------------------------------------------------------
# Ask & Verify (Evidence-First)
# ---------------------------------------------------------------------------
@app.post("/api/workspaces/{workspace_id}/ask")
def ask(workspace_id: str, data: QuestionIn, db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    t0 = time.perf_counter()
    records = _workspace_records(db, workspace_id)
    try:
        hits = (
            semantic_retrieve(data.question, records, data.top_k)
            if data.semantic
            else retrieve(data.question, records, data.top_k)
        )
    except (ImportError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail=safe_error_detail(exc)) from exc

    method = "sentence-transformer cosine" if data.semantic else "sparse lexical cosine baseline"
    if not hits:
        answer_text = "Not Found in Uploaded Sources."
        provider_used = "extractive"
        fallback_used = False
        provider_errors: list[str] = []
    elif data.synthesize:
        extractive = "Evidence candidates found. Review the cited source passages."
        prompt = f"Question: {data.question}\n\nSources:\n{_format_context_for_llm(hits)}"
        llm_res = generate_grounded_answer(
            prompt,
            extractive,
            preferred_provider=data.provider,
        )
        answer_text = llm_res.text
        provider_used = llm_res.provider
        fallback_used = llm_res.fallback_used
        provider_errors = llm_res.errors
    else:
        answer_text = "Evidence candidates found. Review the cited source passages."
        provider_used = "extractive"
        fallback_used = False
        provider_errors = []

    latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    db.add(
        QueryLog(
            workspace_id=workspace_id,
            mode="ask",
            query_text=data.question,
            method=method,
            provider=provider_used,
            hit_count=len(hits),
            status="found" if hits else "not_found",
            latency_ms=latency_ms,
        )
    )
    db.commit()
    return {
        "answer": answer_text,
        "found": bool(hits),
        "evidence": hits,
        "method": method,
        "provider": provider_used,
        "fallback_used": fallback_used,
        "provider_errors": provider_errors,
        "latency_ms": latency_ms,
    }


@app.post("/api/workspaces/{workspace_id}/verify")
def verify_endpoint(workspace_id: str, data: ClaimIn, db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    t0 = time.perf_counter()
    records = _workspace_records(db, workspace_id)
    result = unified_verify(data.claim, records)
    latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    db.add(
        QueryLog(
            workspace_id=workspace_id,
            mode="verify",
            query_text=data.claim,
            method=result["method"],
            provider="unified_verifier",
            hit_count=len(result["evidence"]),
            status=result["status"],
            latency_ms=latency_ms,
        )
    )
    db.commit()
    result["latency_ms"] = latency_ms
    return result


# ---------------------------------------------------------------------------
# Basic Dataset Profiling (kept compatible; Stage 7 expands into Data Engine)
# ---------------------------------------------------------------------------
@app.get("/api/workspaces/{workspace_id}/profile/{document_id}")
def profile(workspace_id: str, document_id: str, db: Session = Depends(get_db)):
    _get_workspace_or_404(db, workspace_id)
    doc = db.scalar(select(Document).where(Document.id == document_id, Document.workspace_id == workspace_id))
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    path = Path(doc.storage_path)
    if path.suffix.lower() == ".csv":
        frame = pd.read_csv(path)
    elif path.suffix.lower() == ".xlsx":
        frame = pd.read_excel(path, engine="openpyxl")
    elif path.suffix.lower() == ".xls":
        try:
            frame = pd.read_excel(path, engine="xlrd")
        except ImportError as exc:
            raise HTTPException(status_code=503, detail="XLS profiling requires xlrd.") from exc
    else:
        raise HTTPException(status_code=415, detail="Profiling is supported for CSV, XLSX, and XLS")
    return profile_frame(frame)


# ---------------------------------------------------------------------------
# Optional NLP Endpoints (kept compatible; Stage 9 expands into NLP Lab)
# ---------------------------------------------------------------------------
@app.post("/api/sentiment")
def analyze_sentiment(data: TextIn):
    try:
        return {"model": settings.verimind_sentiment_model, "results": sentiment(data.texts)}
    except (ImportError, RuntimeError, OSError) as exc:
        raise HTTPException(status_code=503, detail=f"Sentiment model unavailable: {safe_error_detail(exc)}") from exc


@app.post("/api/ner")
def analyze_ner(data: ClaimIn):
    try:
        return {"entities": entities(data.claim)}
    except (ImportError, RuntimeError, OSError) as exc:
        raise HTTPException(status_code=503, detail=safe_error_detail(exc)) from exc
