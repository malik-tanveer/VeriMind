"""Upload validation, path-traversal protection, and export sanitization helpers."""
from __future__ import annotations

import re
import uuid
from pathlib import Path

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".csv", ".xlsx", ".xls", ".docx", ".png", ".jpg", ".jpeg"}

_UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)

_MAGIC_SIGNATURES: dict[str, tuple[bytes, ...]] = {
    ".pdf": (b"%PDF-",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".xlsx": (b"PK\x03\x04", b"PK\x05\x06"),
    ".docx": (b"PK\x03\x04", b"PK\x05\x06"),
    ".xls": (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",),
}


def sanitize_filename(filename: str | None) -> str:
    raw = Path(filename or "upload").name
    cleaned = re.sub(r"[\x00-\x1f\x7f<>:\"/\\|?*]+", "_", raw).strip()
    return cleaned[:200] or "upload"


def validate_upload(filename: str | None, content: bytes, max_bytes: int) -> tuple[str, str]:
    """Validate extension, size cap, and basic magic-byte signature.

    Returns (sanitized_filename, lowercase_ext) or raises ValueError with a safe message.
    """
    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise ValueError(f"Unsupported file type '{ext or 'none'}'. Allowed: {allowed}")
    if len(content) == 0:
        raise ValueError("Uploaded file is empty.")
    if len(content) > max_bytes:
        raise ValueError(f"File exceeds {max_bytes // (1024 * 1024)} MB limit.")

    sigs = _MAGIC_SIGNATURES.get(ext)
    if sigs and not any(content.startswith(sig) for sig in sigs):
        raise ValueError(f"File content does not match expected {ext} signature.")

    if ext in {".txt", ".csv"} and b"\x00" in content[:8192]:
        raise ValueError(f"File appears to contain binary data and is not a valid {ext} file.")

    return safe_name, ext


def build_safe_storage_path(base_dir: Path, workspace_id: str, ext: str, doc_id: str | None = None) -> tuple[str, Path]:
    """Construct a guaranteed contained storage path under base_dir/workspace_id."""
    if not _UUID_RE.match(workspace_id):
        raise ValueError("Invalid workspace identifier.")
    ident = doc_id or str(uuid.uuid4())
    if not _UUID_RE.match(ident):
        raise ValueError("Invalid document identifier.")
    base_resolved = base_dir.resolve()
    target = (base_resolved / workspace_id / f"{ident}{ext.lower()}").resolve()
    if base_resolved not in target.parents:
        raise ValueError("Resolved upload path escapes storage root.")
    target.parent.mkdir(parents=True, exist_ok=True)
    return ident, target


def sanitize_csv_cell(value: object) -> object:
    """Neutralize spreadsheet formula injection prefixes (=, +, -, @, tab, CR)."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def safe_error_detail(exc: Exception, fallback: str = "Operation failed.") -> str:
    """Return a concise, path-free message safe to return to HTTP clients."""
    msg = str(exc).strip()
    if not msg:
        return fallback
    # Strip Windows/POSIX absolute paths if accidentally present
    msg = re.sub(r"[A-Za-z]:\\[^\s'\"]+", "[path]", msg)
    msg = re.sub(r"/(?:home|Users|var|tmp|etc)/[^\s'\"]+", "[path]", msg)
    return msg[:300]
