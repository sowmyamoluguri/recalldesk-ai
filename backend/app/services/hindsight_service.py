"""Official Vectorize Hindsight memory service integration."""

from __future__ import annotations

import logging
import time
import uuid
from typing import Any, Optional

import aiohttp
from hindsight_client import Hindsight
from hindsight_client_api import exceptions as hs_exceptions
from sqlalchemy import desc, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import Settings, get_settings
from ..database import MemoryEventLog
from ..schemas import (
    MemoryRecallResponse,
    MemoryReflectResponse,
    MemoryRetainResponse,
    RecalledMemoryItem,
)
from ..utils.security import redact_sensitive_data, safe_error_message

logger = logging.getLogger(__name__)


def _extract_relevance(scores: Any) -> Optional[float]:
    if not isinstance(scores, dict) or not scores:
        return None
    for key in ("combined", "rerank", "semantic", "score", "bm25"):
        if key in scores and isinstance(scores[key], (int, float)):
            return round(float(scores[key]), 4)
    numeric = [float(v) for v in scores.values() if isinstance(v, (int, float))]
    return round(max(numeric), 4) if numeric else None


def _classify_hindsight_error(exc: Exception) -> tuple[str, str]:
    """Map Hindsight SDK and transport exceptions to explicit health status categories."""
    detail = safe_error_message(exc, "Unable to reach Hindsight server")
    status = getattr(exc, "status", None)
    lower = detail.lower()
    if (
        isinstance(
            exc,
            (
                hs_exceptions.UnauthorizedException,
                hs_exceptions.ForbiddenException,
                hs_exceptions.ApiKeyError,
            ),
        )
        or status in (401, 403)
        or any(tok in lower for tok in ("401", "403", "unauthorized", "forbidden", "invalid api key", "authentication"))
    ):
        return ("authentication_failure", f"Hindsight authentication failed: {detail}")
    if (
        isinstance(
            exc,
            (
                aiohttp.ClientConnectionError,
                aiohttp.ServerTimeoutError,
                TimeoutError,
                ConnectionError,
                OSError,
            ),
        )
        or any(tok in lower for tok in ("timeout", "timed out", "cannot connect", "connection refused", "dns", "network", "name or service not known"))
    ):
        return ("connection_failure", f"Hindsight connection failed: {detail}")
    return ("service_error", f"Hindsight service error: {detail}")


class HindsightMemoryService:
    """Isolated per-customer memory operations backed by the official Hindsight SDK."""

    def __init__(
        self,
        settings: Optional[Settings] = None,
        client: Optional[Any] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._injected_client = client

    def bank_id_for_customer(self, customer_id: str) -> str:
        safe_id = customer_id.strip().replace(" ", "_")
        prefix = self.settings.hindsight_memory_bank_prefix
        if safe_id.startswith(prefix):
            return safe_id
        return f"{prefix}{safe_id}"

    def _get_client(self) -> Optional[Any]:
        if self._injected_client is not None:
            return self._injected_client
        if not self.settings.hindsight_configured:
            return None
        api_key = self.settings.hindsight_api_key.strip() or None
        return Hindsight(
            base_url=self.settings.hindsight_api_url.rstrip("/"),
            api_key=api_key,
            timeout=self.settings.hindsight_timeout_seconds,
            max_attempts=2,
        )

    async def _log_event(
        self,
        db: Optional[AsyncSession],
        *,
        customer_id: str,
        bank_id: str,
        operation: str,
        query_or_summary: str,
        result_count: int,
        status: str,
        error_detail: Optional[str],
        latency_ms: int,
    ) -> None:
        if db is None:
            return
        log_row = MemoryEventLog(
            id=f"memlog_{uuid.uuid4().hex[:12]}",
            customer_id=customer_id,
            bank_id=bank_id,
            operation=operation,
            query_or_summary=query_or_summary[:500],
            result_count=result_count,
            status=status,
            error_detail=error_detail,
            latency_ms=latency_ms,
        )
        bind = db.bind
        if bind is None:
            raise RuntimeError("Memory event logging requires a bound database session.")
        try:
            async with AsyncSession(bind=bind, expire_on_commit=False) as log_session:
                log_session.add(log_row)
                await log_session.commit()
        except OperationalError as exc:
            message = str(exc.orig).lower()
            if "locked" not in message and "busy" not in message:
                raise
            logger.warning(
                "Skipping Hindsight memory event log after SQLite lock "
                "(customer=%s, operation=%s)",
                customer_id,
                operation,
            )

    async def check_health(self) -> tuple[str, str]:
        """Check live connectivity to Hindsight Cloud or local Hindsight server."""
        if self._injected_client is None and not self.settings.hindsight_configured:
            return (
                "unconfigured",
                "HINDSIGHT_API_KEY is not configured for Hindsight Cloud. Set HINDSIGHT_API_KEY or point HINDSIGHT_API_URL to a local Hindsight instance.",
            )
        client = self._get_client()
        if client is None:
            return ("unconfigured", "Hindsight client is not configured.")
        try:
            version = await client.aget_version()
            ver_str = getattr(version, "version", None) or getattr(version, "api_version", None) or "online"
            return ("connected", f"Hindsight reachable ({ver_str})")
        except Exception as exc:
            status_code, msg = _classify_hindsight_error(exc)
            logger.warning("Hindsight health check %s: %s", status_code, msg)
            return (status_code, msg)
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    async def ensure_customer_bank(
        self,
        *,
        customer_id: str,
        customer_name: str,
        product: str,
        db: Optional[AsyncSession] = None,
    ) -> tuple[bool, Optional[str]]:
        """Create or update the isolated Hindsight memory bank for a customer."""
        bank_id = self.bank_id_for_customer(customer_id)
        client = self._get_client()
        if client is None:
            reason = "Hindsight not configured; bank creation skipped (degraded mode)."
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="create_bank",
                query_or_summary=f"Ensure bank for {customer_name}",
                result_count=0,
                status="degraded",
                error_detail=reason,
                latency_ms=0,
            )
            return False, reason

        started = time.perf_counter()
        try:
            await client.acreate_bank(
                bank_id=bank_id,
                name=f"RecallDesk Customer: {customer_name}",
                retain_mission=(
                    f"Track durable customer support facts for {customer_name} ({product}): "
                    "complaints, technical environment, troubleshooting attempts (success vs failed), "
                    "communication preferences, unresolved issues, escalations, and promises made."
                ),
                reflect_mission=(
                    "Synthesize accurate customer support context without inventing unverified outcomes. "
                    "Highlight failed troubleshooting steps to avoid repeating and successful solutions to consider."
                ),
            )
            elapsed = int((time.perf_counter() - started) * 1000)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="create_bank",
                query_or_summary=f"Bank ensured for {customer_name}",
                result_count=1,
                status="success",
                error_detail=None,
                latency_ms=elapsed,
            )
            return True, None
        except Exception as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            detail = safe_error_message(exc, "Failed to create Hindsight bank")
            logger.warning("Hindsight create_bank degraded for %s: %s", bank_id, detail)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="create_bank",
                query_or_summary=f"Ensure bank for {customer_name}",
                result_count=0,
                status="degraded",
                error_detail=detail,
                latency_ms=elapsed,
            )
            return False, detail
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    async def retain_memory(
        self,
        *,
        customer_id: str,
        content: str,
        context: str = "customer_support",
        tags: Optional[list[str]] = None,
        metadata: Optional[dict[str, Any]] = None,
        timestamp: Optional[str] = None,
        document_id: Optional[str] = None,
        update_mode: Optional[str] = None,
        db: Optional[AsyncSession] = None,
    ) -> MemoryRetainResponse:
        """Sanitize secrets and retain a meaningful customer fact in Hindsight."""
        bank_id = self.bank_id_for_customer(customer_id)
        sanitized, redacted = redact_sensitive_data(content)
        str_metadata = {str(k): str(v) for k, v in (metadata or {}).items()}
        str_metadata["customer_id"] = customer_id

        client = self._get_client()
        if client is None:
            reason = "Hindsight is not configured. Memory could not be retained to Hindsight."
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="retain",
                query_or_summary=sanitized[:180],
                result_count=0,
                status="degraded",
                error_detail=reason,
                latency_ms=0,
            )
            return MemoryRetainResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                retained=False,
                degraded=True,
                degraded_reason=reason,
                redacted_fields=redacted,
                sanitized_content=sanitized,
                latency_ms=0,
            )

        started = time.perf_counter()
        try:
            try:
                await client.aretain(
                    bank_id=bank_id,
                    content=sanitized,
                    timestamp=timestamp,
                    context=context,
                    document_id=document_id,
                    metadata=str_metadata,
                    tags=tags or [],
                    update_mode=update_mode,
                )
            except hs_exceptions.NotFoundException:
                await client.acreate_bank(
                    bank_id=bank_id,
                    name=f"RecallDesk Customer: {customer_id}",
                    retain_mission=(
                        "Track durable customer support facts: complaints, technical environment, "
                        "troubleshooting outcomes (success vs failed), preferences, and escalations."
                    ),
                    reflect_mission=(
                        "Synthesize accurate customer support context without inventing unverified outcomes."
                    ),
                )
                await client.aretain(
                    bank_id=bank_id,
                    content=sanitized,
                    timestamp=timestamp,
                    context=context,
                    document_id=document_id,
                    metadata=str_metadata,
                    tags=tags or [],
                    update_mode=update_mode,
                )
            elapsed = int((time.perf_counter() - started) * 1000)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="retain",
                query_or_summary=sanitized[:180],
                result_count=1,
                status="success",
                error_detail=None,
                latency_ms=elapsed,
            )
            return MemoryRetainResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                retained=True,
                degraded=False,
                degraded_reason=None,
                redacted_fields=redacted,
                sanitized_content=sanitized,
                latency_ms=elapsed,
            )
        except Exception as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            detail = safe_error_message(exc, "Hindsight retain failed")
            logger.warning("Hindsight aretain degraded for %s: %s", bank_id, detail)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="retain",
                query_or_summary=sanitized[:180],
                result_count=0,
                status="degraded",
                error_detail=detail,
                latency_ms=elapsed,
            )
            return MemoryRetainResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                retained=False,
                degraded=True,
                degraded_reason=detail,
                redacted_fields=redacted,
                sanitized_content=sanitized,
                latency_ms=elapsed,
            )
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    async def recall_memories(
        self,
        *,
        customer_id: str,
        query: str,
        budget: str = "mid",
        tags: Optional[list[str]] = None,
        max_tokens: int = 2048,
        db: Optional[AsyncSession] = None,
    ) -> MemoryRecallResponse:
        """Retrieve relevant historical memories from the customer's isolated Hindsight bank."""
        bank_id = self.bank_id_for_customer(customer_id)
        sanitized_query, _ = redact_sensitive_data(query)
        client = self._get_client()
        if client is None:
            reason = "Hindsight is not configured. Running in degraded mode without Hindsight recall."
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="recall",
                query_or_summary=sanitized_query,
                result_count=0,
                status="degraded",
                error_detail=reason,
                latency_ms=0,
            )
            return MemoryRecallResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                query=sanitized_query,
                source="degraded",
                degraded=True,
                degraded_reason=reason,
                latency_ms=0,
                results=[],
            )

        started = time.perf_counter()
        try:
            resp = await client.arecall(
                bank_id=bank_id,
                query=sanitized_query,
                budget=budget,
                max_tokens=max_tokens,
                tags=tags,
            )
            elapsed = int((time.perf_counter() - started) * 1000)
            items: list[RecalledMemoryItem] = []
            for r in getattr(resp, "results", []) or []:
                occurred = getattr(r, "occurred_start", None) or getattr(r, "mentioned_at", None)
                items.append(
                    RecalledMemoryItem(
                        text=getattr(r, "text", ""),
                        memory_type=str(getattr(r, "type", "experience") or "experience"),
                        tags=list(getattr(r, "tags", None) or []),
                        context=getattr(r, "context", None),
                        occurred_at=str(occurred) if occurred else None,
                        relevance=_extract_relevance(getattr(r, "scores", None)),
                        source="hindsight",
                    )
                )

            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="recall",
                query_or_summary=sanitized_query,
                result_count=len(items),
                status="success",
                error_detail=None,
                latency_ms=elapsed,
            )
            return MemoryRecallResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                query=sanitized_query,
                source="hindsight",
                degraded=False,
                degraded_reason=None,
                latency_ms=elapsed,
                results=items,
            )
        except Exception as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            detail = safe_error_message(exc, "Hindsight recall failed")
            logger.warning("Hindsight arecall degraded for %s: %s", bank_id, detail)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="recall",
                query_or_summary=sanitized_query,
                result_count=0,
                status="degraded",
                error_detail=detail,
                latency_ms=elapsed,
            )
            return MemoryRecallResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                query=sanitized_query,
                source="degraded",
                degraded=True,
                degraded_reason=detail,
                latency_ms=elapsed,
                results=[],
            )
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    async def reflect_memories(
        self,
        *,
        customer_id: str,
        query: str,
        budget: str = "mid",
        context: Optional[str] = None,
        include_facts: bool = True,
        db: Optional[AsyncSession] = None,
    ) -> MemoryReflectResponse:
        """Reason over accumulated Hindsight memories for a customer."""
        bank_id = self.bank_id_for_customer(customer_id)
        sanitized_query, _ = redact_sensitive_data(query)
        sanitized_context = redact_sensitive_data(context)[0] if context else None
        client = self._get_client()
        if client is None:
            reason = "Hindsight is not configured. Reflection unavailable in degraded mode."
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="reflect",
                query_or_summary=sanitized_query,
                result_count=0,
                status="degraded",
                error_detail=reason,
                latency_ms=0,
            )
            return MemoryReflectResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                query=sanitized_query,
                reflection_text="",
                based_on=[],
                source="degraded",
                degraded=True,
                degraded_reason=reason,
                latency_ms=0,
            )

        started = time.perf_counter()
        try:
            resp = await client.areflect(
                bank_id=bank_id,
                query=sanitized_query,
                budget=budget,
                context=sanitized_context,
                include_facts=include_facts,
            )
            elapsed = int((time.perf_counter() - started) * 1000)
            based_on_texts: list[str] = []
            based_on = getattr(resp, "based_on", None)
            if based_on is not None:
                for mem in getattr(based_on, "memories", None) or []:
                    txt = getattr(mem, "text", None) or str(mem)
                    if txt:
                        based_on_texts.append(txt)
            reflection_text = getattr(resp, "text", "") or ""
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="reflect",
                query_or_summary=sanitized_query,
                result_count=len(based_on_texts) or (1 if reflection_text else 0),
                status="success",
                error_detail=None,
                latency_ms=elapsed,
            )
            return MemoryReflectResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                query=sanitized_query,
                reflection_text=reflection_text,
                based_on=based_on_texts,
                source="hindsight",
                degraded=False,
                degraded_reason=None,
                latency_ms=elapsed,
            )
        except Exception as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            detail = safe_error_message(exc, "Hindsight reflect failed")
            logger.warning("Hindsight areflect degraded for %s: %s", bank_id, detail)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="reflect",
                query_or_summary=sanitized_query,
                result_count=0,
                status="degraded",
                error_detail=detail,
                latency_ms=elapsed,
            )
            return MemoryReflectResponse(
                customer_id=customer_id,
                bank_id=bank_id,
                query=sanitized_query,
                reflection_text="",
                based_on=[],
                source="degraded",
                degraded=True,
                degraded_reason=detail,
                latency_ms=elapsed,
            )
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    async def list_bank_memories(
        self,
        *,
        customer_id: str,
        limit: int = 50,
        search_query: Optional[str] = None,
    ) -> tuple[list[RecalledMemoryItem], bool, Optional[str]]:
        """List stored memory units directly from the customer's Hindsight bank."""
        bank_id = self.bank_id_for_customer(customer_id)
        sanitized_search = redact_sensitive_data(search_query)[0] if search_query else None
        client = self._get_client()
        if client is None:
            return [], True, "Hindsight is not configured."
        try:
            resp = await client.alist_memories(
                bank_id=bank_id,
                limit=limit,
                search_query=sanitized_search,
            )
            items: list[RecalledMemoryItem] = []
            for unit in getattr(resp, "items", []) or []:
                dt = getattr(unit, "occurred_start", None) or getattr(unit, "var_date", None)
                items.append(
                    RecalledMemoryItem(
                        text=getattr(unit, "text", ""),
                        memory_type=str(getattr(unit, "fact_type", "experience") or "experience"),
                        tags=list(getattr(unit, "tags", None) or []),
                        context=getattr(unit, "context", None),
                        occurred_at=str(dt) if dt else None,
                        relevance=None,
                        source="hindsight",
                    )
                )
            return items, False, None
        except Exception as exc:
            detail = safe_error_message(exc, "Failed to list Hindsight memories")
            return [], True, detail
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    async def delete_customer_bank(
        self,
        *,
        customer_id: str,
        db: Optional[AsyncSession] = None,
    ) -> tuple[bool, Optional[str]]:
        """Delete a customer's Hindsight memory bank (privacy/GDPR reset)."""
        bank_id = self.bank_id_for_customer(customer_id)
        client = self._get_client()
        if client is None:
            reason = "Hindsight is not configured; cannot delete remote bank."
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="delete_bank",
                query_or_summary="Privacy bank deletion requested",
                result_count=0,
                status="degraded",
                error_detail=reason,
                latency_ms=0,
            )
            return False, reason
        started = time.perf_counter()
        try:
            await client.adelete_bank(bank_id=bank_id)
            elapsed = int((time.perf_counter() - started) * 1000)
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="delete_bank",
                query_or_summary="Customer memory bank deleted",
                result_count=1,
                status="success",
                error_detail=None,
                latency_ms=elapsed,
            )
            return True, None
        except Exception as exc:
            elapsed = int((time.perf_counter() - started) * 1000)
            detail = safe_error_message(exc, "Failed to delete Hindsight bank")
            await self._log_event(
                db,
                customer_id=customer_id,
                bank_id=bank_id,
                operation="delete_bank",
                query_or_summary="Customer memory bank deletion failed",
                result_count=0,
                status="degraded",
                error_detail=detail,
                latency_ms=elapsed,
            )
            return False, detail
        finally:
            if self._injected_client is None and hasattr(client, "aclose"):
                try:
                    await client.aclose()
                except Exception:
                    pass

    @staticmethod
    async def get_recent_logs(
        db: AsyncSession, customer_id: Optional[str] = None, limit: int = 40
    ) -> list[MemoryEventLog]:
        stmt = select(MemoryEventLog).order_by(desc(MemoryEventLog.created_at)).limit(limit)
        if customer_id:
            stmt = (
                select(MemoryEventLog)
                .where(MemoryEventLog.customer_id == customer_id)
                .order_by(desc(MemoryEventLog.created_at))
                .limit(limit)
            )
        res = await db.execute(stmt)
        return list(res.scalars().all())
