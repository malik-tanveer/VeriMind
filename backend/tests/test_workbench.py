"""Tests for VeriMind Research Intelligence Workbench backend endpoints."""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.core import config, database


def _client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "wb_test.db"
    database.reconfigure_database(f"sqlite:///{db_file.as_posix()}")
    database.init_db()
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    monkeypatch.setenv("DERIVED_DIR", str(tmp_path / "derived"))
    config.get_settings.cache_clear()
    import app.main as main_mod
    main_mod.settings = config.get_settings()
    return TestClient(main_mod.app)


def test_data_lab_preview_clean_export_and_ml(tmp_path: Path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    ws = client.post("/api/workspaces", json={"name": "Data Workbench"})
    assert ws.status_code == 201
    wid = ws.json()["id"]

    csv_bytes = (
        "age,income,segment\n"
        "25,40000,low\n"
        "25,40000,low\n"
        "32,,mid\n"
        "40,80000,high\n"
        "45,92000,high\n"
        "28,45000,low\n"
        "35,62000,mid\n"
        "50,110000,high\n"
        "31,51000,mid\n"
        "42,85000,high\n"
    ).encode("utf-8")
    up = client.post(
        f"/api/workspaces/{wid}/documents",
        files={"file": ("customers.csv", csv_bytes, "text/csv")},
    )
    assert up.status_code == 200
    did = up.json()["document_id"]

    prev = client.get(f"/api/workspaces/{wid}/datasets/{did}/preview")
    assert prev.status_code == 200
    pdata = prev.json()
    assert pdata["rows"] == 10
    assert pdata["duplicates"] == 1
    assert pdata["total_missing"] == 1
    assert 0 <= pdata["quality_score"] <= 100

    # Clean duplicates
    c1 = client.post(
        f"/api/workspaces/{wid}/datasets/{did}/clean",
        json={"operation": "drop_duplicates", "params": {}},
    )
    assert c1.status_code == 200
    assert c1.json()["version"]["version_num"] == 1
    assert c1.json()["preview"]["rows"] == 9

    # Fill missing median
    c2 = client.post(
        f"/api/workspaces/{wid}/datasets/{did}/clean",
        json={"operation": "fill_missing", "params": {"strategy": "median", "columns": ["income"]}},
    )
    assert c2.status_code == 200
    assert c2.json()["preview"]["total_missing"] == 0

    hist = client.get(f"/api/workspaces/{wid}/datasets/{did}/history")
    assert hist.status_code == 200
    assert len(hist.json()["versions"]) == 2
    assert len(hist.json()["steps"]) == 2

    exp = client.get(f"/api/workspaces/{wid}/datasets/{did}/export")
    assert exp.status_code == 200
    assert "text/csv" in exp.headers["content-type"]

    # Train real scikit-learn classification pipeline
    ml = client.post(
        f"/api/workspaces/{wid}/datasets/{did}/train",
        json={
            "task_type": "classification",
            "algorithm": "logistic_regression",
            "target_col": "segment",
            "feature_cols": ["age", "income"],
            "test_size": 0.3,
        },
    )
    assert ml.status_code == 200
    assert "accuracy" in ml.json()["metrics"]

    # Train clustering pipeline
    cl = client.post(
        f"/api/workspaces/{wid}/datasets/{did}/train",
        json={
            "task_type": "clustering",
            "algorithm": "kmeans",
            "feature_cols": ["age", "income"],
            "n_clusters": 2,
        },
    )
    assert cl.status_code == 200
    assert len(cl.json()["metrics"]["points_2d"]) == 9

    runs = client.get(f"/api/workspaces/{wid}/datasets/{did}/ml-runs")
    assert runs.status_code == 200
    assert len(runs.json()) == 2

    # File streaming endpoint works safely
    fres = client.get(f"/api/workspaces/{wid}/documents/{did}/file")
    assert fres.status_code == 200

    # Report summary reflects real persisted counts
    rep = client.get(f"/api/workspaces/{wid}/reports/summary")
    assert rep.status_code == 200
    assert rep.json()["totals"]["documents"] == 1
    assert rep.json()["totals"]["cleaning_steps"] == 2
    assert rep.json()["totals"]["ml_runs"] == 2

    config.get_settings.cache_clear()


def test_nlp_heuristics_and_research_catalog(tmp_path: Path, monkeypatch):
    client = _client(tmp_path, monkeypatch)

    kw = client.post(
        "/api/nlp/keywords",
        json={"text": "VeriMind verifies evidence citations across multiple research documents and verifies claims.", "top_k": 5},
    )
    assert kw.status_code == 200
    assert kw.json()["method"] == "statistical_frequency"
    assert len(kw.json()["keywords"]) > 0

    ner = client.post(
        "/api/nlp/regex-ner",
        json={"claim": "Malik Tanveer reported 12.5% growth at $1,200 on 2026-12-01."},
    )
    assert ner.status_code == 200
    assert ner.json()["method"] == "regex_heuristic"
    labels = {e["label"] for e in ner.json()["entities"]}
    assert "PERCENT" in labels and "DATE" in labels

    papers = client.get("/api/research/papers")
    assert papers.status_code == 200
    assert papers.json()["paper_count"] >= 30

    nbs = client.get("/api/notebooks")
    assert nbs.status_code == 200
    assert len(nbs.json()["notebooks"]) == 12

    config.get_settings.cache_clear()
