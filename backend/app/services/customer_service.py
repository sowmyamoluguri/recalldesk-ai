"""Customer profile CRUD and Hindsight bank lifecycle service."""

from __future__ import annotations

import json
import uuid
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import Customer
from ..schemas import CustomerCreate, CustomerOut, CustomerUpdate
from .hindsight_service import HindsightMemoryService


def customer_to_schema(c: Customer) -> CustomerOut:
    try:
        tech_env = json.loads(c.tech_environment_json or "{}")
    except json.JSONDecodeError:
        tech_env = {}
    try:
        prefs = json.loads(c.known_preferences_json or "[]")
    except json.JSONDecodeError:
        prefs = []

    return CustomerOut(
        id=c.id,
        name=c.name,
        email=c.email,
        phone=c.phone,
        company=c.company,
        product=c.product,
        plan_tier=c.plan_tier,
        status=c.status,
        tech_environment=tech_env,
        communication_preference=c.communication_preference,
        known_preferences=prefs,
        hindsight_bank_id=c.hindsight_bank_id,
        sentiment_score=c.sentiment_score,
        sentiment_label=c.sentiment_label,
        recurring_issue_count=c.recurring_issue_count,
        is_demo=c.is_demo,
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


class CustomerService:
    """Manages customer records and their isolated Hindsight memory banks."""

    def __init__(self, memory_service: Optional[HindsightMemoryService] = None) -> None:
        self.memory_service = memory_service or HindsightMemoryService()

    async def list_customers(self, db: AsyncSession, search: Optional[str] = None) -> list[CustomerOut]:
        stmt = select(Customer).order_by(desc(Customer.recurring_issue_count), Customer.name)
        res = await db.execute(stmt)
        rows = list(res.scalars().all())
        if search:
            q = search.strip().lower()
            rows = [
                r
                for r in rows
                if q in r.name.lower()
                or q in r.email.lower()
                or q in r.product.lower()
                or q in r.id.lower()
                or (r.company and q in r.company.lower())
            ]
        return [customer_to_schema(r) for r in rows]

    async def get_customer(self, db: AsyncSession, customer_id: str) -> Optional[Customer]:
        res = await db.execute(select(Customer).where(Customer.id == customer_id))
        return res.scalar_one_or_none()

    async def create_customer(self, db: AsyncSession, payload: CustomerCreate, is_demo: bool = False) -> CustomerOut:
        cid = f"CUST-{uuid.uuid4().hex[:6].upper()}"
        bank_id = self.memory_service.bank_id_for_customer(cid)

        customer = Customer(
            id=cid,
            name=payload.name,
            email=str(payload.email),
            phone=payload.phone,
            company=payload.company,
            product=payload.product,
            plan_tier=payload.plan_tier,
            status=payload.status,
            tech_environment_json=json.dumps(payload.tech_environment),
            communication_preference=payload.communication_preference,
            known_preferences_json=json.dumps(payload.known_preferences),
            hindsight_bank_id=bank_id,
            is_demo=is_demo,
        )
        db.add(customer)
        await db.commit()
        await db.refresh(customer)

        await self.memory_service.ensure_customer_bank(
            customer_id=customer.id,
            customer_name=customer.name,
            product=customer.product,
            db=db,
        )
        # Retain initial customer profile fact in Hindsight
        profile_fact = (
            f"Customer {customer.name} ({customer.company or 'Individual'}) uses {customer.product} "
            f"({customer.plan_tier} tier). Preferred communication: {customer.communication_preference}. "
            f"Known preferences: {', '.join(payload.known_preferences) or 'None'}. "
            f"Tech environment: {json.dumps(payload.tech_environment)}."
        )
        await self.memory_service.retain_memory(
            customer_id=customer.id,
            content=profile_fact,
            context="customer_profile",
            tags=["profile", "preferences"],
            metadata={"product": customer.product, "plan_tier": customer.plan_tier},
            document_id=f"recalldesk_profile_{customer.id}",
            update_mode="replace",
            db=db,
        )
        await db.commit()
        return customer_to_schema(customer)

    async def update_customer(
        self, db: AsyncSession, customer_id: str, payload: CustomerUpdate
    ) -> Optional[CustomerOut]:
        customer = await self.get_customer(db, customer_id)
        if not customer:
            return None

        if payload.name is not None:
            customer.name = payload.name
        if payload.phone is not None:
            customer.phone = payload.phone
        if payload.company is not None:
            customer.company = payload.company
        if payload.product is not None:
            customer.product = payload.product
        if payload.plan_tier is not None:
            customer.plan_tier = payload.plan_tier
        if payload.status is not None:
            customer.status = payload.status
        if payload.tech_environment is not None:
            customer.tech_environment_json = json.dumps(payload.tech_environment)
        if payload.communication_preference is not None:
            customer.communication_preference = payload.communication_preference
        if payload.known_preferences is not None:
            customer.known_preferences_json = json.dumps(payload.known_preferences)

        await db.commit()
        await db.refresh(customer)
        return customer_to_schema(customer)
