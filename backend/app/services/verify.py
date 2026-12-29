"""Canonical, unified Evidence Verification & Cross-Source Conflict Detection service.

Replaces the previously duplicated verification functions in `research.py` and `verify.py`.
Fixes:
- Removed dead `elif len(hits) > 1` / `else` branch.
- Eliminated false CONFLICT DETECTED when a multi-number claim only partially appears in a passage.
- Detects genuine cross-source numeric disagreements across distinct passages sharing claim context.
- Reports diagnostic retrieval/match signals explicitly — never disguised as calibrated probabilities.
"""
from __future__ import annotations

import re
from typing import Any

WORD_RE = re.compile(r"[a-z0-9]+(?:[.,][0-9]+)?%?", re.I)
NUM_RE = re.compile(r"\b\d+(?:[,.]\d+)?%?\b")
NEGATION_RE = re.compile(r"\b(?:not|no|never|neither|nor|none|without|false|incorrect|decreased|fell|declined)\b", re.I)
STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "of", "in", "on", "at", "to", "for", "from", "by", "with", "as",
    "and", "or", "that", "this", "it", "its", "about", "into", "over",
}


def _content_terms(text: str) -> set[str]:
    return {t.lower() for t in WORD_RE.findall(text) if t.lower() not in STOPWORDS}


def _normalize_num(token: str) -> str:
    return token.replace(",", "")


def _extract_nums(text: str) -> set[str]:
    return {_normalize_num(n) for n in NUM_RE.findall(text)}


def _source_label(item: dict[str, Any]) -> str:
    src = str(item.get("filename") or item.get("source") or "unknown")
    parts = [src]
    if item.get("page") is not None:
        parts.append(f"p.{item['page']}")
    if item.get("sheet"):
        parts.append(str(item["sheet"]))
    if item.get("row") is not None:
        parts.append(f"row {item['row']}")
    elif item.get("row_start") is not None:
        parts.append(f"row {item['row_start']}")
    return ", ".join(parts)


def verify(claim: str, evidence: list[dict[str, Any]], *, min_overlap: float = 0.25) -> dict[str, Any]:
    """Verify a claim against candidate evidence passages with transparent conflict reporting."""
    claim_clean = (claim or "").strip()
    if not claim_clean or not evidence:
        return {
            "claim": claim_clean,
            "status": "NOT FOUND IN UPLOADED SOURCES",
            "found": False,
            "evidence": [],
            "conflicts": [],
            "facts": [],
            "uncertainty": {
                "level": "high",
                "reason": "No matching source passages were provided or retrieved.",
            },
            "confidence_components": {
                "lexical_match": 0.0,
                "supporting_sources": 0,
                "conflict_count": 0,
                "note": "Diagnostic retrieval signals only — not calibrated factual probability.",
            },
            "method": "unified lexical-overlap, numeric-disagreement, and negation cue check",
        }

    claim_terms = _content_terms(claim_clean)
    claim_nums = _extract_nums(claim_clean)
    claim_non_num_terms = {t for t in claim_terms if not NUM_RE.fullmatch(t)}
    claim_negated = bool(NEGATION_RE.search(claim_clean))

    ranked: list[tuple[float, dict[str, Any], set[str], bool]] = []
    for item in evidence:
        text = str(item.get("text", ""))
        item_terms = _content_terms(text)
        # Score topical match using non-numeric terms when present so conflicting values
        # about the SAME metric/entity still get retrieved side-by-side!
        denom_terms = claim_non_num_terms if claim_non_num_terms else claim_terms
        overlap = len(denom_terms & item_terms) / max(1, len(denom_terms))
        if overlap < min_overlap:
            continue
        item_nums = _extract_nums(text)
        item_negated = bool(NEGATION_RE.search(text))
        enriched = {
            **item,
            "relevance": round(float(item.get("relevance", overlap)), 4),
            "lexical_overlap": round(overlap, 4),
            "source_label": _source_label(item),
        }
        ranked.append((overlap, enriched, item_nums, item_negated))

    ranked.sort(key=lambda x: x[0], reverse=True)
    if not ranked:
        return {
            "claim": claim_clean,
            "status": "NOT FOUND IN UPLOADED SOURCES",
            "found": False,
            "evidence": [],
            "conflicts": [],
            "facts": [],
            "uncertainty": {
                "level": "high",
                "reason": "No uploaded passages met the minimum relevance threshold.",
            },
            "confidence_components": {
                "lexical_match": 0.0,
                "supporting_sources": 0,
                "conflict_count": 0,
                "note": "Diagnostic retrieval signals only — not calibrated factual probability.",
            },
            "method": "unified lexical-overlap, numeric-disagreement, and negation cue check",
        }

    found_items = [r[1] for r in ranked]
    conflicts: list[dict[str, Any]] = []
    supporting_sources: set[str] = set()
    matched_nums_across_evidence: set[str] = set()

    for overlap, item, item_nums, item_negated in ranked:
        if overlap >= 0.5:
            if claim_nums and item_nums:
                if claim_nums.intersection(item_nums):
                    matched_nums_across_evidence.update(claim_nums & item_nums)
                # Genuine numeric conflict: passage discusses the same subject with a DIFFERENT number
                extra_nums = item_nums - claim_nums
                missing_nums = claim_nums - item_nums
                if extra_nums and missing_nums and len(item_nums) == len(claim_nums):
                    conflicts.append({
                        "type": "numeric_mismatch",
                        "claim_values": sorted(claim_nums),
                        "source_values": sorted(item_nums),
                        "source": item["source_label"],
                        "excerpt": str(item.get("text", ""))[:300],
                    })
                elif extra_nums and not claim_nums.issubset(item_nums) and len(claim_non_num_terms) >= 2 and overlap >= 0.65:
                    conflicts.append({
                        "type": "numeric_mismatch",
                        "claim_values": sorted(claim_nums),
                        "source_values": sorted(item_nums),
                        "source": item["source_label"],
                        "excerpt": str(item.get("text", ""))[:300],
                    })
            if item_negated != claim_negated and overlap >= 0.6:
                conflicts.append({
                    "type": "polarity_difference",
                    "claim_negated": claim_negated,
                    "source_negated": item_negated,
                    "source": item["source_label"],
                    "excerpt": str(item.get("text", ""))[:300],
                })
            supporting_sources.add(str(item.get("filename") or item.get("source") or "unknown"))

    # Also detect cross-source numeric disagreement among top high-overlap passages
    if len(ranked) >= 2:
        high_overlap = [r for r in ranked if r[0] >= 0.65 and r[2]]
        distinct_num_sets = {tuple(sorted(r[2])): r[1] for r in high_overlap}
        if len(distinct_num_sets) >= 2:
            already = {c.get("type") for c in conflicts}
            if "cross_source_conflict" not in already:
                conflicts.append({
                    "type": "cross_source_conflict",
                    "values": [list(k) for k in distinct_num_sets.keys()],
                    "sources": [v["source_label"] for v in distinct_num_sets.values()],
                })

    if conflicts:
        status = "CONFLICT DETECTED"
        uncertainty_level = "high"
        uncertainty_reason = "Retrieved passages contain conflicting numeric values or polarity cues; review both sources."
    elif claim_nums and not claim_nums.issubset(matched_nums_across_evidence):
        status = "NEEDS REVIEW"
        uncertainty_level = "medium"
        uncertainty_reason = "Passage topic matches, but not all numeric tokens in the claim appear in retrieved evidence."
    elif len(supporting_sources) >= 2 and ranked[0][0] >= 0.7:
        status = "CORROBORATED CANDIDATE"
        uncertainty_level = "low"
        uncertainty_reason = "Multiple sources align lexically and numerically; heuristic check still requires human review."
    else:
        status = "PARTIALLY VERIFIED"
        uncertainty_level = "medium"
        uncertainty_reason = "Candidate passage found; heuristic lexical/numeric check is not a formal entailment proof."

    facts = [
        {"text": item.get("text", ""), "source": item["source_label"], "overlap": item["lexical_overlap"]}
        for item in found_items[:5]
    ]

    return {
        "claim": claim_clean,
        "status": status,
        "found": True,
        "evidence": found_items,
        "facts": facts,
        "conflicts": conflicts,
        "uncertainty": {"level": uncertainty_level, "reason": uncertainty_reason},
        "confidence_components": {
            "lexical_match": round(ranked[0][0], 3),
            "supporting_sources": len(supporting_sources),
            "retrieved_count": len(found_items),
            "conflict_count": len(conflicts),
            "note": "Diagnostic retrieval signals only — not calibrated factual probability.",
        },
        "method": "unified lexical-overlap, numeric-disagreement, and negation cue check",
    }
