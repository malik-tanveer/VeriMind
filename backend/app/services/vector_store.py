"""Modular Vector Database abstraction.

Default provider: persistent local ChromaDB (`chroma`).
Optional provider: Pinecone (`pinecone`), switchable via VECTOR_DB_PROVIDER and PINECONE_API_KEY
without changing retrieval or RAG code.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.core.logging import logger


@dataclass
class VectorRecord:
    id: str
    text: str
    metadata: dict[str, Any]
    embedding: list[float] | None = None


class VectorStore(ABC):
    provider_name: str

    @abstractmethod
    def upsert(self, workspace_id: str, records: list[VectorRecord]) -> int:
        """Insert or update chunk records scoped to a workspace."""

    @abstractmethod
    def query(
        self,
        workspace_id: str,
        query_embedding: list[float] | None = None,
        query_text: str | None = None,
        top_k: int = 5,
        where: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        """Query records scoped strictly to workspace_id."""

    @abstractmethod
    def delete_document(self, workspace_id: str, document_id: str) -> int:
        """Remove all vectors belonging to a document inside a workspace."""

    @abstractmethod
    def count(self, workspace_id: str | None = None) -> int:
        """Return total indexed chunks (optionally scoped to workspace_id)."""

    @abstractmethod
    def health(self) -> dict[str, Any]:
        """Return live provider status without exposing credentials."""


def _sanitize_metadata(meta: dict[str, Any]) -> dict[str, str | int | float | bool]:
    clean: dict[str, str | int | float | bool] = {}
    for k, v in meta.items():
        if v is None:
            continue
        if isinstance(v, (str, int, float, bool)):
            clean[k] = v
        else:
            clean[k] = str(v)
    return clean


class ChromaVectorStore(VectorStore):
    provider_name = "chroma"

    def __init__(self, persist_dir: Path, collection_name: str = "verimind_chunks") -> None:
        self.persist_dir = persist_dir
        self.collection_name = collection_name
        self._client = None
        self._collection = None

    def _ensure_collection(self):
        if self._collection is not None:
            return self._collection
        import chromadb
        from chromadb.config import Settings as ChromaSettings

        self.persist_dir.mkdir(parents=True, exist_ok=True)
        self._client = chromadb.PersistentClient(
            path=str(self.persist_dir),
            settings=ChromaSettings(anonymized_telemetry=False),
        )
        self._collection = self._client.get_or_create_collection(
            name=self.collection_name,
            metadata={"hnsw:space": "cosine"},
        )
        return self._collection

    def upsert(self, workspace_id: str, records: list[VectorRecord]) -> int:
        if not records:
            return 0
        col = self._ensure_collection()
        ids = [r.id for r in records]
        docs = [r.text for r in records]
        metas = [_sanitize_metadata({**r.metadata, "workspace_id": workspace_id}) for r in records]
        has_embs = all(r.embedding is not None for r in records)
        if has_embs:
            col.upsert(ids=ids, documents=docs, metadatas=metas, embeddings=[r.embedding for r in records])
        else:
            col.upsert(ids=ids, documents=docs, metadatas=metas)
        return len(records)

    def query(
        self,
        workspace_id: str,
        query_embedding: list[float] | None = None,
        query_text: str | None = None,
        top_k: int = 5,
        where: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        col = self._ensure_collection()
        if col.count() == 0:
            return []

        clauses: list[dict[str, Any]] = [{"workspace_id": workspace_id}]
        if where:
            for k, v in where.items():
                if v is not None:
                    clauses.append({k: v})
        filter_expr = clauses[0] if len(clauses) == 1 else {"$and": clauses}

        kwargs: dict[str, Any] = {
            "n_results": max(1, top_k),
            "where": filter_expr,
            "include": ["documents", "metadatas", "distances"],
        }
        if query_embedding is not None:
            kwargs["query_embeddings"] = [query_embedding]
        elif query_text:
            kwargs["query_texts"] = [query_text]
        else:
            return []

        res = col.query(**kwargs)
        ids = res.get("ids", [[]])[0]
        docs = res.get("documents", [[]])[0]
        metas = res.get("metadatas", [[]])[0]
        dists = res.get("distances", [[]])[0]
        out: list[dict[str, Any]] = []
        for idx, doc_text, meta, dist in zip(ids, docs, metas, dists):
            # Chroma cosine space returns distance = 1 - cosine_similarity
            score = max(0.0, min(1.0, 1.0 - float(dist)))
            out.append({"id": idx, "text": doc_text, **(meta or {}), "relevance": round(score, 4)})
        return out

    def delete_document(self, workspace_id: str, document_id: str) -> int:
        col = self._ensure_collection()
        existing = col.get(where={"$and": [{"workspace_id": workspace_id}, {"document_id": document_id}]})
        ids = existing.get("ids", [])
        if ids:
            col.delete(ids=ids)
        return len(ids)

    def count(self, workspace_id: str | None = None) -> int:
        col = self._ensure_collection()
        if workspace_id is None:
            return int(col.count())
        res = col.get(where={"workspace_id": workspace_id}, include=[])
        return len(res.get("ids", []))

    def health(self) -> dict[str, Any]:
        try:
            col = self._ensure_collection()
            return {
                "status": "ok",
                "provider": self.provider_name,
                "mode": "local_persistent",
                "collection": self.collection_name,
                "indexed_chunks": int(col.count()),
            }
        except Exception as exc:
            return {
                "status": "error",
                "provider": self.provider_name,
                "error": type(exc).__name__,
            }


class PineconeVectorStore(VectorStore):
    """Optional Pinecone vector store adapter.

    Requires `pinecone` package and PINECONE_API_KEY in backend `.env`.
    Uses workspace_id as Pinecone namespace for strict tenant/workspace isolation.
    """
    provider_name = "pinecone"

    def __init__(self, api_key: str, index_name: str, cloud: str = "aws", region: str = "us-east-1") -> None:
        self._api_key = api_key
        self.index_name = index_name
        self.cloud = cloud
        self.region = region
        self._index = None

    def _ensure_index(self):
        if self._index is not None:
            return self._index
        if not self._api_key:
            raise RuntimeError("Pinecone API key is not configured.")
        try:
            from pinecone import Pinecone
        except ImportError as exc:
            raise RuntimeError("Pinecone SDK is not installed. Run: pip install pinecone") from exc
        pc = Pinecone(api_key=self._api_key)
        self._index = pc.Index(self.index_name)
        return self._index

    def upsert(self, workspace_id: str, records: list[VectorRecord]) -> int:
        if not records:
            return 0
        index = self._ensure_index()
        vectors = []
        for r in records:
            if r.embedding is None:
                raise ValueError("PineconeVectorStore requires precomputed embeddings.")
            meta = _sanitize_metadata({**r.metadata, "workspace_id": workspace_id, "text": r.text[:32000]})
            vectors.append({"id": r.id, "values": r.embedding, "metadata": meta})
        index.upsert(vectors=vectors, namespace=workspace_id)
        return len(vectors)

    def query(
        self,
        workspace_id: str,
        query_embedding: list[float] | None = None,
        query_text: str | None = None,
        top_k: int = 5,
        where: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        if query_embedding is None:
            raise ValueError("PineconeVectorStore requires query_embedding.")
        index = self._ensure_index()
        flt = {k: {"$eq": v} for k, v in (where or {}).items() if v is not None} or None
        res = index.query(
            vector=query_embedding,
            top_k=max(1, top_k),
            namespace=workspace_id,
            filter=flt,
            include_metadata=True,
        )
        out: list[dict[str, Any]] = []
        for match in getattr(res, "matches", []) or []:
            meta = dict(getattr(match, "metadata", {}) or {})
            text = meta.pop("text", "")
            out.append({"id": match.id, "text": text, **meta, "relevance": round(float(match.score), 4)})
        return out

    def delete_document(self, workspace_id: str, document_id: str) -> int:
        index = self._ensure_index()
        index.delete(filter={"document_id": {"$eq": document_id}}, namespace=workspace_id)
        return 0

    def count(self, workspace_id: str | None = None) -> int:
        index = self._ensure_index()
        stats = index.describe_index_stats()
        if workspace_id is None:
            return int(stats.get("total_vector_count", 0))
        ns = (stats.get("namespaces") or {}).get(workspace_id) or {}
        return int(ns.get("vector_count", 0))

    def health(self) -> dict[str, Any]:
        if not self._api_key:
            return {"status": "unconfigured", "provider": self.provider_name, "index": self.index_name}
        try:
            import importlib.util
            if importlib.util.find_spec("pinecone") is None:
                return {"status": "sdk_missing", "provider": self.provider_name, "index": self.index_name}
            return {"status": "configured", "provider": self.provider_name, "index": self.index_name}
        except Exception as exc:
            return {"status": "error", "provider": self.provider_name, "error": type(exc).__name__}


@lru_cache(maxsize=1)
def get_vector_store() -> VectorStore:
    settings = get_settings()
    if settings.vector_db_provider.lower() == "pinecone" and settings.has_real_secret(settings.pinecone_api_key):
        try:
            import importlib.util
            if importlib.util.find_spec("pinecone") is not None:
                return PineconeVectorStore(
                    api_key=settings.pinecone_api_key,
                    index_name=settings.pinecone_index,
                    cloud=settings.pinecone_cloud,
                    region=settings.pinecone_region,
                )
            logger.warning("Pinecone selected but SDK not installed; falling back to local ChromaDB.")
        except Exception as exc:
            logger.warning("Pinecone initialization error (%s); falling back to local ChromaDB.", type(exc).__name__)
    return ChromaVectorStore(persist_dir=settings.chroma_path)


def reset_vector_store_cache() -> None:
    get_vector_store.cache_clear()
