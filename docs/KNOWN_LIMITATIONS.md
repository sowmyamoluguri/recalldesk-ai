# RecallDesk AI — Known Limitations & Future Improvements

## Current Limitations

1. **External Credentials Required for Live AI/Memory Calls**
   - Without `GROQ_API_KEY`, `HINDSIGHT_API_KEY`, and `BAND_API_KEY`, RecallDesk runs honestly in fallback/unconfigured mode (`fallback_template` responses and SQLite-backed ticket/troubleshooting logs).
2. **Settings Cache Requires Process Restart on `.env` Edits**
   - `get_settings()` in `backend/app/config.py` uses `@lru_cache`, so editing `.env` requires restarting the FastAPI `uvicorn` process to pick up new credentials.
3. **Rule-Based Classification & Sentiment Scoring**
   - `SentimentService.analyze()` uses deterministic keyword heuristics and scoring rules rather than an LLM classifier, keeping classification fast and offline-capable at the expense of nuanced sarcasm or complex multi-domain phrasing.
4. **Regex-Based Secret Redaction**
   - `redact_sensitive_data()` catches credit cards, API keys (`sk-`, `gsk_`, `hs_`, `hsk_`, `ghp_`, `xox*`), Bearer tokens, JWTs, PEM private keys, SSNs, and `password`/`api_key`/`token` assignments, but cannot guarantee detection of arbitrary unlabeled secrets or 13–19 digit numeric tracking IDs.
5. **Band AI Integration Scope**
   - `BandService` implements the Band REST escalation bridge: identity check, room creation, attention event, and task (`band-client-rest`) at `https://app.band.ai`. It does not run a persistent `band-sdk` WebSocket agent, and creating a room does not establish that a Tier-2 colleague is present or receives the escalation. Configure an existing shared `BAND_ESCALATION_CHAT_ID` when routing to a staffed room.
6. **AI Insights Source Scope**
   - `AnalyticsService.generate_insights()` computes operational insights strictly from persisted SQLite tables (`Customer`, `Ticket`, `TroubleshootingAttempt`) rather than aggregating live Hindsight `areflect` calls across all banks on every page load.
7. **Single-Tenant Demo Auth**
   - Built as a hackathon operations console without multi-user RBAC or SSO login in front of the agent dashboard.
   - Docker published ports are loopback-bound; do not expose the app to untrusted networks.

## Planned Improvements

- Run a background `band.Agent` WebSocket worker so Tier-2 engineers replying in Band AI rooms automatically update the linked RecallDesk ticket and Hindsight bank.
- Add periodic Hindsight `areflect` insight synthesis cached in SQLite for **AI Insights**.
- Add Luhn validation to credit card redaction to avoid masking 13–19 digit shipping/order IDs.
- Add agent authentication and role-based access control for production multi-team deployment.
