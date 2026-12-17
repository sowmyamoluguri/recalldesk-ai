# RecallDesk AI — Technical Audit, Requirements Matrix & Implementation Plan

> **Project**: RecallDesk AI — *Customer Support That Never Forgets*  
> **Audit Date**: 2026-12-17  
> **Scope**: Read-only repository & live-service audit (`http://127.0.0.1:8000`, `http://localhost:5173`)

---

## 1. Executive Summary & Live Environment Status

RecallDesk AI has a solid, well-structured full-stack foundation (FastAPI + async SQLite + React/Vite/Tailwind + `hindsight-client` + `groq`), with 10 realistic demo customers, 21 tickets, 15 troubleshooting attempts, and 6 conversations pre-seeded in `backend/recalldesk.db`.

However, **an inspection of the running services and source code reveals that the live system is currently operating in degraded/fallback mode and is not yet hackathon-submission ready**:

1. **Live Backend Status (`GET http://127.0.0.1:8000/api/health`)**:
   - `status`: `"degraded"`
   - `database`: `"connected"`
   - `hindsight_status`: `"unconfigured"` (`HINDSIGHT_API_KEY` not active in the running process)
   - `groq_status`: `"unconfigured"` (`GROQ_API_KEY` not active in the running process)
   - *Note*: A `.env` file exists at `recalldesk-ai/.env`, so either it still contains placeholder/empty credentials or the running `uvicorn` server started before `.env` was edited (`get_settings()` uses `@lru_cache` and `--reload` does not reload `.env` changes).
2. **Git & GitHub Status**:
   - `git status` reports `fatal: not a git repository`. No `.git` repo or `.gitignore` exists in `recalldesk-ai/`.
3. **Band AI Status**:
   - **Not implemented anywhere in the codebase** (zero references, SDK dependencies, or endpoints). External verification confirms **Band AI (`band.ai`)** is a multi-agent & human-in-the-loop room communication platform (`band-sdk` Python SDK, `@mention` routing, WebSocket/REST transport using `BAND_AGENT_ID`, `BAND_API_KEY`, `BAND_REST_URL`, `BAND_WS_URL`).

---

## 2. Phase 1 — Codebase & Feature Audit

### A. Feature Implementation Classification

| Feature / Component | Classification | Actual Behavior & Evidence |
| :--- | :--- | :--- |
| **Dashboard (`DashboardPage.tsx`)** | Implemented (DB-backed) | Fetches real SQLite metrics via `GET /api/analytics/dashboard` (`analytics_service.py`). Displays KPI cards and Recharts graphs. Shows degraded banner when `hindsight_status !== "connected"`. |
| **AI Support (`SupportWorkspacePage.tsx`)** | Implemented (Currently Fallback Mode) | Calls `POST /api/support/respond` (`conversation_service.py` 9-step workflow). Currently runs deterministic templates (`_fallback_memory_response` in `llm_service.py`) and zero Hindsight recall because live keys are unconfigured in running backend. |
| **Customers (`CustomersPage.tsx`)** | Implemented (DB + Hindsight on create) | CRUD (`GET/POST /api/customers`, `GET /api/customers/{id}/brief`) works against SQLite. Calls `ensure_customer_bank` + `retain_memory` on customer creation. |
| **Tickets (`TicketsPage.tsx`)** | Implemented (DB + Hindsight on create/update) | Filterable ticket list, modal creation, and status/summary update (`ticket_service.py`). Retains ticket events to Hindsight when connected. |
| **Memory Explorer (`MemoryExplorerPage.tsx`)** | Implemented (Currently Degraded Mode) | Live `Recall`, `Reflect`, `Retain`, bank listing, privacy bank deletion, and timeline (`GET /api/customers/{id}/timeline`). With Hindsight unconfigured, `Recall`/`Reflect`/bank units return degraded empty results while timeline falls back to SQLite records. |
| **AI Insights (`InsightsPage.tsx`)** | Implemented (SQLite-only, No Hindsight Reflect) | `AnalyticsService.generate_insights()` computes 5 evidence-backed insights strictly from SQLite tables (`Customer`, `Ticket`, `TroubleshootingAttempt`). Does not query Hindsight `reflect` or conversation-only Hindsight facts. |
| **Demo Center (`DemoCenterPage.tsx`)** | Implemented (Has State Bug + Currently Fallback) | Runs `POST /api/demo/compare` (Stateless vs Memory-enabled) and `POST /api/demo/sync-hindsight`. Currently uses fallback templates & local SQLite history due to unconfigured keys; has a stale-state bug on the "Run Comparison Now" quick-walkthrough button. |
| **Settings (`SettingsPage.tsx`)** | Implemented (Read-Only Health View) | Displays `GET /api/health` status for Hindsight, Groq, and SQLite plus `.env` reference snippet. Does not allow runtime diagnostics or live Groq ping verification. |
| **Hindsight Integration (`hindsight_service.py`)** | Implemented SDK Wrapper (Unverified Live) | Uses official `hindsight-client` (`aget_version`, `acreate_bank`, `aretain`, `arecall`, `areflect`, `alist_memories`, `adelete_bank`) with bank isolation `recalldesk_cust_<id>`. Not yet verified end-to-end against live Hindsight Cloud. |
| **Groq Integration (`llm_service.py`)** | Implemented SDK Wrapper (Unverified Live) | Uses `AsyncGroq` (`groq==1.7.0`) with XML prompt boundaries (`wrap_untrusted_context`). Currently inactive in live server; `health_check()` only checks string presence, not live API connectivity. |
| **Secret Redaction (`security.py`)** | Implemented (Needs Query Redaction & Hardening) | Redacts cards, `sk-`/`gsk_`/`hs_`/`hsk_`/`ghp_`/`xox*-` tokens, Bearer tokens, JWTs, password assignments, and SSNs before `aretain()`. |
| **Band AI Integration** | **Missing (0% Implemented)** | No `band-sdk` dependency, config, agent adapter, or room/escalation workflow exists. |

### B. Broken, Incomplete, or Fragile Areas Found in Code

1. **Unverified Live Hindsight Cloud & Groq Execution (`main.py`, `config.py`, `.env`)**
   - `GET /api/health` reports `hindsight_status: "unconfigured"` and `groq_status: "unconfigured"`.
   - `health_check()` (`main.py:108`) checks `settings.groq_configured` (non-empty string) rather than making a lightweight live check, so an invalid `GROQ_API_KEY` would still report `"connected"` in Settings while silently falling back to `fallback_template` on chat requests.
2. **Outcome Tracking Button Hardcodes Step Name (`SupportWorkspacePage.tsx:138-167`)**
   - Clicking **Solution Worked** or **Solution Failed** picks `lastResult?.analysis.candidate_successful_solutions[0] || brief?.previous_successful_solutions[0] || "Recommended AI troubleshooting step"`.
   - If an AI message suggests a brand-new step (or if the user clicks "Solution Failed" on Sarah), it either records the generic string `"Recommended AI troubleshooting step"` or marks Sarah's *working* step (`Reset account synchronization token`) as **failed**, corrupting future recommendations.
   - Recording a successful resolution does not update an associated open ticket to `Resolved`.
3. **Hardcoded Keyword Extraction for Hindsight-Recalled Failed Steps (`conversation_service.py:170-175`)**
   - `_analyze_problem` only extracts failed steps from `recalled_memories` if the text contains `"failed"` AND one of four hardcoded strings (`"restarted"`, `"reinstalled"`, `"cleared local cache"`, `"payment retry"`). Any new failure retained purely in Hindsight memory is omitted from `analysis.avoided_failed_steps` and the UI's "Avoided Repeated Troubleshooting" list.
4. **Non-Idempotent Demo Sync & Missing Auto-Sync (`seed.py:398-486`, `main.py:72`)**
   - `sync_demo_memories_to_hindsight()` calls `retain_memory()` without passing `document_id` (which `Hindsight.aretain` supports). Clicking **Sync Demo Dataset to Hindsight** multiple times duplicates the same profile and troubleshooting memories in Hindsight Cloud.
   - `lifespan()` in `main.py` passes `sync_to_hindsight=False`, so Hindsight Cloud banks remain empty until manually synced.
5. **Unused `suggested_actions` in Chat UI (`SupportWorkspacePage.tsx`, `conversation_service.py:360`)**
   - The backend computes and persists `suggested_actions` on every AI message, and `types/api.ts` defines `suggested_actions: string[]`, but `SupportWorkspacePage.tsx` never renders them as clickable action pills.
6. **Stale State Closure on Guided Demo Button (`DemoCenterPage.tsx:180-185`)**
   - Clicking **"Run Comparison Now"** calls `setCustomerId("CUST-1001")`, `setQuery(DEMO_PRESETS[0].prompt)`, and immediately `runComparison()`, which reads the *previous* `customerId` and `query` state before React re-renders.
7. **SQLite `DATABASE_URL` Path Ambiguity (`.env.example:17`, `config.py:32`)**
   - `.env.example` sets `DATABASE_URL=sqlite+aiosqlite:///./recalldesk.db` (relative to CWD, e.g., `recalldesk-ai/recalldesk.db` when run from repo root), whereas `config.py` defaults to `backend/recalldesk.db` (where the pre-seeded DB resides).
8. **Security & Privacy Gaps (`security.py`, `main.py`, `ticket_service.py`, `MemoryExplorerPage.tsx`)**
   - `POST /api/memory/recall` and `POST /api/memory/reflect` log raw `payload.query` to `MemoryEventLog.query_or_summary` and send it to Hindsight without running `redact_sensitive_data()`.
   - `POST /api/tickets` stores raw `title`/`description` in SQLite without redacting embedded secrets before DB persistence.
   - `MemoryExplorerPage.tsx` `handleDeleteBank()` (`Reset Bank`) immediately calls `DELETE /api/memory/{customerId}/bank` with **no confirmation dialog**.
   - `credit_card` regex (`\b(?:\d[ -]*?){13,19}\b`) can over-match 13+ digit order/tracking IDs; private keys (`-----BEGIN ... PRIVATE KEY-----`) are not redacted.
   - Missing `.gitignore` risks committing `.env`, `.venv/`, `node_modules/`, and `recalldesk.db` to GitHub.
9. **Test Suite Gaps (`test_recalldesk.py`, `App.test.tsx`)**
   - Backend has 3 tests (all using `FakeHindsightClient` and `FakeGroqClient`). Missing tests for `POST /api/support/respond` multi-turn flow, `POST/PATCH /api/resolutions`, `POST /api/memory/reflect`, `GET/DELETE /api/memory/{id}/bank`, `POST /api/demo/sync-hindsight`, and opt-in live integration checks.
   - Frontend has 1 test (`Sidebar` only); zero tests for workspace, memory explorer, demo center, or API client.

---

## 3. Phase 2 — Hackathon Requirements Matrix

| Criterion (Weight) | Required Features | Existing Implementation | Missing Implementation | Evidence / Code Files | Tests Required | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Innovation (30%)** | Novel memory-driven support paradigm (never-repeat safeguards, stateless vs memory proof, outcome-based learning, multi-agent collaboration) | 9-step memory workflow, `Stateless vs Memory` comparison, `TroubleshootingAttempt` outcome schema, `CustomerBrief` | Live end-to-end proof with real LLM + Hindsight; interactive step-specific outcome verification in chat; **Band AI** multi-agent/escalation room integration | `backend/app/services/conversation_service.py`, `backend/app/services/resolution_service.py`, `frontend/src/pages/DemoCenterPage.tsx`, `frontend/src/pages/SupportWorkspacePage.tsx` | Multi-turn learning test (fail -> avoid -> succeed -> recall), comparison output diff test | **Critical** |
| **2. Hindsight Memory Integration (25%)** | Real Hindsight Cloud `acreate_bank`, `aretain`, `arecall`, `areflect`, `alist_memories`, `adelete_bank`; isolated per-customer banks; cross-session learning | `HindsightMemoryService` wrapping official `hindsight-client` SDK; `recalldesk_cust_<id>` bank isolation; `MemoryEventLog` audit table | Live `HINDSIGHT_API_KEY` verified against Hindsight Cloud; idempotent `document_id` on demo sync; dynamic failed-step extraction from Hindsight recalled units; Hindsight-backed insights | `backend/app/services/hindsight_service.py`, `backend/app/seed.py`, `backend/app/services/conversation_service.py` | Live Hindsight Cloud smoke test (retain -> recall -> reflect -> list -> delete), isolation test, idempotent sync test | **Critical** |
| **3. Technical Implementation (20%)** | Real Groq LLM integration, clean FastAPI + SQLite + React architecture, error handling, secret redaction, prompt-injection defense, automated tests, **Band AI** SDK/API integration | `AsyncGroq` client with fallback templates, XML context wrappers, `redact_sensitive_data()`, SQLAlchemy async models, 3 backend + 1 frontend tests | Live `GROQ_API_KEY` verified + real Groq health check; **Band AI** (`band-sdk`) agent/room integration; DB path consistency; expanded backend & frontend tests; `.gitignore` + GitHub repo | `backend/app/services/llm_service.py`, `backend/app/utils/security.py`, `backend/app/main.py`, `backend/app/config.py`, `backend/tests/test_recalldesk.py`, `frontend/src/__tests__/App.test.tsx` | Live Groq check, recall/reflect query redaction test, API route coverage for resolutions/conversations/bank CRUD, frontend page tests | **Critical** |
| **4. User Experience (15%)** | Intuitive 8-page support ops console, clear degraded/live indicators, smooth 60s demo flow, actionable chat controls, safe destructive actions | Dark-mode Tailwind UI across 8 pages, Recharts dashboard, Customer Brief sidebar, degraded banners | Render clickable `suggested_actions` in chat; editable/selectable step input for `Solution Worked`/`Failed`; fix `DemoCenterPage` stale-state comparison bug; confirmation modal before `Reset Bank` | `frontend/src/pages/SupportWorkspacePage.tsx`, `frontend/src/pages/DemoCenterPage.tsx`, `frontend/src/pages/MemoryExplorerPage.tsx`, `frontend/src/pages/DashboardPage.tsx` | Frontend interaction tests for `SupportWorkspacePage`, `DemoCenterPage`, and `MemoryExplorerPage` | **High** |
| **5. Real-World Impact & Deliverables (10%)** | Measurable support impact (MTTR, zero repeated steps, escalation triage), GitHub repo, live demo, video, articles/social posts, architecture docs | `docs/HACKATHON_DELIVERABLES.md` (draft presentation, article, social post, 60s script), `README.md` with Mermaid diagrams | Initialized Git/GitHub repo with `.gitignore`, final architecture docs (including Band AI once integrated), recorded demo video, team member article/social/video links | `README.md`, `docs/HACKATHON_DELIVERABLES.md` | End-to-end 60-second demo dry-run verification against live services | **High** |

---

## 4. Phase 3 — Ordered Implementation Plan

1. **Configure & Verify Live Hindsight Cloud + Groq Credentials (No Code Rewrite)**
   - Verify `recalldesk-ai/.env` has valid `GROQ_API_KEY`, `HINDSIGHT_API_KEY`, `HINDSIGHT_API_URL=https://api.hindsight.vectorize.io`, and consistent `DATABASE_URL` pointing to `backend/recalldesk.db`.
   - Restart backend cleanly when ready and verify `GET /api/health` returns `hindsight_status: "connected"` and `groq_status: "connected"`.
   - Add a real lightweight Groq connectivity check (cached or optional probe) in `llm_service.py` / `/api/health` so invalid Groq keys are surfaced honestly rather than masked as `"connected"`.
2. **Ensure Persistent Customer-Specific Memory & Idempotent Hindsight Sync**
   - Pass deterministic `document_id` values in `hindsight_service.py` / `seed.py` (`sync_demo_memories_to_hindsight`) so re-syncing demo banks never creates duplicate memories in Hindsight Cloud.
   - Run demo sync and verify Sarah Mitchell (`CUST-1001`), Marcus Vance (`CUST-1002`), and Priya Nair (`CUST-1003`) each have isolated populated Hindsight banks.
3. **Fix Memory Retrieval, Never-Repeat Safeguards & Outcome Tracking**
   - Improve `ConversationService._analyze_problem` (`conversation_service.py`) to parse structured `FAILED` and `CONFIRMED RESOLUTION` facts recalled from Hindsight dynamically (not just 4 hardcoded keywords).
   - Fix `SupportWorkspacePage.tsx` outcome tracking so agents select or enter the exact step being marked `Worked` or `Failed`, render `ai_message.suggested_actions` as interactive buttons, and optionally resolve the active ticket when a fix succeeds.
4. **Clarify & Implement Band AI Integration (`band.ai` / `band-sdk`)**
   - Confirm your Band AI credentials (`BAND_AGENT_ID`, `BAND_API_KEY`) and intended role (e.g., RecallDesk operating as a `@recalldesk` agent inside a Band room, or automatic Tier-2 escalation posting customer brief + avoided steps into a Band support room).
   - Implement `backend/app/services/band_service.py` using the official `band-sdk` (with transparent degraded/unconfigured handling if keys are absent) and wire it into escalation / Support Workspace.
5. **Upgrade Memory Explorer, AI Insights & Demo Center Reliability**
   - Fix `DemoCenterPage.tsx` `"Run Comparison Now"` stale closure by passing `(customerId, query)` explicitly into `runComparison(targetCustomerId, targetQuery)`.
   - Enhance `AnalyticsService.generate_insights()` to optionally incorporate Hindsight `reflect` summaries across high-risk customers when connected.
   - Add confirmation prompt before `Reset Bank` (`DELETE /api/memory/{id}/bank`) in `MemoryExplorerPage.tsx`.
6. **Harden Privacy, Redaction & Validation**
   - Run `redact_sensitive_data()` on `recall`/`reflect` queries before Hindsight transmission and `MemoryEventLog` persistence, and on ticket creation descriptions before storing/retaining.
   - Refine `credit_card` regex (Luhn check or delimiter awareness) to avoid redacting benign IDs, and add private-key pattern redaction.
7. **Expand Automated Test Suite & Verify Live End-to-End Demo**
   - Add backend tests covering multi-turn `/api/support/respond`, `/api/resolutions`, `/api/memory/reflect`, `/api/memory/{id}/bank` GET/DELETE, `/api/demo/sync-hindsight`, and query redaction.
   - Add frontend Vitest tests for `SupportWorkspacePage` and `DemoCenterPage`.
   - Execute full 60-second demo script live against Hindsight Cloud + Groq.
8. **GitHub Repository & Hackathon Deliverables Finalization**
   - Add comprehensive `.gitignore` (excluding `.env`, `.venv/`, `node_modules/`, `dist/`, `*.db` or keeping demo DB intentionally per choice).
   - Initialize Git repository, verify clean commit history, update `README.md` + `docs/HACKATHON_DELIVERABLES.md` with final Band AI + Hindsight architecture details, and complete team articles, social posts, and demo video.

---

## 5. First Recommended Implementation Task

**Task 1: Verify & Activate Live Hindsight Cloud + Groq Connectivity (plus Groq Health Probe & DB Path Alignment)**

Why first? Until the running backend connects to real **Hindsight Cloud** and **Groq**, every conversation, comparison, and Memory Explorer test runs on offline fallback templates and local SQLite records. Getting live `hindsight_status: "connected"` and `groq_status: "connected"` unblocks end-to-end verification of `aretain`, `arecall`, `areflect`, and real LLM generation across the entire app.
