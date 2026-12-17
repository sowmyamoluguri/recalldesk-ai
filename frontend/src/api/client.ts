import type {
  BandEscalationResponse,
  Conversation,
  Customer,
  CustomerBrief,
  DashboardAnalytics,
  InsightItem,
  MemoryComparisonResponse,
  MemoryEventLog,
  MemoryRecallResponse,
  MemoryReflectResponse,
  MemoryRetainResponse,
  MemoryTimelineEvent,
  RecalledMemoryItem,
  SupportMessageResponse,
  SystemHealth,
  Ticket,
  TroubleshootingAttempt,
} from "../types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore non-json body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<SystemHealth>("/api/health"),

  // Customers
  listCustomers: (search?: string) =>
    request<Customer[]>(`/api/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  createCustomer: (payload: {
    name: string;
    email: string;
    company?: string;
    product: string;
    plan_tier: string;
    communication_preference: string;
    known_preferences: string[];
    tech_environment: Record<string, string>;
  }) =>
    request<Customer>("/api/customers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getCustomerBrief: (customerId: string) =>
    request<CustomerBrief>(`/api/customers/${encodeURIComponent(customerId)}/brief`),
  getCustomerTimeline: (customerId: string) =>
    request<MemoryTimelineEvent[]>(`/api/customers/${encodeURIComponent(customerId)}/timeline`),

  // Tickets
  listTickets: (params?: { customer_id?: string; status?: string; category?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.customer_id) sp.set("customer_id", params.customer_id);
    if (params?.status && params.status !== "All") sp.set("status", params.status);
    if (params?.category && params.category !== "All") sp.set("category", params.category);
    if (params?.search) sp.set("search", params.search);
    const qs = sp.toString();
    return request<Ticket[]>(`/api/tickets${qs ? `?${qs}` : ""}`);
  },
  createTicket: (payload: {
    customer_id: string;
    title: string;
    description: string;
    category: string;
    priority: string;
    assigned_agent?: string;
  }) =>
    request<Ticket>("/api/tickets", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTicket: (
    ticketId: string,
    payload: {
      status?: string;
      priority?: string;
      assigned_agent?: string;
      resolution_summary?: string;
    }
  ) =>
    request<Ticket>(`/api/tickets/${encodeURIComponent(ticketId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Conversations & Support
  listConversations: (customerId?: string) =>
    request<Conversation[]>(
      `/api/conversations${customerId ? `?customer_id=${encodeURIComponent(customerId)}` : ""}`
    ),
  sendSupportMessage: (payload: {
    customer_id: string;
    conversation_id?: string | null;
    ticket_id?: string | null;
    message: string;
    channel?: string;
  }) =>
    request<SupportMessageResponse>("/api/support/respond", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  escalateToBand: (payload: {
    customer_id: string;
    ticket_id?: string | null;
    conversation_id?: string | null;
    reason: string;
    create_ticket_if_missing?: boolean;
  }) =>
    request<BandEscalationResponse>("/api/escalations/band", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Resolutions
  listResolutions: (customerId?: string) =>
    request<TroubleshootingAttempt[]>(
      `/api/resolutions${customerId ? `?customer_id=${encodeURIComponent(customerId)}` : ""}`
    ),
  recordResolution: (payload: {
    customer_id: string;
    ticket_id?: string | null;
    issue_category: string;
    problem_summary: string;
    solution_step: string;
    outcome: "success" | "failed" | "suggested";
    notes?: string;
  }) =>
    request<TroubleshootingAttempt>("/api/resolutions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateResolution: (
    attemptId: string,
    payload: { outcome: "success" | "failed" | "suggested"; notes?: string }
  ) =>
    request<TroubleshootingAttempt>(`/api/resolutions/${encodeURIComponent(attemptId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Hindsight Memory
  retainMemory: (payload: {
    customer_id: string;
    content: string;
    context?: string;
    tags?: string[];
  }) =>
    request<MemoryRetainResponse>("/api/memory/retain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  recallMemory: (payload: {
    customer_id: string;
    query: string;
    budget?: "low" | "mid" | "high";
  }) =>
    request<MemoryRecallResponse>("/api/memory/recall", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reflectMemory: (payload: {
    customer_id: string;
    query: string;
    budget?: "low" | "mid" | "high";
  }) =>
    request<MemoryReflectResponse>("/api/memory/reflect", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getBankMemories: (customerId: string, searchQuery?: string) =>
    request<{
      customer_id: string;
      bank_id: string;
      degraded: boolean;
      degraded_reason?: string | null;
      items: RecalledMemoryItem[];
    }>(
      `/api/memory/${encodeURIComponent(customerId)}/bank${
        searchQuery ? `?search_query=${encodeURIComponent(searchQuery)}` : ""
      }`
    ),
  deleteBankMemories: (customerId: string) =>
    request<{ customer_id: string; bank_id: string; deleted: boolean; detail: string }>(
      `/api/memory/${encodeURIComponent(customerId)}/bank`,
      { method: "DELETE" }
    ),
  getMemoryLogs: (customerId?: string) =>
    request<MemoryEventLog[]>(
      `/api/memory/logs${customerId ? `?customer_id=${encodeURIComponent(customerId)}` : ""}`
    ),

  // Demo & Analytics
  compareMemory: (payload: { customer_id: string; message: string }) =>
    request<MemoryComparisonResponse>("/api/demo/compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  syncDemoToHindsight: () =>
    request<{ synced_banks: number; retained_facts: number; degraded_customers: number }>(
      "/api/demo/sync-hindsight",
      { method: "POST" }
    ),
  getDashboardAnalytics: () => request<DashboardAnalytics>("/api/analytics/dashboard"),
  getInsights: () => request<InsightItem[]>("/api/analytics/insights"),
};
