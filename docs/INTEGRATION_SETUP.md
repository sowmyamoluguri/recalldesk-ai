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
   GROQ_MODEL=llama-3.3-70b-versatile
   ```
3. Restart the backend so `get_settings()` reloads `.env`.
4. Verification: `GET /api/health` executes `AsyncGroq.models.retrieve(GROQ_MODEL)` and reports `groq_status: "connected"`.

---

## 3. Vectorize Hindsight (`HINDSIGHT_API_KEY` / Local Server)

### Option A — Hindsight Cloud
1. Obtain a Hindsight Cloud API key (`hs_...` / `hsk_...`) from Vectorize Hindsight (`https://hindsight.vectorize.io` / `https://api.hindsight.vectorize.io`).
2. Add to `.env`:
   ```env
   HINDSIGHT_API_URL=https://api.hindsight.vectorize.io
   HINDSIGHT_API_KEY=your_actual_hindsight_key
   HINDSIGHT_MEMORY_BANK_PREFIX=recalldesk_cust_
   ```

### Option B — Local Hindsight Server
If running a local Hindsight instance on port `8888`:
```env
HINDSIGHT_API_URL=http://localhost:8888
HINDSIGHT_API_KEY=
HINDSIGHT_MEMORY_BANK_PREFIX=recalldesk_cust_
```

Verification: `GET /api/health` calls `Hindsight.aget_version()` and reports `hindsight_status: "connected"`. Then open **Demo Center** and click **Sync Demo Dataset to Hindsight** (safe to click repeatedly due to deterministic `document_id` upserts).

---

## 4. Band AI (`BAND_API_KEY`) — Optional Multi-Agent Tier-2 Escalation

RecallDesk uses the official `band-sdk` (`band-client-rest` `AsyncRestClient`) in `backend/app/services/band_service.py`.

1. Register an agent on the Band platform (`https://app.band.ai/`) to obtain your agent API key (and optional agent UUID / target room ID).
2. Add to `.env`:
   ```env
   BAND_API_URL=https://api.band.ai
   BAND_API_KEY=your_band_agent_api_key
   BAND_AGENT_ID=your_band_agent_uuid
   BAND_ESCALATION_CHAT_ID=   # Optional: leave blank to auto-create a Tier-2 room per escalation
   ```
3. Restart the backend. `GET /api/health` calls `client.agent_api_identity.get_agent_me()` and reports `band_status: "connected"` with your `@handle`.
4. If `BAND_API_KEY` is omitted, Tier-2 escalations still persist locally in SQLite and Hindsight while returning `band_status: "unconfigured"`.
