# RecallDesk AI — Live Demo Scripts

> **Pre-Demo Check**: Verify `GET http://127.0.0.1:8000/api/health` and confirm whether Hindsight Cloud, Groq, and Band AI are live (`connected`) or running in honest fallback/unconfigured mode (`fallback_template` / `degraded`). Never claim a service is connected if Settings shows `unconfigured`.

---

## 1. 60-Second Hackathon Demo Script

1. **[0:00–0:10] Problem & Dashboard (`Dashboard`)**
   - *"Support bots suffer from session amnesia—forcing customers to repeat their setup and failed restarts every single ticket. RecallDesk AI gives every customer an isolated Hindsight memory bank."*
   - Show live KPIs: 10 customers, 21 tickets, recurring issues, verified fixes vs failed attempts blocked.

2. **[0:10–0:22] Customer History (`Customers` -> Sarah Mitchell `CUST-1001`)**
   - Show Sarah Mitchell (`CloudSync Pro`, Enterprise, `At Risk`).
   - Point out her troubleshooting log: *Restarted CloudSync application* (**failed**), *Reinstalled CloudSync Pro desktop client* (**failed**), *Cleared local cache directory* (**failed**), while **Reset account synchronization token** (**success**).

3. **[0:22–0:38] Memory vs No-Memory Proof (`Demo Center`)**
   - Click **Sync Demo Dataset to Hindsight** (if Hindsight Cloud is connected).
   - Click **Run Comparison Now** for Sarah's prompt: *"My files stopped syncing again. What should I do?"*
   - Compare **A. Stateless AI** (repeats restart/clear cache/reinstall) vs **B. RecallDesk AI (Hindsight Memory Enabled)** (skips the 3 failed steps, surfaces **Reset account synchronization token**, respects her concise preference).

4. **[0:38–0:52] Live Support & Outcome Learning (`AI Support`)**
   - Send a follow-up message as Sarah.
   - Show the **Memory-Powered Customer Brief** separating **Failed Steps to AVOID Repeating**, **Verified Working Solutions**, and **Unverified Recommendations**.
   - Show clickable **Suggested Actions** in chat and the step selector where verified working fixes are protected from accidental failure marking.

5. **[0:52–1:00] Memory Inspector & Privacy (`Memory Explorer`)**
   - Run **Recall** / **Reflect** on `recalldesk_cust_CUST-1001`, show the chronological timeline, and retain a note containing a test card number (`4532 1234 5678 9010`) to prove automatic pre-retention secret redaction.

---

## 2. 3-Minute Deep-Dive Demo Script

1. **[0:00–0:30] Hook & Architecture**
   - Explain why context windows are not memory. Show `Settings & Health` displaying real health diagnostics for Hindsight, Groq, Band AI, and SQLite.

2. **[0:30–1:05] Per-Customer Bank Isolation & Demo Dataset**
   - Inspect `Customers` (`Sarah Mitchell` `CUST-1001` vs `Marcus Vance` `CUST-1002` vs `Carlos Mendez` `CUST-1010`).
   - Show `recalldesk_cust_CUST-1001` vs `recalldesk_cust_CUST-1002` and explain deterministic `document_id` upserts (`recalldesk_profile_*`, `recalldesk_attempt_*`) so syncing never creates duplicate memories.

3. **[1:05–1:45] Side-by-Side Comparison (`Demo Center`)**
   - Run Sarah Mitchell's sync prompt, then switch to Marcus Vance (*"Our renewal payment failed again. Should I just retry it in the billing portal?"*) to prove customer-specific memory isolation across products (`CloudSync Pro` vs `VaultPay Billing`).

4. **[1:45–2:30] End-to-End Support & Outcome Verification (`AI Support`)**
   - Switch to Carlos Mendez (`CUST-1010`) to show an **Unverified Recommendation** (`Extend offline refresh TTL to 72 hours via MDM policy`).
   - Select that step in **Track Troubleshooting Step Outcome**, click **Mark Worked**, and show it immediately promote to **Verified Working Solutions** and retain in Hindsight.
   - Click **Escalate Tier-2** to show a ticket created/escalated locally and dispatched to Band AI (or clearly logged as awaiting Band credentials when unconfigured).

5. **[2:30–3:00] Privacy Guard, Timeline & Insights (`Memory Explorer` + `AI Insights` + `Tickets`)**
   - Retain a note with a mock API key and card number -> inspect the sanitized output and `MemoryEventLog` audit trail.
   - Open **Reset Bank** to demonstrate the confirmation modal showing customer name and bank ID, then cancel safely.
   - Finish on **AI Insights** showing recurring complaint patterns and never-repeat safeguards backed by persisted data.
