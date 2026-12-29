"""Structured application logging and persistent activity feed helper."""
from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from app.core.models import ActivityLog

logger = logging.getLogger("verimind")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s"))
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)


def record_activity(
    db: Session,
    *,
    event_type: str,
    message: str,
    workspace_id: str | None = None,
    entity_type: str = "",
    entity_id: str | None = None,
    level: str = "info",
) -> None:
    try:
        db.add(
            ActivityLog(
                workspace_id=workspace_id,
                event_type=event_type,
                entity_type=entity_type,
                entity_id=entity_id,
                message=message[:1000],
                level=level,
            )
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning("Failed to record activity log (%s): %s", event_type, type(exc).__name__)
