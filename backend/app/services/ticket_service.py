"""Support ticket CRUD, recurring issue detection, and resolution tracking."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import Customer, Ticket
from ..schemas import TicketCreate, TicketOut, TicketUpdate
from ..utils.security import redact_sensitive_data
from .hindsight_service import HindsightMemoryService
from .sentiment_service import SentimentService


class TicketService:
    """Handles support tickets and updates recurring issue counts + Hindsight memory."""

    def __init__(self, memory_service: Optional[HindsightMemoryService] = None) -> None:
        self.memory_service = memory_service or HindsightMemoryService()

    @staticmethod
    def to_schema(ticket: Ticket, customer_name: Optional[str] = None) -> TicketOut:
        return TicketOut(
            id=ticket.id,
            customer_id=ticket.customer_id,
            customer_name=customer_name,
            title=ticket.title,
            description=ticket.description,
            category=ticket.category,
            priority=ticket.priority,
            status=ticket.status,
            assigned_agent=ticket.assigned_agent,
            sentiment=ticket.sentiment,
            is_recurring=ticket.is_recurring,
            resolution_summary=ticket.resolution_summary,
            created_at=ticket.created_at,
            updated_at=ticket.updated_at,
            resolved_at=ticket.resolved_at,
        )

    async def list_tickets(
        self,
        db: AsyncSession,
        *,
        customer_id: Optional[str] = None,
        status: Optional[str] = None,
        category: Optional[str] = None,
        search: Optional[str] = None,
    ) -> list[TicketOut]:
        stmt = select(Ticket, Customer.name).join(Customer, Ticket.customer_id == Customer.id).order_by(desc(Ticket.created_at))
        if customer_id:
            stmt = stmt.where(Ticket.customer_id == customer_id)
        if status and status != "All":
            stmt = stmt.where(Ticket.status == status)
        if category and category != "All":
            stmt = stmt.where(Ticket.category == category)

        res = await db.execute(stmt)
        rows = res.all()
        if search:
            q = search.strip().lower()
            rows = [
                (t, cname)
                for (t, cname) in rows
                if q in t.id.lower()
                or q in t.title.lower()
                or q in t.description.lower()
                or q in cname.lower()
                or q in t.category.lower()
            ]
        return [self.to_schema(t, cname) for t, cname in rows]

    async def get_ticket(self, db: AsyncSession, ticket_id: str) -> Optional[TicketOut]:
        stmt = select(Ticket, Customer.name).join(Customer, Ticket.customer_id == Customer.id).where(Ticket.id == ticket_id)
        res = await db.execute(stmt)
        row = res.first()
        if not row:
            return None
        return self.to_schema(row[0], row[1])

    async def create_ticket(self, db: AsyncSession, payload: TicketCreate) -> Optional[TicketOut]:
        cust_res = await db.execute(select(Customer).where(Customer.id == payload.customer_id))
        customer = cust_res.scalar_one_or_none()
        if not customer:
            return None

        # Detect if this customer already has tickets in the same category
        prior_res = await db.execute(
            select(Ticket).where(
                Ticket.customer_id == payload.customer_id,
                Ticket.category == payload.category,
            )
        )
        prior_same_cat = list(prior_res.scalars().all())
        is_recurring = len(prior_same_cat) >= 1

        sanitized_title, _ = redact_sensitive_data(payload.title)
        sanitized_desc, _ = redact_sensitive_data(payload.description)

        analysis = SentimentService.analyze(f"{sanitized_title} {sanitized_desc}", is_recurring=is_recurring)
        ticket = Ticket(
            id=f"TKT-{uuid.uuid4().hex[:5].upper()}",
            customer_id=payload.customer_id,
            title=sanitized_title,
            description=sanitized_desc,
            category=payload.category,
            priority=payload.priority,
            status="Open",
            assigned_agent=payload.assigned_agent,
            sentiment=analysis.sentiment_label,
            is_recurring=is_recurring,
        )
        db.add(ticket)

        if is_recurring:
            customer.recurring_issue_count += 1
        customer.sentiment_label = analysis.sentiment_label
        customer.sentiment_score = analysis.sentiment_score
        await db.commit()
        await db.refresh(ticket)

        await self.memory_service.retain_memory(
            customer_id=customer.id,
            content=(
                f"Support Ticket {ticket.id} opened ({ticket.category}, priority {ticket.priority}, "
                f"recurring={ticket.is_recurring}): {ticket.title} — {ticket.description}"
            ),
            context="ticket_created",
            tags=["ticket", ticket.category.lower().replace(" ", "_"), "recurring" if is_recurring else "new"],
            metadata={"ticket_id": ticket.id, "priority": ticket.priority},
            db=db,
        )
        await db.commit()
        return self.to_schema(ticket, customer.name)

    async def update_ticket(
        self, db: AsyncSession, ticket_id: str, payload: TicketUpdate
    ) -> Optional[TicketOut]:
        stmt = select(Ticket, Customer).join(Customer, Ticket.customer_id == Customer.id).where(Ticket.id == ticket_id)
        res = await db.execute(stmt)
        row = res.first()
        if not row:
            return None
        ticket, customer = row

        prev_status = ticket.status
        if payload.title is not None:
            ticket.title, _ = redact_sensitive_data(payload.title)
        if payload.description is not None:
            ticket.description, _ = redact_sensitive_data(payload.description)
        if payload.category is not None:
            ticket.category = payload.category
        if payload.priority is not None:
            ticket.priority = payload.priority
        if payload.assigned_agent is not None:
            ticket.assigned_agent = payload.assigned_agent
        if payload.resolution_summary is not None:
            ticket.resolution_summary, _ = redact_sensitive_data(payload.resolution_summary)
        if payload.status is not None:
            ticket.status = payload.status
            if payload.status == "Resolved" and ticket.resolved_at is None:
                ticket.resolved_at = datetime.now(timezone.utc)
            elif payload.status != "Resolved":
                ticket.resolved_at = None

        await db.commit()
        await db.refresh(ticket)

        if payload.status and payload.status != prev_status:
            summary_text = f" Resolution summary: {ticket.resolution_summary}" if ticket.resolution_summary else ""
            await self.memory_service.retain_memory(
                customer_id=customer.id,
                content=f"Ticket {ticket.id} ({ticket.title}) status updated from {prev_status} to {ticket.status}.{summary_text}",
                context="ticket_status_update",
                tags=["ticket", ticket.status.lower()],
                metadata={"ticket_id": ticket.id, "status": ticket.status},
                db=db,
            )
            await db.commit()

        return self.to_schema(ticket, customer.name)
