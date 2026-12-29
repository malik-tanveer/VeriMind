"""Unified LLM provider router with strict priority and graceful fallback.

Priority order:
1. Groq
2. Gemini
3. OpenAI (via httpx REST API — zero extra SDK dependency required)
4. Extractive-only fallback (never hallucinates or fails silently)

API keys are read strictly from backend Settings and are never logged or returned.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.logging import logger

SYSTEM_GROUNDED_PROMPT = (
    "You are VeriMind, an evidence-first research and verification assistant. "
    "Answer ONLY using the provided source passages. "
    "Cite sources inline using [Source: filename, p.X] or [Source: filename, row Y]. "
    "Separate verified facts from interpretations. "
    "If sources conflict, report BOTH positions explicitly without choosing one silently. "
    "If the provided sources do not contain enough information to answer, reply exactly: "
    "'Not Found in Uploaded Sources.'"
)


@dataclass
class LLMResult:
    text: str
    provider: str
    model: str
    fallback_used: bool
    errors: list[str]


def get_provider_status() -> dict[str, Any]:
    """Return safe runtime configuration status for each LLM provider (no secrets)."""
    s = get_settings()
    flags = s.provider_flags()
    order = [
        {"name": "groq", "priority": 1, "configured": flags["groq_configured"], "model": s.groq_model},
        {"name": "gemini", "priority": 2, "configured": flags["gemini_configured"], "model": s.gemini_model},
        {"name": "openai", "priority": 3, "configured": flags["openai_configured"], "model": s.openai_model},
        {"name": "extractive", "priority": 4, "configured": True, "model": "local-extractive-fallback"},
    ]
    active = next((p["name"] for p in order if p["configured"]), "extractive")
    return {"active_default": active, "priority_order": order}


def _call_groq(prompt: str, system_prompt: str, max_tokens: int) -> tuple[str, str]:
    s = get_settings()
    from groq import Groq

    client = Groq(api_key=s.groq_api_key, timeout=s.llm_timeout_seconds)
    resp = client.chat.completions.create(
        model=s.groq_model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ],
        temperature=0.1,
        max_tokens=max_tokens,
    )
    text = (resp.choices[0].message.content or "").strip()
    if not text:
        raise RuntimeError("Empty response from Groq.")
    return text, s.groq_model


def _call_gemini(prompt: str, system_prompt: str, max_tokens: int) -> tuple[str, str]:
    s = get_settings()
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=s.gemini_api_key)
    resp = client.models.generate_content(
        model=s.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.1,
            max_output_tokens=max_tokens,
        ),
    )
    text = (getattr(resp, "text", None) or "").strip()
    if not text:
        raise RuntimeError("Empty response from Gemini.")
    return text, s.gemini_model


def _call_openai(prompt: str, system_prompt: str, max_tokens: int) -> tuple[str, str]:
    s = get_settings()
    headers = {
        "Authorization": f"Bearer {s.openai_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": s.openai_model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.1,
        "max_tokens": max_tokens,
    }
    with httpx.Client(timeout=s.llm_timeout_seconds) as client:
        resp = client.post("https://api.openai.com/v1/chat/completions", headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
    text = (data["choices"][0]["message"]["content"] or "").strip()
    if not text:
        raise RuntimeError("Empty response from OpenAI.")
    return text, s.openai_model


def generate_grounded_answer(
    prompt: str,
    extractive_fallback: str,
    *,
    system_prompt: str = SYSTEM_GROUNDED_PROMPT,
    max_tokens: int = 700,
    preferred_provider: str | None = None,
    allow_remote: bool = True,
) -> LLMResult:
    """Attempt Groq -> Gemini -> OpenAI in priority order; fall back cleanly to extractive text."""
    if not allow_remote:
        return LLMResult(
            text=extractive_fallback,
            provider="extractive",
            model="local-extractive-fallback",
            fallback_used=False,
            errors=[],
        )

    s = get_settings()
    flags = s.provider_flags()
    providers = [
        ("groq", flags["groq_configured"], _call_groq),
        ("gemini", flags["gemini_configured"], _call_gemini),
        ("openai", flags["openai_configured"], _call_openai),
    ]
    if preferred_provider:
        preferred = preferred_provider.lower()
        if preferred == "extractive":
            return LLMResult(extractive_fallback, "extractive", "local-extractive-fallback", False, [])
        providers.sort(key=lambda item: 0 if item[0] == preferred else 1)

    errors: list[str] = []
    attempted = 0
    for name, configured, fn in providers:
        if not configured:
            continue
        attempted += 1
        try:
            text, model = fn(prompt, system_prompt, max_tokens)
            return LLMResult(
                text=text,
                provider=name,
                model=model,
                fallback_used=attempted > 1,
                errors=errors,
            )
        except Exception as exc:
            err = f"{name}: {type(exc).__name__}"
            errors.append(err)
            logger.warning("LLM provider failed (%s); falling back.", err)

    return LLMResult(
        text=extractive_fallback,
        provider="extractive",
        model="local-extractive-fallback",
        fallback_used=attempted > 0,
        errors=errors,
    )
