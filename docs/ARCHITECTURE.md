# RecallDesk AI — System Architecture

## 1. End-to-End Architecture

RecallDesk AI pairs a **React + TypeScript + Vite** operations console with a **FastAPI** backend that orchestrates **SQLite** structured state, **Vectorize Hindsight** long-term per-customer memory banks, **Groq** LLM inference, and **Band AI (`band-sdk`)** Tier-2 escalation rooms.

```mermaid
flowchart LR
    UI["React + TypeScript + Vite UI (8 Pages)"] -->|REST /api/*| API["FastAPI Backend"]

    subgraph Services["RecallDesk Backend Services"]
        CS["CustomerService"]
        TS["TicketService"]
        RS["ResolutionService"]
        CONV["ConversationService (9-Step Workflow)"]
        AS["AnalyticsService"]
        SEC["Security & Redaction (security.py)"]
        BS["BandService (band-client-rest)"]
    end

    API --> CS
    API --> TS
    API --> RS
    API --> CONV
    API --> AS
    API --> BS

    CONV --> SEC
    TS --> SEC
    BS --> SEC

    CONV -->|arecall & areflect| HS["Vectorize Hindsight Cloud / Local"]
    CONV -->|aretain extracted facts| HS
    RS -->|aretain document_id upsert| HS
    CS -->|acreate_bank & aretain| HS

    CONV -->|AsyncGroq / Fallback| GROQ["Groq LLM (llama-3.3-70b-versatile)"]
    BS -->|AsyncRestClient| BAND["Band AI Tier-2 Room"]
    API --> DB["SQLite (SQLAlchemy Async)"]
```

---

## 2. Support Conversation Workflow (9 Steps)

Every call to `POST /api/support/respond` executes the following sequence:

```mermaid
sequenceDiagram
    participant Agent as Support Agent / Customer
    participant API as FastAPI ConversationService
    participant SEC as Secret Redaction & Boundaries
    participant HS as Hindsight Bank (recalldesk_cust_<id>)
    participant DB as SQLite
    participant LLM as Groq AsyncGroq / Fallback

    Agent->>API: POST /api/support/respond (customer_id, message)
    API->>DB: Load Customer, Conversation, recent turns
    API->>SEC: redact_sensitive_data(message)
    API->>HS: arecall(bank_id, sanitized_query)
    API->>HS: areflect(bank_id, synthesis_query)
    HS-->>API: Recalled facts + reflection (or explicit degraded state)
    API->>DB: Load Tickets & TroubleshootingAttempts
    API->>API: _analyze_problem() -> avoided_failed_steps, candidate_successful_solutions, unverified_suggested_steps
    API->>SEC: wrap_untrusted_context() XML prompt isolation
    API->>LLM: Generate personalized response (skip failed steps, propose verified candidate)
    LLM-->>API: Response text + suggested_actions
    API->>DB: Persist customer & AI Message rows + update Customer/Conversation
    API->>HS: aretain(bank_id, structured interaction fact)
    API-->>Agent: SupportMessageResponse (reply, recalled memories, reflection, status, redacted fields)
```

---

## 3. Hindsight Memory Bank Isolation & Upsert Model

- **Bank Naming**: Every customer maps deterministically to `recalldesk_cust_<customer_id>` (e.g., `recalldesk_cust_CUST-1001` for Sarah Mitchell).
- **Zero Cross-Customer Leakage**: Every `acreate_bank`, `aretain`, `arecall`, `areflect`, `alist_memories`, and `adelete_bank` call passes that single customer's `bank_id`.
- **Idempotent Retention (`document_id` + `update_mode="replace"`)**:
  - Customer profile: `recalldesk_profile_<customer_id>`
  - Troubleshooting attempts: `recalldesk_attempt_<attempt_id>`
  - Repeated demo syncs (`POST /api/demo/sync-hindsight`) replace existing documents in place rather than duplicating memories.
- **Outcome Semantics**:
  - `success` -> `CONFIRMED RESOLUTION` (`successful_resolution` tag)
  - `failed` -> `FAILED TROUBLESHOOTING` (`failed_solution` tag)
  - `suggested` -> `SUGGESTED (UNVERIFIED)` (`suggested_unverified` tag)
  - Verified working solutions are protected in both `_analyze_problem()` and the UI so they cannot be falsely marked as failed.

---

## 4. Band AI Tier-2 Escalation Architecture

When an agent clicks **Escalate Tier-2** in the AI Support Workspace or triggers `POST /api/escalations/band`:

1. RecallDesk updates or creates an `Escalated` ticket in SQLite (`assigned_agent="Tier-2 Engineering"`).
2. `ConversationService.build_customer_brief()` gathers the customer's failed steps, previously working fixes, and Hindsight reflection.
3. `BandService.escalate_to_room()` redacts any secrets via `redact_sensitive_data()`, creates or targets a Band AI room via `band_rest.AsyncRestClient` (`create_agent_chat`, `create_agent_chat_event`, `create_chat_task`), and returns the real Band status (`connected`, `unconfigured`, `authentication_failure`, `connection_failure`, or `service_error`).
4. The escalation summary is retained in the customer's Hindsight bank.
