"""End-to-end AI support workflow, customer brief, timeline, and memory comparison service."""

from __future__ import annotations

import json
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..database import Conversation, Customer, Message, Ticket, TroubleshootingAttempt
from ..schemas import (
    ComparisonHighlights,
    ConversationCreate,
    ConversationOut,
    CustomerBriefOut,
    MemoryComparisonResponse,
    MemoryTimelineEvent,
    MessageOut,
    ProblemAnalysis,
    RecalledMemoryItem,
    SupportMessageRequest,
    SupportMessageResponse,
)
from ..utils.security import redact_sensitive_data
from .hindsight_service import HindsightMemoryService
from .llm_service import LLMService
from .sentiment_service import SentimentService


def _safe_json_loads(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return default


def _as_utc(dt: datetime) -> datetime:
    """Normalize naive SQLite datetimes and offset-aware datetimes to UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


_QUOTED_STEP_RE = re.compile(r"['\"]([^'\"]{4,140})['\"]")
_AVOIDED_CLAUSE_RE = re.compile(
    r"Avoided failed steps:\s*(.+?)(?:\.\s*Candidate successful solutions referenced:|$)",
    re.IGNORECASE,
)
_FAILED_MARKERS = (
    "failed",
    "did not work",
    "didn't work",
    "didn't help",
    "did not resolve",
    "unsuccessful",
    "avoid repeating",
)
_MISSING_MODULE_RE = re.compile(
    r"ModuleNotFoundError\s*:\s*No module named\s+['\"]([A-Za-z_][\w.]*)['\"]",
    re.IGNORECASE,
)
_RELEVANCE_STOP_WORDS = {
    "the", "and", "for", "with", "from", "that", "this", "when", "what", "where",
    "issue", "error", "problem", "failed", "failure", "customer", "application", "app",
}


def _attempt_relevance(
    text: str, issue_category: str, attempt: TroubleshootingAttempt
) -> float:
    """Score whether a prior outcome applies to this error; unrelated same-user history is not enough."""
    summary = f"{attempt.problem_summary} {attempt.solution_step}".lower()
    module_match = _MISSING_MODULE_RE.search(text)
    if module_match:
        module = module_match.group(1).split(".", 1)[0].lower()
        if module not in summary:
            return 0.0
        return 3.0 if attempt.issue_category == issue_category else 2.0

    if attempt.issue_category != issue_category:
        return 0.0
    tokens = {
        word for word in re.findall(r"[a-z0-9_.+-]+", text.lower())
        if len(word) > 2 and word not in _RELEVANCE_STOP_WORDS
    }
    summary_tokens = {
        word for word in re.findall(r"[a-z0-9_.+-]+", attempt.problem_summary.lower())
        if len(word) > 2 and word not in _RELEVANCE_STOP_WORDS
    }
    overlap = len(tokens & summary_tokens) / max(len(tokens), 1)
    return 1.0 + overlap if overlap > 0 else 0.0


def _extract_outcome_steps_from_memories(
    recalled_memories: list[RecalledMemoryItem],
) -> tuple[list[str], list[str], list[str]]:
    """Extract (failed_steps, successful_steps, unverified_steps) from recalled Hindsight memories."""
    failed: list[str] = []
    succeeded: list[str] = []
    unverified: list[str] = []

    for m in recalled_memories:
        text = (m.text or "").strip()
        if not text:
            continue
        lower = text.lower()
        tags = {t.lower() for t in (m.tags or [])}
        upper = text.upper()

        if m.context == "support_interaction" or "avoided failed steps:" in lower:
            avoided_match = _AVOIDED_CLAUSE_RE.search(text)
            if avoided_match:
                raw_avoided = avoided_match.group(1).strip()
                if raw_avoided.lower() != "none":
                    for part in raw_avoided.split(","):
                        step = part.strip().rstrip(".")
                        if step and step.lower() != "none":
                            failed.append(step)
            continue

        if "confirmed resolution" in lower or "successful_resolution" in tags:
            quoted = _QUOTED_STEP_RE.search(text)
            if quoted:
                succeeded.append(quoted.group(1).strip())
            continue

        if (
            "suggested (unverified)" in lower
            or "suggested unverified" in lower
            or "suggested_unverified" in tags
            or "reset to suggested" in lower
        ):
            quoted = _QUOTED_STEP_RE.search(text)
            if quoted:
                unverified.append(quoted.group(1).strip())
            continue

        if "failed troubleshooting" in lower or "failed resolution" in lower or "failed_solution" in tags:
            quoted = _QUOTED_STEP_RE.search(text)
            if quoted:
                failed.append(quoted.group(1).strip())
                continue

        if any(marker in lower for marker in _FAILED_MARKERS) and not upper.startswith("CONFIRMED"):
            quoted = _QUOTED_STEP_RE.search(text)
            if quoted:
                failed.append(quoted.group(1).strip())
            else:
                snippet = text.split(".")[0].strip()
                if len(snippet) > 120:
                    snippet = snippet[:117].rstrip() + "..."
                if snippet:
                    failed.append(snippet)

    return (
        list(dict.fromkeys(failed)),
        list(dict.fromkeys(succeeded)),
        list(dict.fromkeys(unverified)),
    )


def message_to_schema(msg: Message) -> MessageOut:
    recalled_raw = _safe_json_loads(msg.recalled_memories_json, [])
    recalled = [RecalledMemoryItem(**item) for item in recalled_raw if isinstance(item, dict)]
    actions = _safe_json_loads(msg.suggested_actions_json, [])
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        customer_id=msg.customer_id,
        sender=msg.sender,
        content=msg.content,
        sentiment_label=msg.sentiment_label,
        sentiment_score=msg.sentiment_score,
        issue_category=msg.issue_category,
        severity=msg.severity,
        recalled_memories=recalled,
        hindsight_retained=msg.hindsight_retained,
        hindsight_degraded=msg.hindsight_degraded,
        suggested_actions=actions,
        created_at=msg.created_at,
    )


def conversation_to_schema(conv: Conversation) -> ConversationOut:
    return ConversationOut(
        id=conv.id,
        customer_id=conv.customer_id,
        ticket_id=conv.ticket_id,
        title=conv.title,
        channel=conv.channel,
        status=conv.status,
        summary=conv.summary,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[message_to_schema(m) for m in conv.messages],
    )


class ConversationService:
    """Orchestrates the 9-step memory-driven AI customer support workflow."""

    def __init__(
        self,
        memory_service: Optional[HindsightMemoryService] = None,
        llm_service: Optional[LLMService] = None,
    ) -> None:
        self.memory_service = memory_service or HindsightMemoryService()
        self.llm_service = llm_service or LLMService()

    async def list_conversations(
        self, db: AsyncSession, customer_id: Optional[str] = None
    ) -> list[ConversationOut]:
        stmt = (
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .order_by(desc(Conversation.updated_at))
        )
        if customer_id:
            stmt = stmt.where(Conversation.customer_id == customer_id)
        res = await db.execute(stmt)
        return [conversation_to_schema(c) for c in res.scalars().all()]

    async def get_conversation(self, db: AsyncSession, conversation_id: str) -> Optional[ConversationOut]:
        stmt = (
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(Conversation.id == conversation_id)
        )
        res = await db.execute(stmt)
        conv = res.scalar_one_or_none()
        return conversation_to_schema(conv) if conv else None

    async def create_conversation(
        self, db: AsyncSession, payload: ConversationCreate
    ) -> Optional[ConversationOut]:
        cust_res = await db.execute(select(Customer).where(Customer.id == payload.customer_id))
        if not cust_res.scalar_one_or_none():
            return None
        conv = Conversation(
            id=f"CONV-{uuid.uuid4().hex[:6].upper()}",
            customer_id=payload.customer_id,
            ticket_id=payload.ticket_id,
            title=payload.title,
            channel=payload.channel,
            status="Active",
        )
        db.add(conv)
        await db.commit()
        return await self.get_conversation(db, conv.id)

    async def _analyze_problem(
        self,
        db: AsyncSession,
        customer: Customer,
        text: str,
        recalled_memories: list[RecalledMemoryItem],
    ) -> ProblemAnalysis:
        # Check prior tickets and attempts for recurring patterns
        tickets_res = await db.execute(select(Ticket).where(Ticket.customer_id == customer.id))
        tickets = list(tickets_res.scalars().all())

        attempts_res = await db.execute(
            select(TroubleshootingAttempt).where(TroubleshootingAttempt.customer_id == customer.id)
        )
        attempts = list(attempts_res.scalars().all())

        initial_cls = SentimentService.analyze(text, is_recurring=False)
        matching_tickets = [t for t in tickets if t.category == initial_cls.issue_category]
        unresolved_tickets = [t for t in tickets if t.status in ("Open", "In Progress", "Escalated")]

        # Detect recurrence from ticket history, customer count, or Hindsight memories
        memory_text_blob = " ".join(m.text.lower() for m in recalled_memories)
        is_recurring = (
            len(matching_tickets) >= 1
            or customer.recurring_issue_count >= 1
            or ("again" in text.lower() and (len(tickets) > 0 or len(recalled_memories) > 0))
            or ("failed" in memory_text_blob and initial_cls.issue_category.split()[0].lower() in memory_text_blob)
        )

        final_cls = SentimentService.analyze(text, is_recurring=is_recurring)

        latest_outcome_by_step = self._latest_attempt_outcomes(attempts)

        db_failed_steps: list[str] = []
        db_successful_steps: list[str] = []
        db_unverified_steps: list[str] = []

        relevant_latest = [
            (outcome, attempt, _attempt_relevance(text, final_cls.issue_category, attempt))
            for outcome, attempt in latest_outcome_by_step.values()
        ]
        relevant_latest = [entry for entry in relevant_latest if entry[2] > 0]
        # Order by issue/error similarity first, then latest verification time.
        relevant_latest.sort(
            key=lambda entry: (
                entry[2],
                _as_utc(entry[1].verified_at or entry[1].created_at),
            ),
            reverse=True,
        )
        for outcome, att, _score in relevant_latest:
            if outcome == "failed":
                db_failed_steps.append(att.solution_step)
            elif outcome == "success":
                db_successful_steps.append(att.solution_step)
            elif outcome == "suggested":
                db_unverified_steps.append(att.solution_step)

        hs_failed, hs_succeeded, hs_unverified = _extract_outcome_steps_from_memories(recalled_memories)

        # Never allow a verified working solution to be falsely classified as failed,
        # and never treat a verified failed step as a candidate working solution.
        db_failed_lower = {s.lower() for s in db_failed_steps}
        successful_steps = list(
            dict.fromkeys(
                s for s in (db_successful_steps + hs_succeeded) if s.lower() not in db_failed_lower
            )
        )
        success_lower = {s.lower() for s in successful_steps}
        failed_steps = list(
            dict.fromkeys(
                db_failed_steps + [s for s in hs_failed if s.lower() not in success_lower]
            )
        )
        failed_lower = {s.lower() for s in failed_steps}
        unverified_steps = list(
            dict.fromkeys(
                s
                for s in (db_unverified_steps + hs_unverified)
                if s.lower() not in success_lower and s.lower() not in failed_lower
            )
        )

        escalation_recommended = (
            final_cls.severity == "Critical"
            or (is_recurring and len(matching_tickets) >= 2)
            or (is_recurring and final_cls.sentiment_label in ("Frustrated", "Critical"))
            or len(failed_steps) >= 3
        )
        escalation_reason = None
        if escalation_recommended:
            if len(failed_steps) >= 3:
                escalation_reason = f"{len(failed_steps)} prior troubleshooting attempts failed"
            elif len(matching_tickets) >= 2:
                escalation_reason = f"Repeated {final_cls.issue_category} incidents ({len(matching_tickets)} tickets)"
            else:
                escalation_reason = f"High-severity {final_cls.sentiment_label.lower()} recurring complaint"

        return ProblemAnalysis(
            issue_category=final_cls.issue_category,
            severity=final_cls.severity,
            sentiment_label=final_cls.sentiment_label,
            sentiment_score=final_cls.sentiment_score,
            is_recurring=is_recurring,
            has_unresolved_issue=len(unresolved_tickets) > 0,
            escalation_recommended=escalation_recommended,
            escalation_reason=escalation_reason,
            avoided_failed_steps=failed_steps,
            candidate_successful_solutions=successful_steps,
            unverified_suggested_steps=unverified_steps,
        )

    async def handle_support_message(
        self, db: AsyncSession, payload: SupportMessageRequest
    ) -> Optional[SupportMessageResponse]:
        """Execute the full 9-step RecallDesk AI support workflow."""
        started = time.perf_counter()

        # STEP 1: Identify customer & conversation
        cust_res = await db.execute(select(Customer).where(Customer.id == payload.customer_id))
        customer = cust_res.scalar_one_or_none()
        if not customer:
            return None

        sanitized_user_msg, redacted_fields = redact_sensitive_data(payload.message)

        conv: Optional[Conversation] = None
        if payload.conversation_id:
            conv_res = await db.execute(
                select(Conversation)
                .options(selectinload(Conversation.messages))
                .where(
                    Conversation.id == payload.conversation_id,
                    Conversation.customer_id == customer.id,
                )
            )
            conv = conv_res.scalar_one_or_none()

        if conv is None:
            conv = Conversation(
                id=f"CONV-{uuid.uuid4().hex[:6].upper()}",
                customer_id=customer.id,
                ticket_id=payload.ticket_id,
                title=sanitized_user_msg[:72] + ("..." if len(sanitized_user_msg) > 72 else ""),
                channel=payload.channel,
                status="Active",
            )
            db.add(conv)
            recent_turns: list[tuple[str, str]] = []
        else:
            recent_turns = [(m.sender, m.content) for m in conv.messages]

        # STEP 2: Retrieve relevant memories from Hindsight (recall + reflect)
        recall_resp = await self.memory_service.recall_memories(
            customer_id=customer.id,
            query=sanitized_user_msg,
            budget="mid",
            max_tokens=2048,
            db=db,
        )
        reflect_resp = await self.memory_service.reflect_memories(
            customer_id=customer.id,
            query=(
                f"Given customer {customer.name}'s message '{sanitized_user_msg[:220]}', "
                "summarize past similar issues, failed troubleshooting steps to avoid, "
                "previously successful solutions, and communication preferences."
            ),
            budget="low",
            context=f"Product: {customer.product}",
            include_facts=True,
            db=db,
        )

        hindsight_degraded = recall_resp.degraded
        hindsight_operations_degraded = recall_resp.degraded or reflect_resp.degraded
        degraded_reason = recall_resp.degraded_reason or reflect_resp.degraded_reason
        hindsight_reflection = reflect_resp.reflection_text if not reflect_resp.degraded else None

        # STEP 3: Analyze current problem
        analysis = await self._analyze_problem(
            db, customer, sanitized_user_msg, recall_resp.results
        )
        attempt_rows = (await db.execute(
            select(TroubleshootingAttempt)
            .where(TroubleshootingAttempt.customer_id == customer.id)
            .order_by(desc(TroubleshootingAttempt.created_at))
        )).scalars().all()
        latest_local_outcomes = self._latest_attempt_outcomes(attempt_rows)
        relevant_local_outcomes = [
            attempt
            for _outcome, attempt in latest_local_outcomes.values()
            if _attempt_relevance(sanitized_user_msg, analysis.issue_category, attempt) > 0
        ]
        relevant_local_outcomes.sort(
            key=lambda attempt: _as_utc(attempt.verified_at or attempt.created_at),
            reverse=True,
        )
        relevant_local_outcomes = relevant_local_outcomes[:12]
        local_outcome_memories = [
            RecalledMemoryItem(
                text=(
                    f"{a.outcome.upper()} troubleshooting outcome for {a.issue_category}: "
                    f"'{a.solution_step}' — {a.problem_summary}. {a.notes or ''}"
                ).strip(),
                memory_type="troubleshooting_outcome",
                tags=["troubleshooting", a.outcome, a.issue_category.lower().replace(" ", "_")],
                context="troubleshooting_outcome",
                occurred_at=(a.verified_at or a.created_at).isoformat(),
                source="local_audit",
            )
            for a in relevant_local_outcomes
        ]
        recalled_memories = recall_resp.results + local_outcome_memories

        # STEP 4: Generate personalized response
        tech_env = _safe_json_loads(customer.tech_environment_json, {})
        known_prefs = _safe_json_loads(customer.known_preferences_json, [])

        ai_text, suggested_actions, llm_mode = await self.llm_service.generate_support_response(
            customer_name=customer.name,
            product=customer.product,
            communication_preference=customer.communication_preference,
            known_preferences=known_prefs,
            tech_environment=tech_env,
            customer_message=sanitized_user_msg,
            analysis=analysis,
            recalled_memories=recalled_memories,
            hindsight_reflection=hindsight_reflection,
            hindsight_degraded=hindsight_degraded,
            recent_turns=recent_turns,
        )

        # STEP 5: Persist customer message & AI message
        cust_msg = Message(
            id=f"MSG-{uuid.uuid4().hex[:8].upper()}",
            conversation_id=conv.id,
            customer_id=customer.id,
            sender="customer",
            content=sanitized_user_msg,
            sentiment_label=analysis.sentiment_label,
            sentiment_score=analysis.sentiment_score,
            issue_category=analysis.issue_category,
            severity=analysis.severity,
            recalled_memories_json="[]",
            hindsight_retained=False,
            hindsight_degraded=hindsight_degraded,
            suggested_actions_json="[]",
        )
        db.add(cust_msg)

        # STEP 6: Extract meaningful facts and retain in Hindsight (not raw noisy transcript alone)
        extracted_fact = (
            f"Support interaction ({analysis.issue_category}, severity={analysis.severity}, "
            f"sentiment={analysis.sentiment_label}, recurring={analysis.is_recurring}): "
            f"Customer reported: '{sanitized_user_msg}'. "
            f"Avoided failed steps: {', '.join(analysis.avoided_failed_steps) or 'None'}. "
            f"Candidate successful solutions referenced: {', '.join(analysis.candidate_successful_solutions) or 'None'}."
        )
        retain_resp = await self.memory_service.retain_memory(
            customer_id=customer.id,
            content=extracted_fact,
            context="support_interaction",
            tags=[
                "interaction",
                analysis.issue_category.lower().replace(" ", "_"),
                analysis.sentiment_label.lower(),
            ],
            metadata={"conversation_id": conv.id, "severity": analysis.severity},
            db=db,
        )
        all_redacted = list(dict.fromkeys(redacted_fields + retain_resp.redacted_fields))

        ai_msg = Message(
            id=f"MSG-{uuid.uuid4().hex[:8].upper()}",
            conversation_id=conv.id,
            customer_id=customer.id,
            sender="ai",
            content=ai_text,
            sentiment_label=analysis.sentiment_label,
            sentiment_score=analysis.sentiment_score,
            issue_category=analysis.issue_category,
            severity=analysis.severity,
            recalled_memories_json=json.dumps([m.model_dump() for m in recalled_memories]),
            hindsight_retained=retain_resp.retained,
            hindsight_degraded=hindsight_operations_degraded or retain_resp.degraded,
            suggested_actions_json=json.dumps(suggested_actions),
        )
        db.add(ai_msg)

        # STEP 8: Update customer profile & conversation summary
        customer.sentiment_label = analysis.sentiment_label
        customer.sentiment_score = analysis.sentiment_score
        if analysis.is_recurring:
            customer.recurring_issue_count = max(1, customer.recurring_issue_count)
        conv.summary = (
            f"{analysis.issue_category} ({analysis.severity}) — "
            f"{'Recurring issue' if analysis.is_recurring else 'New issue'}"
        )
        conv.updated_at = datetime.now(timezone.utc)
        if analysis.escalation_recommended:
            conv.status = "Escalated"

        await db.commit()
        await db.refresh(cust_msg)
        await db.refresh(ai_msg)

        elapsed = int((time.perf_counter() - started) * 1000)
        return SupportMessageResponse(
            conversation_id=conv.id,
            ticket_id=conv.ticket_id,
            customer_message=message_to_schema(cust_msg),
            ai_message=message_to_schema(ai_msg),
            analysis=analysis,
            recalled_memories=recalled_memories,
            hindsight_reflection=hindsight_reflection,
            hindsight_status="degraded" if (hindsight_operations_degraded or retain_resp.degraded) else "connected",
            degraded_reason=degraded_reason or retain_resp.degraded_reason,
            retained_facts=[retain_resp.sanitized_content] if retain_resp.retained else [],
            redacted_fields=all_redacted,
            llm_mode="groq" if llm_mode == "groq" else "fallback_template",
            latency_ms=elapsed,
        )

    @staticmethod
    def _latest_attempt_outcomes(
        attempts: list[TroubleshootingAttempt],
    ) -> dict[str, tuple[str, TroubleshootingAttempt]]:
        """Resolve each troubleshooting step to its latest chronological outcome."""
        ordered = sorted(attempts, key=lambda a: _as_utc(a.verified_at or a.created_at))
        latest: dict[str, tuple[str, TroubleshootingAttempt]] = {}
        for att in ordered:
            latest[att.solution_step.strip().lower()] = (att.outcome, att)
        return latest

    async def build_customer_brief(
        self, db: AsyncSession, customer_id: str
    ) -> Optional[CustomerBriefOut]:
        """Generate Feature 6: Memory-Powered Customer Brief before a support interaction."""
        cust_res = await db.execute(select(Customer).where(Customer.id == customer_id))
        customer = cust_res.scalar_one_or_none()
        if not customer:
            return None

        tickets_res = await db.execute(
            select(Ticket).where(Ticket.customer_id == customer_id).order_by(desc(Ticket.created_at))
        )
        tickets = list(tickets_res.scalars().all())

        attempts_res = await db.execute(
            select(TroubleshootingAttempt)
            .where(TroubleshootingAttempt.customer_id == customer_id)
            .order_by(desc(TroubleshootingAttempt.created_at))
        )
        attempts = list(attempts_res.scalars().all())

        reflect_resp = await self.memory_service.reflect_memories(
            customer_id=customer.id,
            query=(
                f"Generate a concise pre-call support briefing for {customer.name} ({customer.product}): "
                "summarize previous issues, failed troubleshooting steps, successful solutions, and preferences."
            ),
            budget="low",
            include_facts=True,
            db=db,
        )

        unresolved = next((t for t in tickets if t.status in ("Open", "In Progress", "Escalated")), None)
        latest_outcomes = self._latest_attempt_outcomes(attempts)
        failed = list(dict.fromkeys(att.solution_step for outcome, att in latest_outcomes.values() if outcome == "failed"))
        failed_lower = {s.lower() for s in failed}
        successful = list(
            dict.fromkeys(
                att.solution_step
                for outcome, att in latest_outcomes.values()
                if outcome == "success" and att.solution_step.strip().lower() not in failed_lower
            )
        )
        previous_issues = [f"[{t.status}] {t.title} ({t.category})" for t in tickets[:5]]

        recurring_warning = None
        if customer.recurring_issue_count >= 2 or any(t.is_recurring for t in tickets):
            recurring_warning = (
                f"Recurring issue pattern detected ({customer.recurring_issue_count} recurring incidents). "
                "Avoid repeating failed steps and consider proactive Tier-2 escalation if unresolved."
            )

        if successful and unresolved:
            next_action = f"Confirm if symptoms match earlier incident and verify candidate resolution: {successful[0]}"
        elif unresolved and failed:
            next_action = f"Skip failed steps ({', '.join(failed[:2])}) and run targeted Tier-2 diagnostics for '{unresolved.title}'."
        elif unresolved:
            next_action = f"Follow up directly on open ticket {unresolved.id}: {unresolved.title}."
        else:
            next_action = "Review customer preferences and check proactively on recent product stability."

        return CustomerBriefOut(
            customer_id=customer.id,
            customer_name=customer.name,
            product=customer.product,
            previous_issues=previous_issues,
            latest_unresolved_complaint=f"{unresolved.id}: {unresolved.title}" if unresolved else None,
            known_preferences=_safe_json_loads(customer.known_preferences_json, []),
            communication_preference=customer.communication_preference,
            previous_successful_solutions=successful,
            failed_solutions_to_avoid=failed,
            sentiment_label=customer.sentiment_label,
            sentiment_score=customer.sentiment_score,
            recurring_warning=recurring_warning,
            recommended_next_action=next_action,
            hindsight_reflection=reflect_resp.reflection_text if not reflect_resp.degraded else None,
            hindsight_degraded=reflect_resp.degraded,
            generated_at=datetime.now(timezone.utc),
        )

    async def get_memory_timeline(
        self, db: AsyncSession, customer_id: str
    ) -> list[MemoryTimelineEvent]:
        """Build Feature 2: Customer Memory Timeline combining Hindsight units and verified logs."""
        events: list[MemoryTimelineEvent] = []

        # 1. Fetch actual Hindsight memories if connected
        hs_items, hs_degraded, _ = await self.memory_service.list_bank_memories(
            customer_id=customer_id, limit=40
        )
        if not hs_degraded:
            for idx, item in enumerate(hs_items):
                dt = datetime.now(timezone.utc)
                if item.occurred_at:
                    try:
                        dt = _as_utc(datetime.fromisoformat(item.occurred_at.replace("Z", "+00:00")))
                    except ValueError:
                        pass
                events.append(
                    MemoryTimelineEvent(
                        id=f"hs-{idx}",
                        date=dt,
                        title=f"Hindsight Memory ({item.context or item.memory_type})",
                        description=item.text,
                        category=", ".join(item.tags) if item.tags else item.memory_type,
                        event_type="hindsight_memory",
                        source="hindsight",
                        relevance=item.relevance,
                    )
                )

        # 2. Structured Ticket events
        tickets_res = await db.execute(select(Ticket).where(Ticket.customer_id == customer_id))
        for t in tickets_res.scalars().all():
            events.append(
                MemoryTimelineEvent(
                    id=f"tkt-{t.id}",
                    date=_as_utc(t.created_at),
                    title=f"Ticket {t.id}: {t.title}",
                    description=t.description + (f" | Resolution: {t.resolution_summary}" if t.resolution_summary else ""),
                    category=t.category,
                    event_type="escalation" if t.status == "Escalated" else "complaint",
                    source="ticket_record",
                    relevance=1.0 if t.status != "Resolved" else 0.85,
                )
            )

        # 3. Verified Troubleshooting attempts
        attempts_res = await db.execute(
            select(TroubleshootingAttempt).where(TroubleshootingAttempt.customer_id == customer_id)
        )
        for a in attempts_res.scalars().all():
            if a.outcome == "success":
                etype = "resolution"
                prefix = "Resolution Worked"
            elif a.outcome == "failed":
                etype = "failed_attempt"
                prefix = "Troubleshooting Failed"
            else:
                etype = "conversation"
                prefix = "Suggested (Unverified)"
            events.append(
                MemoryTimelineEvent(
                    id=f"att-{a.id}",
                    date=_as_utc(a.verified_at or a.created_at),
                    title=f"{prefix}: {a.solution_step}",
                    description=f"{a.problem_summary}. {a.notes or ''}".strip(),
                    category=a.issue_category,
                    event_type=etype,
                    source="troubleshooting_log",
                    relevance=0.95 if a.outcome in ("success", "failed") else 0.65,
                )
            )

        events.sort(key=lambda e: e.date, reverse=True)
        return events

    async def compare_memory_modes(
        self, db: AsyncSession, customer_id: str, query: str
    ) -> Optional[MemoryComparisonResponse]:
        """Feature 7: Run the same support query in Stateless vs RecallDesk Hindsight Memory mode."""
        cust_res = await db.execute(select(Customer).where(Customer.id == customer_id))
        customer = cust_res.scalar_one_or_none()
        if not customer:
            return None

        sanitized_query, _ = redact_sensitive_data(query)

        # Mode A: Stateless AI (NO memory, NO history, NO preferences)
        stateless_text, stateless_mode = await self.llm_service.generate_stateless_response(
            product=customer.product,
            customer_message=sanitized_query,
        )

        # Mode B: RecallDesk with Hindsight Memory
        recall_resp = await self.memory_service.recall_memories(
            customer_id=customer.id,
            query=sanitized_query,
            budget="mid",
            max_tokens=2048,
            db=db,
        )
        reflect_resp = await self.memory_service.reflect_memories(
            customer_id=customer.id,
            query=f"What historical context, failed steps, and successful resolutions apply to: {sanitized_query}",
            budget="low",
            include_facts=True,
            db=db,
        )
        analysis = await self._analyze_problem(db, customer, sanitized_query, recall_resp.results)
        tech_env = _safe_json_loads(customer.tech_environment_json, {})
        known_prefs = _safe_json_loads(customer.known_preferences_json, [])

        memory_text, _, memory_mode = await self.llm_service.generate_support_response(
            customer_name=customer.name,
            product=customer.product,
            communication_preference=customer.communication_preference,
            known_preferences=known_prefs,
            tech_environment=tech_env,
            customer_message=sanitized_query,
            analysis=analysis,
            recalled_memories=recall_resp.results,
            hindsight_reflection=reflect_resp.reflection_text if not reflect_resp.degraded else None,
            hindsight_degraded=recall_resp.degraded,
            recent_turns=[],
        )
        await db.commit()

        tickets_res = await db.execute(select(Ticket).where(Ticket.customer_id == customer.id))
        past_issues = [f"{t.id}: {t.title} ({t.status})" for t in tickets_res.scalars().all()[:4]]

        remembered_context = [m.text for m in recall_resp.results[:4]]
        if not remembered_context and tech_env:
            remembered_context.append(f"Customer environment: {json.dumps(tech_env)}")

        personalized_recs = [
            f"Tone adapted to preference: {customer.communication_preference}",
            *[f"Candidate solution prioritized: {s}" for s in analysis.candidate_successful_solutions[:2]],
        ]

        return MemoryComparisonResponse(
            customer_id=customer.id,
            customer_name=customer.name,
            query=sanitized_query,
            stateless_response=stateless_text,
            memory_enabled_response=memory_text,
            recalled_memories=recall_resp.results,
            hindsight_reflection=reflect_resp.reflection_text if not reflect_resp.degraded else None,
            hindsight_degraded=recall_resp.degraded or reflect_resp.degraded,
            degraded_reason=recall_resp.degraded_reason or reflect_resp.degraded_reason,
            llm_mode="groq" if (memory_mode == "groq" or stateless_mode == "groq") else "fallback_template",
            highlights=ComparisonHighlights(
                remembered_context=remembered_context,
                avoided_repeated_troubleshooting=analysis.avoided_failed_steps,
                personalized_recommendations=personalized_recs,
                referenced_past_issues=past_issues,
                hindsight_memories_used=len(recall_resp.results),
            ),
        )
