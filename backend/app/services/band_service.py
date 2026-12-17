"""Official Band AI (band-sdk / band_rest) Tier-2 escalation & room integration."""

from __future__ import annotations

import logging
from typing import Any, Optional

import httpx
from band_rest import (
    AsyncRestClient,
    ChatEventRequest,
    ChatRoomRequest,
    ForbiddenError,
    UnauthorizedError,
)
from band_rest.core.api_error import ApiError

from ..config import Settings, get_settings
from ..utils.security import redact_sensitive_data, safe_error_message

logger = logging.getLogger(__name__)


def _classify_band_error(exc: Exception) -> tuple[str, str]:
    """Map Band REST / HTTP exceptions to explicit service health categories."""
    detail = safe_error_message(exc, "Unable to reach Band AI platform")
    status_code = getattr(exc, "status_code", None)
    if isinstance(exc, (UnauthorizedError, ForbiddenError)) or status_code in (401, 403):
        return ("authentication_failure", f"Band AI authentication failed: {detail}")
    if isinstance(exc, (httpx.ConnectError, httpx.TimeoutException, TimeoutError, ConnectionError, OSError)):
        return ("connection_failure", f"Band AI connection failed: {detail}")
    if isinstance(exc, ApiError):
        return ("service_error", f"Band AI service error: {detail}")
    lower = detail.lower()
    if any(tok in lower for tok in ("401", "403", "unauthorized", "forbidden", "invalid api key")):
        return ("authentication_failure", f"Band AI authentication failed: {detail}")
    if any(tok in lower for tok in ("timeout", "timed out", "connect", "dns", "network")):
        return ("connection_failure", f"Band AI connection failed: {detail}")
    return ("service_error", f"Band AI service error: {detail}")


class BandService:
    """Modular Tier-2 multi-agent room escalation backed by official band-client-rest."""

    def __init__(
        self,
        settings: Optional[Settings] = None,
        client: Optional[Any] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._injected_client = client

    def _get_client(self) -> Optional[Any]:
        if self._injected_client is not None:
            return self._injected_client
        if not self.settings.band_configured:
            return None
        return AsyncRestClient(
            base_url=self.settings.band_api_url.rstrip("/"),
            api_key=self.settings.band_api_key.strip(),
            timeout=self.settings.band_timeout_seconds,
        )

    async def check_health(self) -> tuple[str, str]:
        """Verify live Band AI agent authentication and connectivity."""
        if self._injected_client is None and not self.settings.band_configured:
            return (
                "unconfigured",
                "BAND_API_KEY is not configured. Awaiting Band AI agent credentials; Tier-2 escalations stay local.",
            )
        client = self._get_client()
        if client is None:
            return ("unconfigured", "Band AI client is not configured.")
        try:
            me = await client.agent_api_identity.get_agent_me()
            agent_data = getattr(me, "data", None)
            handle = getattr(agent_data, "handle", None) or getattr(agent_data, "display_name", None) or "authenticated"
            return ("connected", f"Band AI agent connected (@{handle})")
        except Exception as exc:
            status_code, msg = _classify_band_error(exc)
            logger.warning("Band AI health check %s: %s", status_code, msg)
            return (status_code, msg)

    async def escalate_to_room(
        self,
        *,
        customer_id: str,
        customer_name: str,
        product: str,
        ticket_id: Optional[str],
        reason: str,
        failed_steps: list[str],
        successful_steps: list[str],
        reflection_summary: Optional[str] = None,
    ) -> dict[str, Any]:
        """Post a sanitized Tier-2 escalation brief & task to a Band AI collaboration room."""
        raw_summary = (
            f"Tier-2 Escalation for {customer_name} ({customer_id}) on {product}"
            + (f" [Ticket {ticket_id}]" if ticket_id else "")
            + f"\nReason: {reason}"
            + f"\nFailed steps to avoid: {', '.join(failed_steps) or 'None'}"
            + f"\nPreviously worked solutions: {', '.join(successful_steps) or 'None'}"
            + (f"\nHindsight reflection: {reflection_summary}" if reflection_summary else "")
        )
        sanitized_summary, redacted = redact_sensitive_data(raw_summary)

        client = self._get_client()
        if client is None:
            return {
                "sent": False,
                "status": "unconfigured",
                "chat_id": None,
                "task_id": None,
                "detail": "BAND_API_KEY is not configured. Escalation recorded locally and awaiting Band AI credentials.",
                "sanitized_summary": sanitized_summary,
                "redacted_fields": redacted,
            }

        try:
            chat_id = self.settings.band_escalation_chat_id.strip() or None
            if not chat_id:
                room_title = redact_sensitive_data(
                    f"RecallDesk Tier-2: {customer_name} ({ticket_id or product})"
                )[0][:120]
                created_chat = await client.agent_api_chats.create_agent_chat(
                    chat=ChatRoomRequest(title=room_title)
                )
                chat_obj = getattr(created_chat, "data", created_chat)
                chat_id = str(getattr(chat_obj, "id", "") or "")

            if not chat_id:
                return {
                    "sent": False,
                    "status": "service_error",
                    "chat_id": None,
                    "task_id": None,
                    "detail": "Band AI did not return a chat room ID.",
                    "sanitized_summary": sanitized_summary,
                    "redacted_fields": redacted,
                }

            await client.agent_api_events.create_agent_chat_event(
                chat_id=chat_id,
                event=ChatEventRequest(
                    message_type="attention",
                    content=sanitized_summary,
                    metadata={
                        "source": "recalldesk_ai",
                        "customer_id": customer_id,
                        "ticket_id": ticket_id or "",
                        "product": product,
                    },
                ),
            )

            task_resp = await client.agent_api_chat_tasks.create_chat_task(
                chat_id=chat_id,
                subject=redact_sensitive_data(
                    f"Tier-2 Triage: {customer_name} — {ticket_id or product}"
                )[0][:140],
                detail=sanitized_summary,
            )
            task_obj = getattr(task_resp, "data", task_resp)
            task_id = str(getattr(task_obj, "id", "") or "") or None

            return {
                "sent": True,
                "status": "connected",
                "chat_id": chat_id,
                "task_id": task_id,
                "detail": f"Escalation posted to Band AI room {chat_id}.",
                "sanitized_summary": sanitized_summary,
                "redacted_fields": redacted,
            }
        except Exception as exc:
            status_code, msg = _classify_band_error(exc)
            logger.warning("Band AI escalation %s: %s", status_code, msg)
            return {
                "sent": False,
                "status": status_code,
                "chat_id": None,
                "task_id": None,
                "detail": msg,
                "sanitized_summary": sanitized_summary,
                "redacted_fields": redacted,
            }
