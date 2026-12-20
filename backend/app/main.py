from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pathlib import Path
import uuid, shutil, os
import pandas as pd
from app.services.process import extract_text
from app.services.research import chunk_text, retrieve, verify_claim, profile_frame
from app.services.models import semantic_retrieve, sentiment, entities

app=FastAPI(title='VeriMind API',version='0.2.0',description='Evidence-first local document intelligence')
app.add_middleware(CORSMiddleware,allow_origins=['http://localhost:5173'],allow_methods=['*'],allow_headers=['*'])
MAX_BYTES=20*1024*1024
WORKSPACES={}
class WorkspaceIn(BaseModel): name:str=Field(min_length=1,max_length=120)
class Question(BaseModel): question:str=Field(min_length=2,max_length=2000); semantic:bool=False
class Claim(BaseModel): claim:str=Field(min_length=2,max_length=2000)
class TextIn(BaseModel): texts:list[str]=Field(min_length=1,max_length=100)

@app.get('/health')
def health(): return {'status':'ok','mode':'local','workspace_count':len(WORKSPACES)}
@app.post('/api/workspaces',status_code=201)
def create_workspace(data:WorkspaceIn):
    ident=str(uuid.uuid4()); WORKSPACES[ident]={'id':ident,'name':data.name,'documents':[]}; return WORKSPACES[ident]
@app.get('/api/workspaces')
def list_workspaces(): return list(WORKSPACES.values())
def get_ws(ident):
    ws=WORKSPACES.get(ident)
    if not ws: raise HTTPException(404,'Workspace not found')
    return ws
@app.post('/api/workspaces/{workspace_id}/documents')
async def upload(workspace_id:str,file:UploadFile=File(...)):
    ws=get_ws(workspace_id); filename=Path(file.filename or 'upload').name; ext=Path(filename).suffix.lower()
    if ext not in {'.pdf','.txt','.csv','.xlsx','.png','.jpg','.jpeg'}: raise HTTPException(415,'Unsupported file type')
    raw=await file.read(MAX_BYTES+1)
    if len(raw)>MAX_BYTES: raise HTTPException(413,'File exceeds 20 MB limit')
    root=Path(os.getenv('UPLOAD_DIR','data/uploads'))/workspace_id; root.mkdir(parents=True,exist_ok=True)
    ident=str(uuid.uuid4()); dest=root/(ident+ext); dest.write_bytes(raw)
    try: text,refs=extract_text(dest,filename)
    except Exception as exc:
        dest.unlink(missing_ok=True); raise HTTPException(422,str(exc)) from exc
    doc={'id':ident,'filename':filename,'path':str(dest),'text':text,'evidence':refs}; ws['documents'].append(doc)
    return {'document_id':ident,'filename':filename,'characters':len(text),'evidence_count':len(refs),'evidence':refs}
@app.get('/api/workspaces/{workspace_id}/documents')
def documents(workspace_id:str): return [{k:v for k,v in d.items() if k!='path' and k!='text'} for d in get_ws(workspace_id)['documents']]
@app.post('/api/workspaces/{workspace_id}/ask')
def ask(workspace_id:str,data:Question):
    records=[{**r,'document_id':d['id'],'filename':d['filename']} for d in get_ws(workspace_id)['documents'] for r in d['evidence']]
    try: hits=semantic_retrieve(data.question,records,5) if data.semantic else retrieve(data.question,records,5)
    except (ImportError,RuntimeError) as exc: raise HTTPException(503,str(exc)) from exc
    return {'answer':'Evidence candidates found. Review the cited source passages.' if hits else 'Not found in uploaded sources.','evidence':hits,'method':'sentence-transformer cosine' if data.semantic else 'lexical cosine baseline'}
@app.post('/api/workspaces/{workspace_id}/verify')
def verify(workspace_id:str,data:Claim):
    records=[{**r,'document_id':d['id'],'filename':d['filename']} for d in get_ws(workspace_id)['documents'] for r in d['evidence']]
    return verify_claim(data.claim,records)
@app.post('/api/sentiment')
def analyze_sentiment(data:TextIn):
    try: return {'model':os.getenv('VERIMIND_SENTIMENT_MODEL','distilbert/distilbert-base-uncased-finetuned-sst-2-english'),'results':sentiment(data.texts)}
    except (ImportError,RuntimeError, OSError) as exc: raise HTTPException(503,f'Sentiment model unavailable: {exc}') from exc
@app.post('/api/ner')
def analyze_ner(data:Claim):
    try: return {'entities':entities(data.claim)}
    except (ImportError,RuntimeError, OSError) as exc: raise HTTPException(503,str(exc)) from exc
@app.get('/api/workspaces/{workspace_id}/profile/{document_id}')
def profile(workspace_id:str,document_id:str):
    doc=next((d for d in get_ws(workspace_id)['documents'] if d['id']==document_id),None)
    if not doc: raise HTTPException(404,'Document not found')
    path=Path(doc['path'])
    if path.suffix=='.csv': frame=pd.read_csv(path)
    elif path.suffix=='.xlsx': frame=pd.read_excel(path)
    else: raise HTTPException(415,'Profiling is supported for CSV and XLSX')
    return profile_frame(frame)
