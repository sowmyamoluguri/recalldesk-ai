# RecallDesk AI — Live Demo Scripts

> **Pre-Demo Check**: Verify `GET http://127.0.0.1:8000/api/health` and confirm whether Hindsight Cloud, Groq, and Band AI are live (`connected`) or running in honest fallback/unconfigured mode (`fallback_template` / `degraded`). Never claim a service is connected if Settings shows `unconfigured`.

---

## 1. 60-Second Memory Demo (guided flow; allow 90 seconds if entering outcomes live)

Use synthetic customer Liam (`CUST-1006`), who has no troubleshooting attempts in the seeded database. The UI records outcomes in SQLite; say whether Hindsight is connected based on Settings.

1. **First interaction:** Start a new conversation for Liam and ask: *?We?re seeing duplicate conflict files under /Footage/2026. What should I check??* Show the actual support reply and its provenance.
2. **Record failure:** In Track Troubleshooting Step Outcome, record *?Checked whether one affected file was queued in the sync client?* as **Failed**.
3. **Cross-conversation recall:** Start a new conversation for Liam and repeat the prompt. Show that the failed step appears in the local troubleshooting memory and is excluded from repeated recommendations.
4. **Verify and recall a solution:** After confirming the synthetic scenario?s fix, record *?Enabled advisory file-locking on shared media folders?* as **Worked**. Start one more conversation and show it listed as a verified candidate. A saved outcome demonstrates persistence; only call it customer verified after actually confirming it.

The database is seeded sample data. The flow changes only Liam?s new conversations and outcome rows. Run **Sync Demo Dataset to Hindsight** only when Hindsight is connected.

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
