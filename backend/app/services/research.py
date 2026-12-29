"""Small, deterministic research primitives shared by notebooks and the API."""
from __future__ import annotations

import math
import re
from collections import Counter
from typing import Iterable

from app.services.verify import verify as unified_verify

TOKEN = re.compile(r"[a-z0-9]+(?:[.,][0-9]+)?%?", re.I)


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def chunk_text(text: str, size: int = 120, overlap: int = 20) -> list[str]:
    if size < 1 or not 0 <= overlap < size:
        raise ValueError("require size > overlap >= 0")
    words = clean_text(text).split()
    if not words:
        return []
    return [" ".join(words[i : i + size]) for i in range(0, len(words), size - overlap)]


def bow_vector(text: str, vocabulary: list[str]) -> list[float]:
    counts = Counter(t.lower() for t in TOKEN.findall(text))
    return [float(counts[w]) for w in vocabulary]


def cosine(a: Iterable[float], b: Iterable[float]) -> float:
    a_list, b_list = list(a), list(b)
    den = math.sqrt(sum(x * x for x in a_list) * sum(y * y for y in b_list))
    return sum(x * y for x, y in zip(a_list, b_list)) / den if den else 0.0


def retrieve(query: str, records: list[dict], k: int = 3, min_score: float = 0.25) -> list[dict]:
    """Sparse Counter-based cosine similarity (O(N * avg_tokens) instead of dense O(N * V))."""
    if not records:
        return []
    q_counts = Counter(t.lower() for t in TOKEN.findall(query))
    q_norm = math.sqrt(sum(v * v for v in q_counts.values()))
    if not q_norm:
        return []

    scored: list[tuple[float, dict]] = []
    for r in records:
        r_counts = Counter(t.lower() for t in TOKEN.findall(r.get("text", "")))
        r_norm = math.sqrt(sum(v * v for v in r_counts.values()))
        if not r_norm:
            continue
        dot = sum(val * r_counts[term] for term, val in q_counts.items() if term in r_counts)
        score = dot / (q_norm * r_norm)
        if score >= min_score:
            scored.append((score, r))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [{**r, "relevance": round(score, 4)} for score, r in scored[:k]]


def verify_claim(claim: str, evidence: list[dict]) -> dict:
    """Delegates to the canonical unified verifier in app.services.verify."""
    return unified_verify(claim, evidence)


def profile_frame(frame):
    return {
        "rows": int(frame.shape[0]),
        "columns": int(frame.shape[1]),
        "missing": frame.isna().sum().astype(int).to_dict(),
        "duplicates": int(frame.duplicated().sum()),
        "describe": frame.describe(include="all").fillna("").to_dict(),
    }
