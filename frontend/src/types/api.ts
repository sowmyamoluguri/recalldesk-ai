export type NavPage =
  | "dashboard"
  | "support"
  | "customers"
  | "tickets"
  | "memory"
  | "insights"
  | "demo"
  | "settings";

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  company?: string | null;
  product: string;
  plan_tier: "Starter" | "Growth" | "Pro" | "Enterprise" | string;
  status: "Active" | "At Risk" | "VIP" | "Onboarding" | string;
  tech_environment: Record<string, unknown>;
  communication_preference: string;
  known_preferences: string[];
  hindsight_bank_id: string;
  sentiment_score: number;
  sentiment_label: string;
  recurring_issue_count: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Ticket {
  id: string;
  customer_id: string;
  customer_name?: string | null;
  title: string;
  description: string;
  category: string;
  priority: "Low" | "Medium" | "High" | "Urgent" | string;
  status: "Open" | "In Progress" | "Resolved" | "Escalated" | string;
  assigned_agent: string;
  sentiment: string;
  is_recurring: boolean;
  resolution_summary?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}

export interface RecalledMemoryItem {
  text: string;
  memory_type: string;
  tags: string[];
  context?: string | null;
  occurred_at?: string | null;
  relevance?: number | null;
  source: "hindsight" | "local_audit";
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  customer_id: string;
  sender: string;
  content: string;
  sentiment_label?: string | null;
  sentiment_score?: number | null;
  issue_category?: string | null;
  severity?: string | null;
  recalled_memories: RecalledMemoryItem[];
  hindsight_retained: boolean;
  hindsight_degraded: boolean;
  suggested_actions: string[];
  created_at: string;
}

export interface Conversation {
  id: string;
  customer_id: string;
  ticket_id?: string | null;
  title: string;
  channel: string;
  status: string;
  summary?: string | null;
  created_at: string;
  updated_at: string;
  messages: MessageItem[];
}

export interface ProblemAnalysis {
  issue_category: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  sentiment_label: "Positive" | "Neutral" | "Frustrated" | "Critical";
  sentiment_score: number;
  is_recurring: boolean;
  has_unresolved_issue: boolean;
  escalation_recommended: boolean;
  escalation_reason?: string | null;
  avoided_failed_steps: string[];
  candidate_successful_solutions: string[];
  unverified_suggested_steps?: string[];
}

export interface SupportMessageResponse {
  conversation_id: string;
  ticket_id?: string | null;
  customer_message: MessageItem;
  ai_message: MessageItem;
  analysis: ProblemAnalysis;
  recalled_memories: RecalledMemoryItem[];
  hindsight_reflection?: string | null;
  hindsight_status: "connected" | "degraded";
  degraded_reason?: string | null;
  retained_facts: string[];
  redacted_fields: string[];
  llm_mode: "groq" | "fallback_template";
  latency_ms: number;
}

export interface CustomerBrief {
  customer_id: string;
  customer_name: string;
  product: string;
  previous_issues: string[];
  latest_unresolved_complaint?: string | null;
  known_preferences: string[];
  communication_preference: string;
  previous_successful_solutions: string[];
  failed_solutions_to_avoid: string[];
  sentiment_label: string;
  sentiment_score: number;
  recurring_warning?: string | null;
  recommended_next_action: string;
  hindsight_reflection?: string | null;
  hindsight_degraded: boolean;
  generated_at: string;
}

export interface TroubleshootingAttempt {
  id: string;
  customer_id: string;
  ticket_id?: string | null;
  issue_category: string;
  problem_summary: string;
  solution_step: string;
  outcome: "success" | "failed" | "suggested";
  notes?: string | null;
  retained_in_hindsight: boolean;
  created_at: string;
  verified_at?: string | null;
}

export interface MemoryTimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  category: string;
  event_type:
    | "complaint"
    | "failed_attempt"
    | "resolution"
    | "conversation"
    | "escalation"
    | "hindsight_memory";
  source: "hindsight" | "ticket_record" | "troubleshooting_log";
  relevance?: number | null;
}

export interface MemoryRecallResponse {
  customer_id: string;
  bank_id: string;
  query: string;
  source: "hindsight" | "degraded";
  degraded: boolean;
  degraded_reason?: string | null;
  latency_ms: number;
  results: RecalledMemoryItem[];
}

export interface MemoryRetainResponse {
  customer_id: string;
  bank_id: string;
  retained: boolean;
  degraded: boolean;
  degraded_reason?: string | null;
  redacted_fields: string[];
  sanitized_content: string;
  latency_ms: number;
}

export interface MemoryReflectResponse {
  customer_id: string;
  bank_id: string;
  query: string;
  reflection_text: string;
  based_on: string[];
  source: "hindsight" | "degraded";
  degraded: boolean;
  degraded_reason?: string | null;
  latency_ms: number;
}

export interface MemoryEventLog {
  id: string;
  customer_id: string;
  bank_id: string;
  operation: string;
  query_or_summary: string;
  result_count: number;
  status: string;
  error_detail?: string | null;
  latency_ms: number;
  created_at: string;
}

export interface MemoryComparisonResponse {
  customer_id: string;
  customer_name: string;
  query: string;
  stateless_response: string;
  memory_enabled_response: string;
  recalled_memories: RecalledMemoryItem[];
  hindsight_reflection?: string | null;
  hindsight_degraded: boolean;
  degraded_reason?: string | null;
  llm_mode: "groq" | "fallback_template";
  highlights: {
    remembered_context: string[];
    avoided_repeated_troubleshooting: string[];
    personalized_recommendations: string[];
    referenced_past_issues: string[];
    hindsight_memories_used: number;
  };
}

export interface DashboardAnalytics {
  total_customers: number;
  total_tickets: number;
  open_tickets: number;
  in_progress_tickets: number;
  resolved_tickets: number;
  escalated_tickets: number;
  recurring_issues_count: number;
  ai_resolution_rate: number;
  memory_powered_interactions: number;
  successful_resolutions_count: number;
  failed_attempts_count: number;
  ticket_volume_over_time: Array<{ date: string; tickets: number; resolved: number }>;
  issue_category_distribution: Array<{ category: string; count: number }>;
  resolution_outcome_breakdown: Array<{ outcome: string; count: number }>;
  sentiment_trends: Array<{ sentiment: string; customers: number }>;
  recurring_complaint_trends: Array<{ date: string; recurring: number; total: number }>;
}

export interface InsightItem {
  id: string;
  title: string;
  category: string;
  severity: "info" | "warning" | "critical" | "positive";
  summary: string;
  evidence: string[];
  customer_ids: string[];
}

export type ServiceHealthStatus =
  | "connected"
  | "unconfigured"
  | "authentication_failure"
  | "connection_failure"
  | "service_error"
  | "degraded";

export interface SystemHealth {
  status: "healthy" | "degraded";
  database: "connected" | "error";
  hindsight_status: ServiceHealthStatus;
  hindsight_url: string;
  hindsight_mode: "cloud" | "local";
  hindsight_detail: string;
  groq_status: ServiceHealthStatus;
  groq_detail?: string;
  groq_model: string;
  band_status?: ServiceHealthStatus;
  band_detail?: string;
  app_env: string;
}

export interface BandEscalationResponse {
  customer_id: string;
  ticket_id?: string | null;
  escalated_locally: boolean;
  band_sent: boolean;
  band_status: ServiceHealthStatus;
  band_chat_id?: string | null;
  band_task_id?: string | null;
  detail: string;
  sanitized_summary: string;
  redacted_fields: string[];
}
