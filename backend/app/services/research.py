"""Small, deterministic research primitives shared by notebooks and the API."""
from __future__ import annotations
import re
from collections import Counter
from typing import Iterable

TOKEN = re.compile(r"[a-z0-9]+(?:[.,][0-9]+)?%?", re.I)

def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()

def chunk_text(text: str, size: int = 120, overlap: int = 20) -> list[str]:
    if size < 1 or not 0 <= overlap < size: raise ValueError("require size > overlap >= 0")
    words = clean_text(text).split()
    return [" ".join(words[i:i+size]) for i in range(0, len(words), size-overlap)]

def bow_vector(text: str, vocabulary: list[str]) -> list[float]:
    counts = Counter(t.lower() for t in TOKEN.findall(text))
    return [float(counts[w]) for w in vocabulary]

def cosine(a: Iterable[float], b: Iterable[float]) -> float:
    import math
    a, b = list(a), list(b); den = math.sqrt(sum(x*x for x in a)*sum(y*y for y in b))
    return sum(x*y for x,y in zip(a,b))/den if den else 0.0

def retrieve(query: str, records: list[dict], k: int = 3) -> list[dict]:
    vocab = sorted(set(t.lower() for r in records for t in TOKEN.findall(r.get("text", ""))) | set(t.lower() for t in TOKEN.findall(query)))
    q = bow_vector(query, vocab)
    scored = [(cosine(q, bow_vector(r.get("text", ""), vocab)), r) for r in records]
    return [{**r, "relevance": score} for score,r in sorted(scored,key=lambda x:x[0],reverse=True)[:k] if score >= 0.45]

def verify_claim(claim: str, evidence: list[dict]) -> dict:
    hits = retrieve(claim, evidence, len(evidence))
    nums = set(re.findall(r"\b\d+(?:[,.]\d+)?%?\b", claim))
    if not hits: status = "NOT FOUND IN UPLOADED SOURCES"
    elif nums and any(not nums.issubset(set(re.findall(r"\b\d+(?:[,.]\d+)?%?\b", str(h.get('text',''))))) for h in hits): status = "CONFLICT DETECTED"
    elif len(hits) > 1: status = "PARTIALLY VERIFIED"
    else: status = "PARTIALLY VERIFIED"
    return {"claim":claim,"status":status,"evidence":hits,"method":"bag-of-words cosine retrieval plus exact numeric token check; candidate evidence is not proof"}

def profile_frame(frame):
    return {"rows":int(frame.shape[0]),"columns":int(frame.shape[1]),"missing":frame.isna().sum().astype(int).to_dict(),"duplicates":int(frame.duplicated().sum()),"describe":frame.describe(include="all").fillna("").to_dict()}
