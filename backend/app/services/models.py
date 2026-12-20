"""Lazy optional model adapters. Model downloads occur only when explicitly requested."""
from functools import lru_cache
import os

@lru_cache(maxsize=1)
def _embedder():
    from sentence_transformers import SentenceTransformer
    return SentenceTransformer(os.getenv('VERIMIND_EMBED_MODEL', 'sentence-transformers/all-MiniLM-L6-v2'), device='cpu')

def semantic_retrieve(query: str, records: list[dict], k: int = 5):
    if not records: return []
    model = _embedder()
    import numpy as np
    vectors = model.encode([query] + [r.get('text','') for r in records], normalize_embeddings=True, convert_to_numpy=True)
    scores = vectors[1:] @ vectors[0]
    return [{**records[i], 'relevance': float(scores[i])} for i in np.argsort(scores)[::-1][:k]]

@lru_cache(maxsize=1)
def _sentiment():
    from transformers import pipeline
    return pipeline('sentiment-analysis', model=os.getenv('VERIMIND_SENTIMENT_MODEL','distilbert/distilbert-base-uncased-finetuned-sst-2-english'), device=-1)

def sentiment(texts: list[str]):
    return _sentiment()(texts, truncation=True, batch_size=8)

@lru_cache(maxsize=1)
def _nlp():
    import spacy
    try: return spacy.load(os.getenv('VERIMIND_SPACY_MODEL','en_core_web_sm'))
    except OSError as exc: raise RuntimeError('spaCy model missing. Install with: python -m spacy download en_core_web_sm') from exc

def entities(text: str):
    doc = _nlp()(text)
    return [{'text':e.text,'label':e.label_,'start':e.start_char,'end':e.end_char} for e in doc.ents]
