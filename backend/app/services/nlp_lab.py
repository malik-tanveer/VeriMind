"""Transparent deterministic NLP utilities (clearly labeled as non-neural heuristics)."""
from __future__ import annotations

import re
from collections import Counter
from typing import Any

WORD_RE = re.compile(r"[a-zA-Z][a-zA-Z0-9'-]{2,}")
STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "what", "all", "can", "when", "your",
    "more", "will", "there", "their", "about", "which", "would", "could", "should",
    "into", "than", "then", "also", "been", "being", "such", "only", "over", "each",
    "other", "some", "these", "those", "very", "just", "most", "after", "before",
    "between", "through", "during", "while", "where", "using", "used", "based",
}

ENTITY_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("URL", re.compile(r"https?://[^\s)]+")),
    ("PERCENT", re.compile(r"\b\d+(?:\.\d+)?%")),
    ("CURRENCY", re.compile(r"(?:\$|USD|EUR|GBP|PKR)\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:dollars|usd|euros|pkr)\b", re.I)),
    ("DATE", re.compile(r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|(?:20|19)\d{2})\b", re.I)),
    ("PROPER_NOUN", re.compile(r"\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})+\b")),
]


def extract_keywords(text: str, top_k: int = 15) -> list[dict[str, Any]]:
    tokens = [t.lower() for t in WORD_RE.findall(text or "") if t.lower() not in STOPWORDS]
    if not tokens:
        return []
    total = len(tokens)
    counts = Counter(tokens)
    return [
        {
            "term": term,
            "count": int(cnt),
            "frequency_pct": round((cnt / total) * 100.0, 2),
        }
        for term, cnt in counts.most_common(min(max(1, top_k), 50))
    ]


def extract_entities_regex(text: str) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    occupied: list[tuple[int, int]] = []
    for label, pattern in ENTITY_PATTERNS:
        for match in pattern.finditer(text or ""):
            start, end = match.span()
            if any(not (end <= s or start >= e) for s, e in occupied):
                continue
            occupied.append((start, end))
            found.append({
                "text": match.group(0),
                "label": label,
                "start": start,
                "end": end,
            })
    found.sort(key=lambda item: item["start"])
    return found
