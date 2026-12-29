"""Automated tests covering Stage 3 persistence, security, verification, LLM router, and ChromaDB."""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.core import config, database
from app.services.llm_provider import generate_grounded_answer, get_provider_status
from app.services.vector_store import ChromaVectorStore, PineconeVectorStore, VectorRecord
from app.services.verify import verify


def _fresh_client(tmp_path: Path):
    db_file = tmp_path / "test_verimind.db"
    database.reconfigure_database(f"sqlite:///{db_file.as_posix()}")
    database.init_db()
    import app.main as main_mod
    return TestClient(main_mod.app), db_file


def test_sqlite_persistence_and_no_path_leak(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    config.get_settings.cache_clear()
    import app.main as main_mod
    main_mod.settings = config.get_settings()

    client, db_file = _fresh_client(tmp_path)
    ws = client.post("/api/workspaces", json={"name": "Persistent Lab", "description": "FYP"})
    assert ws.status_code == 201
    wid = ws.json()["id"]

    up = client.post(
        f"/api/workspaces/{wid}/documents",
        files={"file": ("sales.csv", b"month,revenue\nJanuary,1200\nFebruary,1350\n", "text/csv")},
    )
    assert up.status_code == 200
    did = up.json()["document_id"]

    # Ensure workspace listing & doc listing NEVER leak server storage_path or raw full text
    ws_list = client.get("/api/workspaces").json()
    assert ws_list[0]["document_count"] == 1
    assert "documents" not in ws_list[0]
    assert "storage_path" not in str(ws_list)

    doc_list = client.get(f"/api/workspaces/{wid}/documents").json()
    assert len(doc_list) == 1
    assert "storage_path" not in doc_list[0]
    assert "path" not in doc_list[0]

    # Simulate restart by creating a new TestClient bound to same SQLite file
    client2 = TestClient(main_mod.app)
    assert any(w["id"] == wid for w in client2.get("/api/workspaces").json())
    assert len(client2.get(f"/api/workspaces/{wid}/documents").json()) == 1
    assert client2.get(f"/api/workspaces/{wid}/profile/{did}").json()["rows"] == 2
    assert db_file.exists()

    # Delete document cleanly
    assert client2.delete(f"/api/workspaces/{wid}/documents/{did}").status_code == 200
    assert client2.get(f"/api/workspaces/{wid}/documents").json() == []

    # Check live system status exposes NO secrets
    status = client2.get("/api/system/status").json()
    assert status["database"]["status"] == "ok"
    assert "api_key" not in str(status).lower()

    config.get_settings.cache_clear()


def test_upload_magic_byte_rejection(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    config.get_settings.cache_clear()
    import app.main as main_mod
    main_mod.settings = config.get_settings()

    client, _ = _fresh_client(tmp_path)
    wid = client.post("/api/workspaces", json={"name": "Security"}).json()["id"]

    # Fake PDF with invalid magic bytes must be rejected
    bad_pdf = client.post(
        f"/api/workspaces/{wid}/documents",
        files={"file": ("fake.pdf", b"NOT_A_REAL_PDF", "application/pdf")},
    )
    assert bad_pdf.status_code == 415

    # Empty file rejected
    empty_txt = client.post(
        f"/api/workspaces/{wid}/documents",
        files={"file": ("empty.txt", b"", "text/plain")},
    )
    assert empty_txt.status_code == 415

    # Binary bytes disguised as .txt rejected
    bin_txt = client.post(
        f"/api/workspaces/{wid}/documents",
        files={"file": ("sneaky.txt", b"hello\x00world", "text/plain")},
    )
    assert bin_txt.status_code == 415
    config.get_settings.cache_clear()


def test_unified_verifier_conflict_and_multi_number():
    # Genuine cross-source conflict
    res_conflict = verify(
        "January revenue was 1200 dollars",
        [
            {"source": "report.pdf", "page": 2, "text": "January revenue was 1200 dollars."},
            {"source": "ledger.csv", "row": 3, "text": "January revenue was 1250 dollars."},
        ],
    )
    assert res_conflict["status"] == "CONFLICT DETECTED"
    assert len(res_conflict["conflicts"]) >= 1

    # Partial multi-number mention should NOT trigger false CONFLICT DETECTED
    res_partial = verify(
        "Revenue was 120 in Jan and 140 in Feb",
        [{"source": "memo.txt", "paragraph": 1, "text": "Revenue was 120 in Jan."}],
    )
    assert res_partial["status"] == "NEEDS REVIEW"

    # Corroborated across two sources
    res_corr = verify(
        "January revenue was 1200 dollars",
        [
            {"source": "report.pdf", "page": 2, "text": "January revenue was 1200 dollars."},
            {"source": "ledger.csv", "row": 3, "text": "January revenue was 1200 dollars."},
        ],
    )
    assert res_corr["status"] == "CORROBORATED CANDIDATE"


def test_llm_provider_priority_and_fallback(monkeypatch):
    import app.services.llm_provider as lp

    calls: list[str] = []

    def fail_groq(prompt, sys, max_t):
        calls.append("groq")
        raise RuntimeError("rate limit")

    def ok_gemini(prompt, sys, max_t):
        calls.append("gemini")
        return "Grounded Gemini answer [Source: doc.pdf, p.1]", "gemini-2.0-flash"

    monkeypatch.setattr(lp, "_call_groq", fail_groq)
    monkeypatch.setattr(lp, "_call_gemini", ok_gemini)
    # Force flags so test is independent of local .env
    orig = lp.get_settings
    class FakeSettings:
        groq_model = "llama-3.3-70b-versatile"
        gemini_model = "gemini-2.0-flash"
        openai_model = "gpt-4o-mini"
        def provider_flags(self):
            return {"groq_configured": True, "gemini_configured": True, "openai_configured": True}
    monkeypatch.setattr(lp, "get_settings", lambda: FakeSettings())

    res = generate_grounded_answer("Q?", "extractive text")
    assert calls == ["groq", "gemini"]
    assert res.provider == "gemini"
    assert res.fallback_used is True
    assert len(res.errors) == 1

    # Extractive fallback when allow_remote=False
    ext = generate_grounded_answer("Q?", "extractive text", allow_remote=False)
    assert ext.provider == "extractive"
    assert ext.text == "extractive text"

    status = get_provider_status()
    assert [p["name"] for p in status["priority_order"]] == ["groq", "gemini", "openai", "extractive"]
    monkeypatch.setattr(lp, "get_settings", orig)


def test_chroma_vector_store_and_pinecone_adapter_offline(tmp_path: Path):
    store = ChromaVectorStore(persist_dir=tmp_path / "chroma", collection_name="test_col")
    assert store.health()["status"] == "ok"

    # Provide explicit dummy unit vectors so test stays 100% offline with zero model downloads
    records = [
        VectorRecord(id="c1", text="January revenue was 1200", metadata={"document_id": "d1", "page": 1}, embedding=[1.0, 0.0, 0.0]),
        VectorRecord(id="c2", text="February cost was 800", metadata={"document_id": "d1", "page": 2}, embedding=[0.0, 1.0, 0.0]),
    ]
    assert store.upsert("ws-a", records) == 2
    assert store.count("ws-a") == 2
    assert store.count("ws-b") == 0

    # Strict workspace isolation
    hits_a = store.query("ws-a", query_embedding=[0.99, 0.01, 0.0], top_k=1)
    assert len(hits_a) == 1 and hits_a[0]["id"] == "c1"
    hits_b = store.query("ws-b", query_embedding=[0.99, 0.01, 0.0], top_k=1)
    assert hits_b == []

    # Delete document cleanly
    assert store.delete_document("ws-a", "d1") == 2
    assert store.count("ws-a") == 0

    # Pinecone adapter reports unconfigured cleanly without crashing
    pc = PineconeVectorStore(api_key="", index_name="verimind")
    assert pc.health()["status"] == "unconfigured"
