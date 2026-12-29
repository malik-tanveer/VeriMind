from pathlib import Path
from fastapi.testclient import TestClient

from app.core import config, database
from app.main import app


def _reset_app(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "api_test.db"
    database.reconfigure_database(f"sqlite:///{db_file.as_posix()}")
    database.init_db()
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    config.get_settings.cache_clear()
    import app.main as main_mod
    main_mod.settings = config.get_settings()
    return TestClient(app)


def test_workspace_upload_ask_and_profile(tmp_path: Path, monkeypatch):
    client = _reset_app(tmp_path, monkeypatch)
    ws = client.post('/api/workspaces', json={'name': 'Research'})
    assert ws.status_code == 201
    wid = ws.json()['id']
    up = client.post(
        f'/api/workspaces/{wid}/documents',
        files={'file': ('sample.csv', b'month,revenue\nJan,120\nFeb,140\n', 'text/csv')},
    )
    assert up.status_code == 200 and up.json()['evidence_count'] == 2
    assert client.post(f'/api/workspaces/{wid}/ask', json={'question': 'revenue Jan'}).json()['evidence']
    assert client.post(f'/api/workspaces/{wid}/verify', json={'claim': 'revenue Jan 120'}).json()['evidence']
    assert client.get(f"/api/workspaces/{wid}/profile/{up.json()['document_id']}").json()['rows'] == 2
    config.get_settings.cache_clear()


def test_upload_validation_and_isolation(tmp_path: Path, monkeypatch):
    client = _reset_app(tmp_path, monkeypatch)
    ws = client.post('/api/workspaces', json={'name': 'private'}).json()['id']
    assert client.get('/api/workspaces/missing/documents').status_code == 404
    assert client.post(f'/api/workspaces/{ws}/documents', files={'file': ('bad.exe', b'x')}).status_code == 415
    ask_res = client.post(f'/api/workspaces/{ws}/ask', json={'question': 'anything'}).json()
    assert ask_res['evidence'] == []
    assert ask_res['answer'] == 'Not Found in Uploaded Sources.'
    config.get_settings.cache_clear()


def test_optional_model_errors_are_explicit(monkeypatch):
    import app.main as main
    client = TestClient(app)
    monkeypatch.setattr(main, 'sentiment', lambda texts: (_ for _ in ()).throw(RuntimeError('model missing')))
    assert client.post('/api/sentiment', json={'texts': ['hello']}).status_code == 503
