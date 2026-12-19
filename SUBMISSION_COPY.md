# LinkedIn Post

A support agent shouldn't ask customers to repeat the same failed fix.
It should remember what failed—and what actually worked.

RecallDesk combines Hindsight customer memory with SQLite outcome records, so the next support conversation can avoid failed steps while keeping unverified suggestions distinct from confirmed fixes.

Project: [GITHUB_REPO_LINK]
@Code.in

#AIAgents #Hindsight #AgentMemory #LLM

## First Comment

Read the technical article: [ARTICLE_URL]
Explore Hindsight: https://github.com/vectorize-io/hindsight

# YouTube Demo Script — 3 Minutes

### 0:00–0:25 — Dashboard

**Screen cue:** Open Dashboard, then Settings & Health. Show SQLite, Hindsight, Groq, and Band status.

**Narration:** “I built RecallDesk to carry useful support history between conversations. I’ll start with service health. These indicators tell us what is connected and what is not; I’ll only call a provider live if its status and the operation itself succeed. The customer records you’ll see are synthetic demo data.”

### 0:25–0:55 — Demo Center

**Screen cue:** Open Demo Center, select Sarah Mitchell, and run the same sync question in both comparison modes.

**Narration:** “Here is the same customer question in stateless and memory-enabled modes. The first response has no customer history. The second can use prior failed steps and candidate resolutions. The important distinction is that a candidate is not a confirmed fix.”

**Screen cue:** Point out any fallback or degraded labels.

**Narration:** “If Hindsight is unavailable, I’ll say so and distinguish local SQLite outcome history from remote memory.”

### 0:55–1:35 — AI Support

**Screen cue:** Open AI Support, select Liam, start a new conversation, and send the documented duplicate-conflict-files prompt.

**Narration:** “I’ll record one troubleshooting step as failed, then start a separate conversation with the same issue. The application should carry the failed outcome forward and avoid recommending it as if it were new. I’ll leave any proposed fix unverified until it is actually confirmed.”

**Screen cue:** Show the reply, provenance, and outcome controls.

### 1:35–2:10 — Memory Explorer

**Screen cue:** Open Memory Explorer and show the selected customer’s bank ID and memory results. If Hindsight is connected, perform a live retain followed by recall of a clearly marked test phrase.

**Narration:** “This view shows customer-scoped memory. A health ping alone is not proof of memory behavior, so I’m checking an actual retain-and-recall round trip. If the operation fails or returns no matching memory, I’ll show that result rather than claiming success.”

**Screen cue:** Do not reveal credentials. Point out the status and returned result.

### 2:10–2:45 — Band AI Escalation

**Screen cue:** Return to AI Support and trigger a clearly labeled test Tier-2 escalation.

**Narration:** “The final step is an escalation. If Band is configured, I’ll verify the response reports `band_sent` and returns room and task IDs. If it is unconfigured, RecallDesk records the escalation locally and explicitly says it was not sent. A successful API response does not by itself prove a human received it.”

### 2:45–3:00 — Close

**Screen cue:** Return to the Dashboard.

**Narration:** “The core design choice is keeping failed, successful, and unverified steps separate. That makes memory useful without treating a suggestion as proof.”
