from fastapi.testclient import TestClient
from app.main import app, WORKSPACES

client=TestClient(app)

def setup_function(): WORKSPACES.clear()

def test_workspace_upload_ask_and_profile():
    ws=client.post('/api/workspaces',json={'name':'Research'}); assert ws.status_code==201
    wid=ws.json()['id']
    up=client.post(f'/api/workspaces/{wid}/documents',files={'file':('sample.csv',b'month,revenue\nJan,120\nFeb,140\n','text/csv')})
    assert up.status_code==200 and up.json()['evidence_count']==2
    assert client.post(f'/api/workspaces/{wid}/ask',json={'question':'revenue Jan'}).json()['evidence']
    assert client.post(f'/api/workspaces/{wid}/verify',json={'claim':'revenue Jan 120'}).json()['evidence']
    assert client.get(f"/api/workspaces/{wid}/profile/{up.json()['document_id']}").json()['rows']==2

def test_upload_validation_and_isolation():
    ws=client.post('/api/workspaces',json={'name':'private'}).json()['id']
    assert client.get('/api/workspaces/missing/documents').status_code==404
    assert client.post(f'/api/workspaces/{ws}/documents',files={'file':('bad.exe',b'x')}).status_code==415
    assert client.post(f'/api/workspaces/{ws}/ask',json={'question':'anything'}).json()['evidence']==[]

def test_optional_model_errors_are_explicit(monkeypatch):
    import app.main as main
    monkeypatch.setattr(main,'sentiment',lambda texts: (_ for _ in ()).throw(RuntimeError('model missing')))
    assert client.post('/api/sentiment',json={'texts':['hello']}).status_code==503
