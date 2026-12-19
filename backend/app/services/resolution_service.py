"""Solution outcome & troubleshooting attempt memory service (Feature 5)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import TroubleshootingAttempt
from ..schemas import TroubleshootingAttemptCreate, TroubleshootingAttemptOut, TroubleshootingAttemptUpdate
from ..utils.security import redact_sensitive_data
from .hindsight_service import HindsightMemoryService


class ResolutionService:
    """Tracks troubleshooting steps as verified success, verified failure, or suggested."""

    def __init__(self, memory_service: Optional[HindsightMemoryService] = None) -> None:
        self.memory_service = memory_service or HindsightMemoryService()

    async def list_attempts(
        self,
        db: AsyncSession,
        customer_id: Optional[str] = None,
        outcome: Optional[str] = None,
    ) -> list[TroubleshootingAttemptOut]:
        stmt = select(TroubleshootingAttempt).order_by(desc(TroubleshootingAttempt.created_at))
        if customer_id:
            stmt = stmt.where(TroubleshootingAttempt.customer_id == customer_id)
        if outcome:
            stmt = stmt.where(TroubleshootingAttempt.outcome == outcome)
        res = await db.execute(stmt)
        return [TroubleshootingAttemptOut.model_validate(r) for r in res.scalars().all()]

    async def record_attempt(
        self, db: AsyncSession, payload: TroubleshootingAttemptCreate
    ) -> TroubleshootingAttemptOut:
        safe_summary, _ = redact_sensitive_data(payload.problem_summary)
        safe_step, _ = redact_sensitive_data(payload.solution_step)
        safe_notes, _ = redact_sensitive_data(payload.notes or "")
        verified_at = datetime.now(timezone.utc) if payload.outcome in ("success", "failed") else None
        attempt = TroubleshootingAttempt(
            id=f"ATT-{uuid.uuid4().hex[:6].upper()}",
            customer_id=payload.customer_id,
            ticket_id=payload.ticket_id,
            issue_category=payload.issue_category,
            problem_summary=safe_summary,
            solution_step=safe_step,
            outcome=payload.outcome,
            notes=safe_notes or None,
            retained_in_hindsight=False,
            verified_at=verified_at,
        )
        db.add(attempt)
        await db.commit()
        await db.refresh(attempt)

        # Retain in Hindsight with crystal-clear outcome semantics so we NEVER repeat failed steps
        # and NEVER claim unverified suggestions worked.
        if payload.outcome == "failed":
            fact = (
                f"FAILED TROUBLESHOOTING for {payload.issue_category} ({safe_summary}): "
                f"Tried '{safe_step}' and it FAILED to resolve the issue. "
                f"Notes: {safe_notes or 'None'}. Do NOT blindly recommend this step again."
            )
            tags = ["troubleshooting", "failed_solution", payload.issue_category.lower().replace(" ", "_")]
        elif payload.outcome == "success":
            fact = (
                f"CONFIRMED RESOLUTION for {payload.issue_category} ({safe_summary}): "
                f"'{safe_step}' SUCCESSFULLY resolved the issue. "
                f"Notes: {safe_notes or 'Confirmed working by customer/support'}."
            )
            tags = ["troubleshooting", "successful_resolution", payload.issue_category.lower().replace(" ", "_")]
        else:
            fact = (
                f"SUGGESTED (UNVERIFIED) step for {payload.issue_category} ({safe_summary}): "
                f"'{safe_step}' was suggested but outcome is NOT yet confirmed."
            )
            tags = ["troubleshooting", "suggested_unverified"]

        retain_resp = await self.memory_service.retain_memory(
            customer_id=payload.customer_id,
            content=fact,
            context="troubleshooting_outcome",
            tags=tags,
            metadata={"attempt_id": attempt.id, "outcome": payload.outcome},
            document_id=f"recalldesk_attempt_{attempt.id}",
            update_mode="replace",
            db=db,
        )
        attempt.retained_in_hindsight = retain_resp.retained
        await db.commit()
        await db.refresh(attempt)
        return TroubleshootingAttemptOut.model_validate(attempt)

    async def update_outcome(
        self, db: AsyncSession, attempt_id: str, payload: TroubleshootingAttemptUpdate
    ) -> Optional[TroubleshootingAttemptOut]:
        res = await db.execute(select(TroubleshootingAttempt).where(TroubleshootingAttempt.id == attempt_id))
        attempt = res.scalar_one_or_none()
        if not attempt:
            return None

        attempt.outcome = payload.outcome
        if payload.notes is not None:
            attempt.notes, _ = redact_sensitive_data(payload.notes)
        if payload.outcome in ("success", "failed"):
            attempt.verified_at = datetime.now(timezone.utc)
        else:
            attempt.verified_at = None

        if payload.outcome == "success":
            fact = (
                f"CONFIRMED RESOLUTION UPDATE: '{attempt.solution_step}' WORKED for "
                f"{attempt.problem_summary} ({attempt.issue_category}). Notes: {attempt.notes or 'Confirmed'}."
            )
            tags = ["troubleshooting", "successful_resolution"]
        elif payload.outcome == "failed":
            fact = (
                f"FAILED RESOLUTION UPDATE: '{attempt.solution_step}' FAILED for "
                f"{attempt.problem_summary} ({attempt.issue_category}). Avoid repeating blindly. Notes: {attempt.notes or 'Failed'}."
            )
            tags = ["troubleshooting", "failed_solution"]
        else:
            fact = f"Resolution '{attempt.solution_step}' reset to suggested (unverified)."
            tags = ["troubleshooting", "suggested_unverified"]

        retain_resp = await self.memory_service.retain_memory(
            customer_id=attempt.customer_id,
            content=fact,
            context="troubleshooting_outcome_update",
            tags=tags,
            metadata={"attempt_id": attempt.id, "outcome": payload.outcome},
            document_id=f"recalldesk_attempt_{attempt.id}",
            update_mode="replace",
            db=db,
        )
        attempt.retained_in_hindsight = retain_resp.retained
        await db.commit()
        await db.refresh(attempt)
        return TroubleshootingAttemptOut.model_validate(attempt)
