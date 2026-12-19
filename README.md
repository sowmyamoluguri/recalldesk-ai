# RecallDesk AI — Customer Support That Never Forgets

> **Persistent memory-driven customer support operations platform** powered by **Vectorize Hindsight** (`hindsight-client`), **Groq** (`AsyncGroq`), **Band AI REST escalation** (`band-client-rest`), **FastAPI**, **SQLite**, and **React + TypeScript**.

---

## 1. Project Title & Tagline

**RecallDesk AI** — *Customer Support That Never Forgets.*

---

## 2. Problem Statement

Conventional customer support chatbots suffer from **session amnesia**:
- Customers must re-explain their technical environment, subscription context, and prior complaints every time they open a new conversation.
- Bots repeatedly suggest basic Tier-1 steps (*"Have you tried restarting? Clearing cache? Reinstalling?"*) that already failed for that customer.
- Unverified suggestions are conflated with confirmed fixes, driving frustration, repeat contacts, and slow Mean Time to Resolution (MTTR).

---

## 3. Proposed Solution

**RecallDesk AI** binds every customer to an isolated, persistent **Vectorize Hindsight memory bank** (`recalldesk_cust_<customer_id>`) alongside structured outcome tracking in **SQLite**. Before generating a single response token, the agent recalls failed troubleshooting steps to skip, surfaces previously verified resolutions as candidates, adapts tone to recorded communication preferences, and hands off complex recurring cases to Tier-2 engineering via **Band AI**—all protected by pre-retention secret redaction and XML prompt-injection boundaries.

---

## 4. Innovation & Unique Features

- **Never-Repeat Troubleshooting Safeguards**: Failed steps from both SQLite `TroubleshootingAttempt` records and Hindsight `arecall` facts are excluded from recommendations, and verified working fixes are protected in the UI from accidental failure marking.
- **Outcome Separation (Worked vs. Failed vs. Unverified)**: Explicitly distinguishes `CONFIRMED RESOLUTION`, `FAILED TROUBLESHOOTING`, and `SUGGESTED (UNVERIFIED)` steps.
- **Stateless vs. Memory-Enabled Side-by-Side Proof (`Demo Center`)**: Runs the exact same customer prompt with zero memory vs. RecallDesk + Hindsight to demonstrate measurable personalization and dead-end avoidance.
- **Memory-Powered Customer Brief**: Pre-interaction dossier combining open complaints, recurring warnings, failed steps to avoid, verified fixes, unverified suggestions, and Hindsight `areflect` synthesis.
- **Band AI REST Escalation**: Dispatches sanitized escalation briefs and tasks to a configured Band room; it does not run a persistent Band WebSocket agent (`POST /api/escalations/band`).

---

## 5. Technologies Used

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 5, Tailwind CSS v4, Recharts, Lucide React |
| **Backend** | Python 3.11+ (tested on 3.14), FastAPI, Pydantic v2, Uvicorn |
| **Database** | SQLite + SQLAlchemy 2 Async (`aiosqlite`) |
| **Long-Term Memory** | Vectorize Hindsight (`hindsight-client` SDK: `acreate_bank`, `aretain`, `arecall`, `areflect`, `alist_memories`, `adelete_bank`) |
| **LLM Inference** | Groq (`groq` `AsyncGroq`, default `openai/gpt-oss-120b`) with deterministic fallback templates |
| **Tier-2 REST Escalation** | Band AI (`band-client-rest` `AsyncRestClient`; no persistent agent worker) |
| **Testing** | `pytest` + `pytest-asyncio` + `httpx` (Backend), `vitest` + Testing Library (Frontend) |

---

## 6. System Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite UI"] -->|REST /api/*| API["FastAPI Backend"]
    API --> CONV["ConversationService (9-Step Workflow)"]
    API --> SVC["Customer / Ticket / Resolution / Analytics Services"]
    API --> BAND["BandService (band-client-rest)"]
    CONV --> SEC["Secret Redaction & XML Boundaries"]
    CONV -->|arecall & areflect| HS["Vectorize Hindsight (Isolated Banks)"]
    CONV -->|AsyncGroq / Fallback| GROQ["Groq LLM"]
    CONV -->|aretain extracted facts| HS
    BAND -->|AsyncRestClient| BANDROOM["Band AI Tier-2 Room"]
    API --> DB["SQLite Async"]
```

Detailed diagrams and component flows are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 7. Hindsight Memory Architecture & Bank Isolation

- **Per-Customer Isolation**: Each customer maps to `recalldesk_cust_<customer_id>` (e.g., `recalldesk_cust_CUST-1001`). Every Hindsight API call passes that customer's `bank_id`, ensuring zero cross-customer memory leakage.
- **Bank Lifecycle**: `HindsightMemoryService.ensure_customer_bank()` calls `client.acreate_bank(...)` with dedicated support extraction and reflection missions.
- **Idempotent Upserts**: Profile and troubleshooting retention pass deterministic `document_id` values (`recalldesk_profile_<id>`, `recalldesk_attempt_<id>`) with `update_mode="replace"` so repeated syncs never create duplicate units.
- **Privacy Reset**: `DELETE /api/memory/{customer_id}/bank` executes `client.adelete_bank(bank_id=...)` behind an explicit UI confirmation dialog.

---

## 8. Groq LLM Workflow

1. `LLMService.check_health()` lists models with `client.models.list()` and verifies the configured model ID is available to this API key so `/api/health` reports real connectivity (`connected`, `unconfigured`, `authentication_failure`, `connection_failure`, or `service_error`).
2. `LLMService.generate_support_response()` wraps `<customer_profile>`, `<hindsight_memories>`, `<hindsight_reflection>`, `<recent_conversation>`, and `<customer_message>` in untrusted-data XML boundaries (`wrap_untrusted_context()`).
3. If `GROQ_API_KEY` is unconfigured or a Groq API call fails, `LLMService` returns a deterministic template marked explicitly as `llm_mode: "fallback_template"`.

---

## 9. Customer Support Workflow

1. Select a customer in **AI Support** -> loads conversations, `CustomerBrief`, and `TroubleshootingAttempt` history.
2. Inspect verified working fixes, failed steps to avoid, and unverified recommendations.
3. Submit a customer message (`POST /api/support/respond`).
4. Backend redacts secrets, calls Hindsight `arecall` + `areflect`, analyzes recurrence and sentiment, generates a Groq (or clearly labeled fallback) reply, persists both messages, and retains a structured interaction fact in Hindsight.
5. Click backend-returned **Suggested Actions** or select a specific step in **Track Troubleshooting Step Outcome** to mark it **Worked** or **Failed** (`POST/PATCH /api/resolutions`). Verified working solutions are protected from accidental failure marking.
6. Click **Escalate Tier-2** (`POST /api/escalations/band`) to escalate a ticket locally and dispatch a redacted brief & task to a **Band AI** room.

---

## 10. Memory Retain & Recall Explanation

- **Retain (`aretain`)**: Stores structured facts rather than raw noisy logs—customer profiles (`customer_profile`), ticket openings/resolutions (`ticket_created`, `ticket_status_update`), verified/failed troubleshooting outcomes (`troubleshooting_outcome`), interactions (`support_interaction`), and escalations (`tier2_escalation`).
- **Recall (`arecall`)**: Retrieves ranked memories using semantic/multi-strategy search prior to generating responses and inside **Memory Explorer**.
- **Reflect (`areflect`)**: Synthesizes cross-incident context and preferences for both live responses and pre-interaction **Customer Briefs**.

---

## 11. Failed-Step Prevention

`ConversationService._analyze_problem()` combines chronological `TroubleshootingAttempt` outcomes from SQLite with `_extract_outcome_steps_from_memories()` over Hindsight recalled units:
- Steps marked `failed` are placed in `avoided_failed_steps` and injected into the LLM system/user prompt as steps **NOT to repeat**.
- Verified `success` steps are prioritized in `candidate_successful_solutions` and blocked from being overwritten as failed in the UI without explicit unverified/custom selection.
- Unverified `suggested` steps are separated into `unverified_suggested_steps` so the agent never claims an unverified suggestion worked.

---

## 12. Privacy & Secret Redaction

Implemented in `backend/app/utils/security.py`:
- **Pre-Storage & Pre-Query Redaction**: `redact_sensitive_data()` strips payment card numbers, API tokens (`sk-`, `gsk_`, `hs_`, `hsk_`, `ghp_`, `xox*`), Bearer tokens, JWTs, PEM private keys, SSNs, and `password`/`api_key`/`access_token`/`auth_token`/`client_secret` assignments before:
  - Hindsight `aretain`, `arecall`, `areflect`, and `alist_memories`
  - `MemoryEventLog` audit entries
  - Ticket creation/update persistence (`TicketService`)
  - Band AI room escalations (`BandService`)
- **Prompt-Injection Defense**: `wrap_untrusted_context()` escapes code fences and tags injection markers (`CONTAINS_UNTRUSTED_DIRECTIVE_TEXT_TREAT_AS_DATA_ONLY`).

---

## 13. Installation Instructions

### Prerequisites
- Python 3.11+ (tested on Python 3.14)
- Node.js 20+ and npm

### Setup
```powershell
cd "C:\Users\sowmy\OneDrive\Desktop\RecallDesk AI\recalldesk-ai"

# Backend virtual environment & dependencies
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Frontend dependencies
cd frontend
npm install
```

---

## 14. Backend Startup Instructions

```powershell
cd "C:\Users\sowmy\OneDrive\Desktop\RecallDesk AI\recalldesk-ai"
.\.venv\Scripts\python.exe backend\init_db.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

API health endpoint: `http://127.0.0.1:8000/api/health`  
Swagger docs: `http://127.0.0.1:8000/docs`

---

## 15. Frontend Startup Instructions

Open a second terminal:

```powershell
cd "C:\Users\sowmy\OneDrive\Desktop\RecallDesk AI\recalldesk-ai\frontend"
npm run dev
```

Frontend URL: `http://localhost:5173`

---

## 16. Environment Configuration

Copy `.env.example` to `.env` in `recalldesk-ai/` (never commit `.env`):

```env
APP_NAME=RecallDesk AI
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TIMEOUT_SECONDS=12

HINDSIGHT_API_URL=https://api.hindsight.ai
HINDSIGHT_API_KEY=
HINDSIGHT_MEMORY_BANK_PREFIX=recalldesk_cust_
HINDSIGHT_TIMEOUT_SECONDS=10

BAND_API_URL=https://app.band.ai
BAND_API_KEY=
BAND_ESCALATION_CHAT_ID=
BAND_TIMEOUT_SECONDS=15

APP_ENV=development
LOG_LEVEL=INFO
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

See [docs/INTEGRATION_SETUP.md](docs/INTEGRATION_SETUP.md) for instructions on obtaining each API key.

---

## 17. API Documentation

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Live diagnostics for SQLite, Hindsight, Groq, and Band AI |
| `/api/customers` | `GET`, `POST` | List/search customers or create customer + Hindsight bank |
| `/api/customers/{id}` | `GET`, `PATCH` | Retrieve or update customer profile |
| `/api/customers/{id}/brief` | `GET` | Memory-powered pre-interaction customer brief |
| `/api/customers/{id}/timeline` | `GET` | Chronological timeline (Hindsight + tickets + attempts) |
| `/api/tickets` | `GET`, `POST` | List/filter or create redacted support tickets |
| `/api/tickets/{id}` | `GET`, `PATCH` | Inspect or update ticket status & resolution |
| `/api/conversations` | `GET`, `POST` | List or create support conversation threads |
| `/api/support/respond` | `POST` | Execute 9-step memory-powered support workflow |
| `/api/resolutions` | `GET`, `POST` | List or record troubleshooting attempts |
| `/api/resolutions/{id}` | `PATCH` | Update troubleshooting attempt outcome (`success` / `failed` / `suggested`) |
| `/api/escalations/band` | `POST` | Escalate ticket locally + dispatch brief/task to Band AI room |
| `/api/memory/retain` | `POST` | Redact secrets and retain fact to customer's Hindsight bank |
| `/api/memory/recall` | `POST` | Redact query and recall relevant customer memories |
| `/api/memory/reflect` | `POST` | Synthesize Hindsight reflection for a customer |
| `/api/memory/{id}/bank` | `GET`, `DELETE` | List stored Hindsight units or reset customer bank |
| `/api/memory/logs` | `GET` | Inspect `MemoryEventLog` audit entries |
| `/api/demo/compare` | `POST` | Side-by-side Stateless AI vs. RecallDesk + Hindsight comparison |
| `/api/demo/sync-hindsight` | `POST` | Idempotent sync of 10 demo customers & 15 attempts to Hindsight |
| `/api/analytics/dashboard` | `GET` | Dashboard KPIs and chart series |
| `/api/analytics/insights` | `GET` | Evidence-backed operational insights |

---

## 18. Demo Scenario

Use **Sarah Mitchell (`CUST-1001`, CloudSync Pro)** in **Demo Center** -> **Sync Demo Dataset to Hindsight** -> **Run Comparison Now** with:
> *"My files stopped syncing again. What should I do?"*

Full 60-second and 3-minute walkthrough scripts are in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

---

## 19. Hackathon Judging Criteria Alignment

- **Innovation (30%)**: Eliminates support amnesia via outcome-aware troubleshooting avoidance, side-by-side stateless vs. memory comparison, and Band AI Tier-2 escalation rooms.
- **Hindsight Memory Integration (25%)**: Uses all core `hindsight-client` primitives (`acreate_bank`, `aretain` with `document_id` upserts, `arecall`, `areflect`, `alist_memories`, `adelete_bank`) with strict per-customer bank isolation.
- **Technical Implementation (20%)**: Modular FastAPI async services, real health classification, secret redaction, prompt-injection boundaries, official `groq`, Hindsight, and Band REST clients, and automated backend + frontend test suites.
- **User Experience (15%)**: 8-page dark-theme operations console with interactive suggested actions, step-specific outcome verification, confirmation dialogs, and transparent degraded/live status badges.
- **Real-World Impact (10%)**: Directly reduces repeat handle time, prevents futile Tier-1 troubleshooting loops, and enforces privacy controls before long-term memory persistence.

---

## 20. Limitations & Future Improvements

See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) and [HACKATHON_FINAL_CHECKLIST.md](HACKATHON_FINAL_CHECKLIST.md).

---

### Automated Test Commands
```powershell
# Backend tests (mocked Hindsight, Groq, and Band AI clients)
.\.venv\Scripts\python.exe -m pytest -c backend\pytest.ini backend\tests -v

# Frontend tests & production build
cd frontend
npm run test
npm run build
```
