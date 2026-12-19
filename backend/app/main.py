"""FastAPI application entrypoint and REST API endpoints for RecallDesk AI."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from .config import get_settings
from .database import AsyncSessionLocal, Conversation, Customer, get_db, init_db
from .schemas import (
    BandEscalationRequest,
    BandEscalationResponse,
    ConversationCreate,
    ConversationOut,
    CustomerBriefOut,
    CustomerCreate,
    CustomerOut,
    CustomerUpdate,
    DashboardAnalyticsOut,
    InsightItem,
    MemoryComparisonRequest,
    MemoryComparisonResponse,
    MemoryEventLogOut,
    MemoryRecallRequest,
    MemoryRecallResponse,
    MemoryReflectRequest,
    MemoryReflectResponse,
    MemoryRetainRequest,
    MemoryRetainResponse,
    MemoryTimelineEvent,
    RecalledMemoryItem,
    SupportMessageRequest,
    SupportMessageResponse,
    SystemHealthOut,
    TicketCreate,
    TicketOut,
    TicketUpdate,
    TroubleshootingAttemptCreate,
    TroubleshootingAttemptOut,
    TroubleshootingAttemptUpdate,
)
from .seed import seed_demo_data, sync_demo_memories_to_hindsight
from .services.analytics_service import AnalyticsService
from .services.band_service import BandService
from .services.conversation_service import ConversationService
from .services.customer_service import CustomerService, customer_to_schema
from .services.hindsight_service import HindsightMemoryService
from .services.llm_service import LLMService
from .services.resolution_service import ResolutionService
from .services.sentiment_service import SentimentService
from .services.ticket_service import TicketService

settings = get_settings()
logging.basicConfig(level=getattr(logging, settings.log_level.upper(), logging.INFO))
logger = logging.getLogger("recalldesk")

memory_service = HindsightMemoryService(settings=settings)
llm_service = LLMService(settings=settings)
band_service = BandService(settings=settings)
customer_service = CustomerService(memory_service=memory_service)
ticket_service = TicketService(memory_service=memory_service)
resolution_service = ResolutionService(memory_service=memory_service)
conversation_service = ConversationService(memory_service=memory_service, llm_service=llm_service)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as db:
        seeded = await seed_demo_data(db, memory_service=memory_service, sync_to_hindsight=False)
        if seeded["customers"] > 0:
            logger.info("Seeded RecallDesk demo dataset: %s", seeded)
    yield


app = FastAPI(
    title="RecallDesk AI API",
    description=(
        "Customer Support That Never Forgets — Persistent memory-driven AI support platform "
        "powered by Vectorize Hindsight (retain, recall, reflect) and Groq."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- System & Health ---

@app.get("/api/health", response_model=SystemHealthOut, tags=["System"])
async def health_check(db: AsyncSession = Depends(get_db)) -> SystemHealthOut:
    db_status = "connected"
    try:
        await db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    (hs_status, hs_detail), (groq_status, groq_detail), (band_status, band_detail) = await asyncio.gather(
        memory_service.check_health(),
        llm_service.check_health(),
        band_service.check_health(),
    )
    overall = (
        "healthy"
        if (
            db_status == "connected"
            and hs_status == "connected"
            and groq_status == "connected"
            and band_status in ("connected", "unconfigured")
        )
        else "degraded"
    )
    return SystemHealthOut(
        status=overall,
        database=db_status,
        hindsight_status=hs_status,  # type: ignore[arg-type]
        hindsight_url=settings.hindsight_api_url,
        hindsight_mode="local" if settings.hindsight_is_local else "cloud",
        hindsight_detail=hs_detail,
        groq_status=groq_status,  # type: ignore[arg-type]
        groq_detail=groq_detail,
        groq_model=settings.groq_model,
        band_status=band_status,  # type: ignore[arg-type]
        band_detail=band_detail,
        app_env=settings.app_env,
    )


# --- Customers ---

@app.get("/api/customers", response_model=list[CustomerOut], tags=["Customers"])
async def list_customers(
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[CustomerOut]:
    return await customer_service.list_customers(db, search=search)


@app.post("/api/customers", response_model=CustomerOut, status_code=201, tags=["Customers"])
async def create_customer(
    payload: CustomerCreate,
    db: AsyncSession = Depends(get_db),
) -> CustomerOut:
    existing = await db.execute(select(Customer).where(Customer.email == str(payload.email)))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Customer with this email already exists.")
    return await customer_service.create_customer(db, payload)


@app.get("/api/customers/{customer_id}", response_model=CustomerOut, tags=["Customers"])
async def get_customer(
    customer_id: str,
    db: AsyncSession = Depends(get_db),
) -> CustomerOut:
    cust = await customer_service.get_customer(db, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return customer_to_schema(cust)


@app.patch("/api/customers/{customer_id}", response_model=CustomerOut, tags=["Customers"])
async def update_customer(
    customer_id: str,
    payload: CustomerUpdate,
    db: AsyncSession = Depends(get_db),
) -> CustomerOut:
    updated = await customer_service.update_customer(db, customer_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return updated


@app.get("/api/customers/{customer_id}/brief", response_model=CustomerBriefOut, tags=["Customers"])
async def get_customer_brief(
    customer_id: str,
    db: AsyncSession = Depends(get_db),
) -> CustomerBriefOut:
    brief = await conversation_service.build_customer_brief(db, customer_id)
    if not brief:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return brief


@app.get("/api/customers/{customer_id}/timeline", response_model=list[MemoryTimelineEvent], tags=["Memory"])
async def get_customer_timeline(
    customer_id: str,
    db: AsyncSession = Depends(get_db),
) -> list[MemoryTimelineEvent]:
    cust = await customer_service.get_customer(db, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return await conversation_service.get_memory_timeline(db, customer_id)


# --- Tickets ---

@app.get("/api/tickets", response_model=list[TicketOut], tags=["Tickets"])
async def list_tickets(
    customer_id: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[TicketOut]:
    return await ticket_service.list_tickets(
        db, customer_id=customer_id, status=status, category=category, search=search
    )


@app.post("/api/tickets", response_model=TicketOut, status_code=201, tags=["Tickets"])
async def create_ticket(
    payload: TicketCreate,
    db: AsyncSession = Depends(get_db),
) -> TicketOut:
    ticket = await ticket_service.create_ticket(db, payload)
    if not ticket:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return ticket


@app.get("/api/tickets/{ticket_id}", response_model=TicketOut, tags=["Tickets"])
async def get_ticket(ticket_id: str, db: AsyncSession = Depends(get_db)) -> TicketOut:
    ticket = await ticket_service.get_ticket(db, ticket_id)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    return ticket


@app.patch("/api/tickets/{ticket_id}", response_model=TicketOut, tags=["Tickets"])
async def update_ticket(
    ticket_id: str,
    payload: TicketUpdate,
    db: AsyncSession = Depends(get_db),
) -> TicketOut:
    updated = await ticket_service.update_ticket(db, ticket_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    return updated


# --- Conversations & AI Support Workflow ---

@app.get("/api/conversations", response_model=list[ConversationOut], tags=["Support"])
async def list_conversations(
    customer_id: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[ConversationOut]:
    return await conversation_service.list_conversations(db, customer_id=customer_id)


@app.post("/api/conversations", response_model=ConversationOut, status_code=201, tags=["Support"])
async def create_conversation(
    payload: ConversationCreate,
    db: AsyncSession = Depends(get_db),
) -> ConversationOut:
    conv = await conversation_service.create_conversation(db, payload)
    if not conv:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return conv


@app.get("/api/conversations/{conversation_id}", response_model=ConversationOut, tags=["Support"])
async def get_conversation(
    conversation_id: str,
    db: AsyncSession = Depends(get_db),
) -> ConversationOut:
    conv = await conversation_service.get_conversation(db, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conv


@app.post("/api/support/respond", response_model=SupportMessageResponse, tags=["Support"])
async def respond_to_support_message(
    payload: SupportMessageRequest,
    db: AsyncSession = Depends(get_db),
) -> SupportMessageResponse:
    result = await conversation_service.handle_support_message(db, payload)
    if not result:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return result


@app.post("/api/support/classify", tags=["Support"])
async def classify_issue(text_input: str = Query(..., alias="text", min_length=2)) -> dict:
    cls = SentimentService.analyze(text_input)
    return {
        "issue_category": cls.issue_category,
        "severity": cls.severity,
        "sentiment_label": cls.sentiment_label,
        "sentiment_score": cls.sentiment_score,
    }


@app.post("/api/escalations/band", response_model=BandEscalationResponse, tags=["Escalations"])
async def escalate_to_band(
    payload: BandEscalationRequest,
    db: AsyncSession = Depends(get_db),
) -> BandEscalationResponse:
    cust = await customer_service.get_customer(db, payload.customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")

    ticket_id = payload.ticket_id
    if ticket_id:
        updated_tkt = await ticket_service.update_ticket(
            db,
            ticket_id,
            TicketUpdate(status="Escalated", assigned_agent="Tier-2 Engineering"),
        )
        if not updated_tkt:
            raise HTTPException(status_code=404, detail="Ticket not found.")
    elif payload.create_ticket_if_missing:
        cls = SentimentService.analyze(payload.reason, is_recurring=cust.recurring_issue_count > 0)
        created_tkt = await ticket_service.create_ticket(
            db,
            TicketCreate(
                customer_id=cust.id,
                title=f"Tier-2 Escalation: {payload.reason[:110]}",
                description=payload.reason,
                category=cls.issue_category,
                priority="Urgent",
                assigned_agent="Tier-2 Engineering",
            ),
        )
        if created_tkt:
            ticket_id = created_tkt.id
            await ticket_service.update_ticket(
                db,
                ticket_id,
                TicketUpdate(status="Escalated", assigned_agent="Tier-2 Engineering"),
            )

    if payload.conversation_id:
        conv_res = await db.execute(
            select(Conversation).where(
                Conversation.id == payload.conversation_id,
                Conversation.customer_id == cust.id,
            )
        )
        conv = conv_res.scalar_one_or_none()
        if conv:
            conv.status = "Escalated"
            if ticket_id and not conv.ticket_id:
                conv.ticket_id = ticket_id
            await db.commit()

    brief = await conversation_service.build_customer_brief(db, cust.id)
    band_res = await band_service.escalate_to_room(
        customer_id=cust.id,
        customer_name=cust.name,
        product=cust.product,
        ticket_id=ticket_id,
        reason=payload.reason,
        failed_steps=brief.failed_solutions_to_avoid if brief else [],
        successful_steps=brief.previous_successful_solutions if brief else [],
        reflection_summary=brief.hindsight_reflection if brief else None,
    )

    await memory_service.retain_memory(
        customer_id=cust.id,
        content=(
            f"Tier-2 Escalation triggered ({ticket_id or 'conversation'}): {band_res['sanitized_summary']}"
        ),
        context="tier2_escalation",
        tags=["escalation", "band_ai" if band_res["sent"] else "local_escalation"],
        metadata={"ticket_id": ticket_id or "", "band_chat_id": band_res["chat_id"] or ""},
        db=db,
    )
    await db.commit()

    return BandEscalationResponse(
        customer_id=cust.id,
        ticket_id=ticket_id,
        escalated_locally=True,
        band_sent=bool(band_res["sent"]),
        band_status=band_res["status"],
        band_chat_id=band_res["chat_id"],
        band_task_id=band_res["task_id"],
        detail=band_res["detail"],
        sanitized_summary=band_res["sanitized_summary"],
        redacted_fields=list(band_res["redacted_fields"]),
    )


# --- Troubleshooting / Resolution Outcome Tracking ---

@app.get("/api/resolutions", response_model=list[TroubleshootingAttemptOut], tags=["Resolutions"])
async def list_resolutions(
    customer_id: Optional[str] = Query(default=None),
    outcome: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[TroubleshootingAttemptOut]:
    return await resolution_service.list_attempts(db, customer_id=customer_id, outcome=outcome)


@app.post("/api/resolutions", response_model=TroubleshootingAttemptOut, status_code=201, tags=["Resolutions"])
async def record_resolution_attempt(
    payload: TroubleshootingAttemptCreate,
    db: AsyncSession = Depends(get_db),
) -> TroubleshootingAttemptOut:
    cust = await customer_service.get_customer(db, payload.customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return await resolution_service.record_attempt(db, payload)


@app.patch("/api/resolutions/{attempt_id}", response_model=TroubleshootingAttemptOut, tags=["Resolutions"])
async def update_resolution_outcome(
    attempt_id: str,
    payload: TroubleshootingAttemptUpdate,
    db: AsyncSession = Depends(get_db),
) -> TroubleshootingAttemptOut:
    updated = await resolution_service.update_outcome(db, attempt_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Troubleshooting attempt not found.")
    return updated


# --- Hindsight Memory Explorer & Comparison ---

@app.post("/api/memory/retain", response_model=MemoryRetainResponse, tags=["Memory"])
async def memory_retain(
    payload: MemoryRetainRequest,
    db: AsyncSession = Depends(get_db),
) -> MemoryRetainResponse:
    cust = await customer_service.get_customer(db, payload.customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    resp = await memory_service.retain_memory(
        customer_id=cust.id,
        content=payload.content,
        context=payload.context,
        tags=payload.tags,
        metadata=payload.metadata,
        db=db,
    )
    await db.commit()
    return resp


@app.post("/api/memory/recall", response_model=MemoryRecallResponse, tags=["Memory"])
async def memory_recall(
    payload: MemoryRecallRequest,
    db: AsyncSession = Depends(get_db),
) -> MemoryRecallResponse:
    cust = await customer_service.get_customer(db, payload.customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    resp = await memory_service.recall_memories(
        customer_id=cust.id,
        query=payload.query,
        budget=payload.budget,
        tags=payload.tags,
        max_tokens=payload.max_tokens,
        db=db,
    )
    await db.commit()
    return resp


@app.post("/api/memory/reflect", response_model=MemoryReflectResponse, tags=["Memory"])
async def memory_reflect(
    payload: MemoryReflectRequest,
    db: AsyncSession = Depends(get_db),
) -> MemoryReflectResponse:
    cust = await customer_service.get_customer(db, payload.customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    resp = await memory_service.reflect_memories(
        customer_id=cust.id,
        query=payload.query,
        budget=payload.budget,
        include_facts=payload.include_facts,
        db=db,
    )
    await db.commit()
    return resp


@app.get("/api/memory/{customer_id}/bank", tags=["Memory"])
async def list_customer_hindsight_bank(
    customer_id: str,
    limit: int = Query(default=40, ge=1, le=100),
    search_query: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    cust = await customer_service.get_customer(db, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    items, degraded, detail = await memory_service.list_bank_memories(
        customer_id=cust.id, limit=limit, search_query=search_query
    )
    return {
        "customer_id": cust.id,
        "bank_id": cust.hindsight_bank_id,
        "degraded": degraded,
        "degraded_reason": detail,
        "items": [i.model_dump() for i in items],
    }


@app.delete("/api/memory/{customer_id}/bank", tags=["Memory"])
async def delete_customer_hindsight_bank(
    customer_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    cust = await customer_service.get_customer(db, customer_id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found.")
    ok, detail = await memory_service.delete_customer_bank(customer_id=cust.id, db=db)
    await db.commit()
    return {
        "customer_id": cust.id,
        "bank_id": cust.hindsight_bank_id,
        "deleted": ok,
        "detail": detail or "Hindsight customer memory bank deleted.",
    }


@app.get("/api/memory/logs", response_model=list[MemoryEventLogOut], tags=["Memory"])
async def get_memory_logs(
    customer_id: Optional[str] = Query(default=None),
    limit: int = Query(default=40, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> list[MemoryEventLogOut]:
    logs = await HindsightMemoryService.get_recent_logs(db, customer_id=customer_id, limit=limit)
    return [MemoryEventLogOut.model_validate(l) for l in logs]


@app.post("/api/demo/compare", response_model=MemoryComparisonResponse, tags=["Demo"])
async def compare_memory_vs_stateless(
    payload: MemoryComparisonRequest,
    db: AsyncSession = Depends(get_db),
) -> MemoryComparisonResponse:
    res = await conversation_service.compare_memory_modes(
        db, customer_id=payload.customer_id, query=payload.message
    )
    if not res:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return res


@app.post("/api/demo/sync-hindsight", tags=["Demo"])
async def sync_demo_to_hindsight(db: AsyncSession = Depends(get_db)) -> dict:
    return await sync_demo_memories_to_hindsight(db, memory_service=memory_service)


# --- Analytics & AI Insights ---

@app.get("/api/analytics/dashboard", response_model=DashboardAnalyticsOut, tags=["Analytics"])
async def dashboard_analytics(db: AsyncSession = Depends(get_db)) -> DashboardAnalyticsOut:
    return await AnalyticsService.get_dashboard_analytics(db)


@app.get("/api/analytics/insights", response_model=list[InsightItem], tags=["Analytics"])
async def ai_insights(db: AsyncSession = Depends(get_db)) -> list[InsightItem]:
    return await AnalyticsService.generate_insights(db)
