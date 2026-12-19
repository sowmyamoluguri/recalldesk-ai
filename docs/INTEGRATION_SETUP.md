# RecallDesk AI — External Integration Setup Guide

All external integrations degrade gracefully and report their exact status via `GET /api/health` and the **Settings** page (`connected`, `unconfigured`, `authentication_failure`, `connection_failure`, or `service_error`).

---

## 1. Environment File Setup

Copy `.env.example` to `.env` inside `recalldesk-ai/` (never commit `.env` to Git):

```powershell
cd "C:\Users\sowmy\OneDrive\Desktop\RecallDesk AI\recalldesk-ai"
Copy-Item .env.example .env
```

---

## 2. Groq LLM (`GROQ_API_KEY`)

1. Sign in to the Groq Console (`https://console.groq.com/`) and create an API key (`gsk_...`).
2. Add to `.env`:
   ```env
   GROQ_API_KEY=gsk_your_actual_groq_key
   GROQ_MODEL=openai/gpt-oss-120b
   GROQ_TIMEOUT_SECONDS=12
   ```
3. Restart the backend so `get_settings()` reloads `.env`.
4. Verification: `GET /api/health` calls the authenticated `AsyncGroq.models.list()` endpoint and confirms `GROQ_MODEL` appears in the account-visible model IDs before reporting `groq_status: "connected"`.

---

## 3. Vectorize Hindsight (`HINDSIGHT_API_KEY` / Local Server)

### Option A — Hindsight Cloud
1. Create a Hindsight Cloud API key in your Hindsight Cloud account. Use the API URL displayed on that account's **Connect** page; the current Cloud API default is `https://api.hindsight.ai`.
2. Add to `.env`:
   ```env
   HINDSIGHT_API_URL=https://api.hindsight.ai
   HINDSIGHT_API_KEY=your_actual_hindsight_key
   HINDSIGHT_MEMORY_BANK_PREFIX=recalldesk_cust_
   HINDSIGHT_TIMEOUT_SECONDS=10
   ```

### Option B — Local Hindsight Server
If running a local Hindsight instance on port `8888`:
```env
HINDSIGHT_API_URL=http://localhost:8888
HINDSIGHT_API_KEY=
HINDSIGHT_MEMORY_BANK_PREFIX=recalldesk_cust_
```

Verification: `GET /api/health` calls the official SDK's `Hindsight.aget_version()` and reports `hindsight_status: "connected"`. Then open **Demo Center** and click **Sync Demo Dataset to Hindsight** (safe to click repeatedly due to deterministic `document_id` upserts). Cloud memory is only shown as connected after that live health check succeeds.

---

## 4. Band AI (`BAND_API_KEY`) — Optional REST Tier-2 Escalation

RecallDesk uses the official `band-client-rest` `AsyncRestClient` for escalation; it does not run the Band WebSocket agent runtime in `backend/app/services/band_service.py`.

1. Register an agent on the Band platform (`https://app.band.ai/`) and create an agent API key. The API key identifies the agent; a separate `BAND_AGENT_ID` is not needed by this REST client.
2. Add to `.env`:
   ```env
   BAND_API_URL=https://app.band.ai
   BAND_API_KEY=your_band_agent_api_key
   # Agent identity is determined by BAND_API_KEY for this REST client. A running band-sdk WebSocket agent is not included.
   BAND_ESCALATION_CHAT_ID=   # Recommended: ID of an existing shared, staffed escalation room
   ```
3. Restart the backend. `GET /api/health` calls `client.agent_api_identity.get_agent_me()` and reports `band_status: "connected"` with your `@handle`.
4. If `BAND_API_KEY` is omitted, Tier-2 escalations still persist locally in SQLite and Hindsight while returning `band_status: "unconfigured"`.
