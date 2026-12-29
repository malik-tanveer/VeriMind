"""Centralized configuration loaded from environment and repository .env file.

Secrets are never exposed in public API responses or logs.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


def _resolve_repo_path(raw: str) -> Path:
    p = Path(raw)
    return p if p.is_absolute() else (REPO_ROOT / p).resolve()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "VeriMind API"
    app_version: str = "0.3.0"
    environment: str = "development"

    # Persistence & Storage
    database_url: str = f"sqlite:///{(REPO_ROOT / 'verimind.db').as_posix()}"
    upload_dir: str = "data/uploads"
    derived_dir: str = "data/derived"
    chroma_dir: str = "data/chroma"
    max_upload_bytes: int = 20 * 1024 * 1024

    # Security & CORS
    secret_key: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Vector DB (default: local ChromaDB; optional: Pinecone)
    vector_db_provider: str = "chroma"  # "chroma" | "pinecone"
    pinecone_api_key: str = ""
    pinecone_index: str = "verimind"
    pinecone_cloud: str = "aws"
    pinecone_region: str = "us-east-1"

    # Embedding & Optional Local Models
    verimind_embed_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    verimind_sentiment_model: str = "distilbert/distilbert-base-uncased-finetuned-sst-2-english"
    verimind_spacy_model: str = "en_core_web_sm"

    # LLM Providers (Priority: Groq -> Gemini -> OpenAI -> Extractive-only fallback)
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 30.0

    # Retrieval defaults
    chunk_size_words: int = 180
    chunk_overlap_words: int = 35
    default_top_k: int = 5
    min_lexical_threshold: float = 0.20

    @property
    def upload_path(self) -> Path:
        return _resolve_repo_path(self.upload_dir)

    @property
    def derived_path(self) -> Path:
        return _resolve_repo_path(self.derived_dir)

    @property
    def chroma_path(self) -> Path:
        return _resolve_repo_path(self.chroma_dir)

    @property
    def resolved_database_url(self) -> str:
        url = self.database_url
        if url.startswith("sqlite:///./"):
            rel = url.removeprefix("sqlite:///./")
            return f"sqlite:///{(REPO_ROOT / rel).as_posix()}"
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def has_real_secret(self, value: str) -> bool:
        if not value:
            return False
        low = value.strip().lower()
        placeholders = ("your-", "replace-", "changeme", "example", "xxx")
        return len(low) >= 8 and not any(low.startswith(p) for p in placeholders)

    def provider_flags(self) -> dict[str, bool]:
        """Return safe boolean availability flags without ever exposing secret values."""
        return {
            "groq_configured": self.has_real_secret(self.groq_api_key),
            "gemini_configured": self.has_real_secret(self.gemini_api_key),
            "openai_configured": self.has_real_secret(self.openai_api_key),
            "pinecone_configured": self.has_real_secret(self.pinecone_api_key),
            "secret_key_configured": self.has_real_secret(self.secret_key),
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
