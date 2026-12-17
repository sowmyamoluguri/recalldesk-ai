"""Pydantic request and response schemas for RecallDesk AI."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Customer Schemas ---

class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=40)
    company: Optional[str] = Field(default=None, max_length=120)
    product: str = Field(..., min_length=2, max_length=120)
    plan_tier: Literal["Starter", "Growth", "Pro", "Enterprise"] = "Pro"
    status: Literal["Active", "At Risk", "VIP", "Onboarding"] = "Active"
    tech_environment: dict[str, Any] = Field(default_factory=dict)
    communication_preference: str = "Clear, concise technical guidance"
    known_preferences: list[str] = Field(default_factory=list)


class CustomerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=40)
    company: Optional[str] = Field(default=None, max_length=120)
    product: Optional[str] = Field(default=None, min_length=2, max_length=120)
    plan_tier: Optional[Literal["Starter", "Growth", "Pro", "Enterprise"]] = None
    status: Optional[Literal["Active", "At Risk", "VIP", "Onboarding"]] = None
    tech_environment: Optional[dict[str, Any]] = None
    communication_preference: Optional[str] = None
    known_preferences: Optional[list[str]] = None


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str
    phone: Optional[str] = None
    company: Optional[str] = None
    product: str
    plan_tier: str
    status: str
    tech_environment: dict[str, Any]
    communication_preference: str
    known_preferences: list[str]
    hindsight_bank_id: str
    sentiment_score: float
    sentiment_label: str
    recurring_issue_count: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime


# --- Ticket Schemas ---

class TicketCreate(BaseModel):
    customer_id: str
    title: str = Field(..., min_length=3, max_length=240)
    description: str = Field(..., min_length=3)
    category: str = Field(default="Technical Troubleshooting", max_length=80)
    priority: Literal["Low", "Medium", "High", "Urgent"] = "Medium"
    assigned_agent: str = "RecallDesk AI"


class TicketUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=240)
    description: Optional[str] = None
    category: Optional[str] = None
    priority: Optional[Literal["Low", "Medium", "High", "Urgent"]] = None
    status: Optional[Literal["Open", "In Progress", "Resolved", "Escalated"]] = None
    assigned_agent: Optional[str] = None
    resolution_summary: Optional[str] = None


class TicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    customer_id: str
    customer_name: Optional[str] = None
    title: str
    description: str
    category: str
    priority: str
    status: str
    assigned_agent: str
    sentiment: str
    is_recurring: bool
    resolution_summary: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None


# --- Memory & Troubleshooting Schemas ---

class RecalledMemoryItem(BaseModel):
    text: str
    memory_type: str = "experience"
    tags: list[str] = Field(default_factory=list)
    context: Optional[str] = None
    occurred_at: Optional[str] = None
    relevance: Optional[float] = None
    source: Literal["hindsight", "local_audit"] = "hindsight"


class MemoryRecallRequest(BaseModel):
    customer_id: str
    query: str = Field(..., min_length=1, max_length=1000)
    budget: Literal["low", "mid", "high"] = "mid"
    tags: Optional[list[str]] = None
    max_tokens: int = Field(default=2048, ge=256, le=8192)


class MemoryRecallResponse(BaseModel):
    customer_id: str
    bank_id: str
    query: str
    source: Literal["hindsight", "degraded"]
    degraded: bool
    degraded_reason: Optional[str] = None
    latency_ms: int
    results: list[RecalledMemoryItem]


class MemoryRetainRequest(BaseModel):
    customer_id: str
    content: str = Field(..., min_length=3, max_length=4000)
    context: str = Field(default="support_note", max_length=120)
    tags: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class MemoryRetainResponse(BaseModel):
    customer_id: str
    bank_id: str
    retained: bool
    degraded: bool
    degraded_reason: Optional[str] = None
    redacted_fields: list[str] = Field(default_factory=list)
    sanitized_content: str
    latency_ms: int


class MemoryReflectRequest(BaseModel):
    customer_id: str
    query: str = Field(..., min_length=2, max_length=1000)
    budget: Literal["low", "mid", "high"] = "mid"
    include_facts: bool = True


class MemoryReflectResponse(BaseModel):
    customer_id: str
    bank_id: str
    query: str
    reflection_text: str
    based_on: list[str] = Field(default_factory=list)
    source: Literal["hindsight", "degraded"]
    degraded: bool
    degraded_reason: Optional[str] = None
    latency_ms: int


class TroubleshootingAttemptCreate(BaseModel):
    customer_id: str
    ticket_id: Optional[str] = None
    issue_category: str = "Technical Troubleshooting"
    problem_summary: str
    solution_step: str
    outcome: Literal["success", "failed", "suggested"] = "suggested"
    notes: Optional[str] = None


class TroubleshootingAttemptUpdate(BaseModel):
    outcome: Literal["success", "failed", "suggested"]
    notes: Optional[str] = None


class TroubleshootingAttemptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    customer_id: str
    ticket_id: Optional[str] = None
    issue_category: str
    problem_summary: str
    solution_step: str
    outcome: str
    notes: Optional[str] = None
    retained_in_hindsight: bool
    created_at: datetime
    verified_at: Optional[datetime] = None


# --- Conversation & Support Workflow Schemas ---

class ConversationCreate(BaseModel):
    customer_id: str
    ticket_id: Optional[str] = None
    title: str = "New Support Conversation"
    channel: Literal["Web Chat", "Email", "In-App Widget"] = "Web Chat"


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    customer_id: str
    sender: str
    content: str
    sentiment_label: Optional[str] = None
    sentiment_score: Optional[float] = None
    issue_category: Optional[str] = None
    severity: Optional[str] = None
    recalled_memories: list[RecalledMemoryItem] = Field(default_factory=list)
    hindsight_retained: bool
    hindsight_degraded: bool
    suggested_actions: list[str] = Field(default_factory=list)
    created_at: datetime


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    customer_id: str
    ticket_id: Optional[str] = None
    title: str
    channel: str
    status: str
    summary: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    messages: list[MessageOut] = Field(default_factory=list)


class SupportMessageRequest(BaseModel):
    customer_id: str
    conversation_id: Optional[str] = None
    ticket_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=4000)
    channel: Literal["Web Chat", "Email", "In-App Widget"] = "Web Chat"


class ProblemAnalysis(BaseModel):
    issue_category: str
    severity: Literal["Low", "Medium", "High", "Critical"]
    sentiment_label: Literal["Positive", "Neutral", "Frustrated", "Critical"]
    sentiment_score: float
    is_recurring: bool
    has_unresolved_issue: bool
    escalation_recommended: bool
    escalation_reason: Optional[str] = None
    avoided_failed_steps: list[str] = Field(default_factory=list)
    candidate_successful_solutions: list[str] = Field(default_factory=list)
    unverified_suggested_steps: list[str] = Field(default_factory=list)


class SupportMessageResponse(BaseModel):
    conversation_id: str
    ticket_id: Optional[str] = None
    customer_message: MessageOut
    ai_message: MessageOut
    analysis: ProblemAnalysis
    recalled_memories: list[RecalledMemoryItem]
    hindsight_reflection: Optional[str] = None
    hindsight_status: Literal["connected", "degraded"]
    degraded_reason: Optional[str] = None
    retained_facts: list[str] = Field(default_factory=list)
    redacted_fields: list[str] = Field(default_factory=list)
    llm_mode: Literal["groq", "fallback_template"]
    latency_ms: int


# --- Customer Briefing & Comparison ---

class CustomerBriefOut(BaseModel):
    customer_id: str
    customer_name: str
    product: str
    previous_issues: list[str]
    latest_unresolved_complaint: Optional[str] = None
    known_preferences: list[str]
    communication_preference: str
    previous_successful_solutions: list[str]
    failed_solutions_to_avoid: list[str]
    sentiment_label: str
    sentiment_score: float
    recurring_warning: Optional[str] = None
    recommended_next_action: str
    hindsight_reflection: Optional[str] = None
    hindsight_degraded: bool
    generated_at: datetime


class MemoryComparisonRequest(BaseModel):
    customer_id: str
    message: str = Field(..., min_length=2, max_length=2000)


class ComparisonHighlights(BaseModel):
    remembered_context: list[str]
    avoided_repeated_troubleshooting: list[str]
    personalized_recommendations: list[str]
    referenced_past_issues: list[str]
    hindsight_memories_used: int


class MemoryComparisonResponse(BaseModel):
    customer_id: str
    customer_name: str
    query: str
    stateless_response: str
    memory_enabled_response: str
    recalled_memories: list[RecalledMemoryItem]
    hindsight_reflection: Optional[str] = None
    hindsight_degraded: bool
    degraded_reason: Optional[str] = None
    llm_mode: Literal["groq", "fallback_template"]
    highlights: ComparisonHighlights


# --- Analytics, Timeline, Insights, Health ---

class MemoryTimelineEvent(BaseModel):
    id: str
    date: datetime
    title: str
    description: str
    category: str
    event_type: Literal["complaint", "failed_attempt", "resolution", "conversation", "escalation", "hindsight_memory"]
    source: Literal["hindsight", "ticket_record", "troubleshooting_log"]
    relevance: Optional[float] = None


class MemoryEventLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    customer_id: str
    bank_id: str
    operation: str
    query_or_summary: str
    result_count: int
    status: str
    error_detail: Optional[str] = None
    latency_ms: int
    created_at: datetime


class DashboardAnalyticsOut(BaseModel):
    total_customers: int
    total_tickets: int
    open_tickets: int
    in_progress_tickets: int
    resolved_tickets: int
    escalated_tickets: int
    recurring_issues_count: int
    ai_resolution_rate: float
    memory_powered_interactions: int
    successful_resolutions_count: int
    failed_attempts_count: int
    ticket_volume_over_time: list[dict[str, Any]]
    issue_category_distribution: list[dict[str, Any]]
    resolution_outcome_breakdown: list[dict[str, Any]]
    sentiment_trends: list[dict[str, Any]]
    recurring_complaint_trends: list[dict[str, Any]]


class InsightItem(BaseModel):
    id: str
    title: str
    category: str
    severity: Literal["info", "warning", "critical", "positive"]
    summary: str
    evidence: list[str]
    customer_ids: list[str] = Field(default_factory=list)


ServiceHealthStatus = Literal[
    "connected",
    "unconfigured",
    "authentication_failure",
    "connection_failure",
    "service_error",
    "degraded",
]


class SystemHealthOut(BaseModel):
    status: Literal["healthy", "degraded"]
    database: Literal["connected", "error"]
    hindsight_status: ServiceHealthStatus
    hindsight_url: str
    hindsight_mode: Literal["cloud", "local"]
    hindsight_detail: str
    groq_status: ServiceHealthStatus
    groq_detail: str = ""
    groq_model: str
    band_status: ServiceHealthStatus = "unconfigured"
    band_detail: str = ""
    app_env: str


class BandEscalationRequest(BaseModel):
    customer_id: str
    ticket_id: Optional[str] = None
    conversation_id: Optional[str] = None
    reason: str = Field(..., min_length=3, max_length=2000)
    create_ticket_if_missing: bool = True


class BandEscalationResponse(BaseModel):
    customer_id: str
    ticket_id: Optional[str] = None
    escalated_locally: bool
    band_sent: bool
    band_status: ServiceHealthStatus
    band_chat_id: Optional[str] = None
    band_task_id: Optional[str] = None
    detail: str
    sanitized_summary: str
    redacted_fields: list[str] = Field(default_factory=list)
