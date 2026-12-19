# Why I Store Failed Fixes in Hindsight

The second support conversation is often worse than the first. A customer has already explained their environment, tried the obvious fixes, and discovered which ones failed. Then a new conversation starts, the history disappears, and the customer is asked to repeat the same steps. I built RecallDesk AI around a practical engineering question: how can a support system carry forward useful evidence without confusing a suggestion with a confirmed fix?

RecallDesk is a customer-support workspace with a FastAPI backend, a React interface, SQLite records, Groq response generation, and a Hindsight memory bank for each customer. I designed it to preserve scoped context across conversations: what the customer reported, what failed, what worked, and what remains unverified.

That distinction shapes the whole design. SQLite holds structured operational state. Hindsight provides a separate place to retain and retrieve durable customer facts. The language model receives both, but it does not get to rewrite their meaning. A prior recommendation is not evidence that a step worked; a successful outcome is not a guarantee that the same fix applies forever.

## The state of a troubleshooting step matters

Many support histories flatten events into a transcript. A message says, “Try clearing the local cache,” and another later says, “That did not help.” If a future system retrieves only the first sentence, it can confidently repeat a failed action. RecallDesk gives each troubleshooting attempt an explicit outcome: `failed`, `success`, or `suggested`. The API and UI keep these categories distinct.

The local record is important even when cloud memory is unavailable. SQLite keeps the exact outcome, customer ID, issue category, timestamps, and notes. That gives the application a structured audit trail and lets it use past results in a separate conversation. Hindsight adds semantic retrieval and reflection over durable facts; it does not replace the record of what an operator actually marked.

## A customer ID is also a memory boundary

A shared memory bank would make every query depend on perfect filtering. I chose a separate bank ID per customer instead. The helper is intentionally short:

```python
def bank_id_for_customer(self, customer_id: str) -> str:
    safe_id = customer_id.strip().replace(" ", "_")
    prefix = self.settings.hindsight_memory_bank_prefix
    if safe_id.startswith(prefix):
        return safe_id
    return f"{prefix}{safe_id}"
```

The resulting identifier is stable, such as `recalldesk_cust_CUST-1001`. Every memory operation uses that customer’s bank ID. This is a useful defense against accidental cross-customer retrieval, but it is not an authorization system. RecallDesk is a single-tenant demonstration application without login or role-based access control. Bank separation helps maintain data scope within the normal application flow; it does not make an unauthenticated server safe to expose.

I also treat bank lifecycle as part of the integration rather than assuming a bank always exists. If retention encounters a missing bank, the service creates it and retries. Profile and outcome synchronization can supply deterministic document IDs and replace mode, so rerunning the demo sync updates known facts rather than creating duplicate copies.

The [Hindsight GitHub](https://github.com/vectorize-io/hindsight) and [Hindsight documentation](https://hindsight.vectorize.io/) explain the memory system used here. I found it helpful to think of memory as a service with identity, retention policy, and lifecycle—not as text that happens to be added to a prompt. That is also the practical distinction behind [agent memory](https://vectorize.io/what-is-agent-memory).

## Retention is an explicit operation

Before retention, RecallDesk redacts recognized secrets from the content. The service passes the customer bank, sanitized content, metadata, tags, and optional deterministic document ID to the official client:

```python
await client.aretain(
    bank_id=bank_id,
    content=sanitized,
    timestamp=timestamp,
    context=context,
    document_id=document_id,
    metadata=str_metadata,
    tags=tags or [],
    update_mode=update_mode,
)
```

This call is surrounded by lifecycle and failure handling. If the remote bank is missing, the service creates it before retrying retention. If Hindsight is not configured or a provider call fails, the API reports a degraded result rather than claiming the fact was saved. That distinction matters: an audit row saying a request was attempted is not the same thing as successful remote retention.

The application generally retains structured facts instead of treating a noisy transcript as a durable record. A support interaction includes issue category and severity, the customer’s sanitized report, and the failed or successful steps referenced. A troubleshooting outcome is retained with explicit wording that says whether it failed, worked, or is still unverified. These labels help the next response use the information without inventing a stronger conclusion.

Before retention and relevant queries, redaction masks common card, token, JWT, private-key, and labeled-password patterns. This is a safeguard, not a guarantee: arbitrary unlabeled secrets can evade regexes. The safest practice is still to avoid sending unnecessary sensitive data.

## Recall happens before the new answer

The support workflow retrieves and reflects on customer memory before generating a response. It then combines the remote results with relevant local troubleshooting outcomes:

```python
recall_resp = await self.memory_service.recall_memories(
    customer_id=customer.id,
    query=sanitized_user_msg,
    budget="mid",
    max_tokens=2048,
    db=db,
)
reflect_resp = await self.memory_service.reflect_memories(
    customer_id=customer.id,
    query=(
        f"Given customer {customer.name}'s message '{sanitized_user_msg[:220]}', "
        "summarize past similar issues, failed troubleshooting steps to avoid, "
        "previously successful solutions, and communication preferences."
    ),
    budget="low",
    context=f"Product: {customer.product}",
    include_facts=True,
    db=db,
)
```

After recall, the service reads the customer’s SQLite attempts, resolves the latest outcome for each step, and adds relevant local records alongside Hindsight’s results. That combination is intentional. Semantic retrieval is useful for related incidents and preferences; a relational query is useful for the latest explicitly recorded status of a specific step.

The response prompt receives profile data, recent turns, analysis, recalled context, and reflection. Untrusted values sit inside XML boundaries; common injection phrases are flagged as data. The model treats failures as negative evidence and successes as candidates, not promises. These boundaries reduce risk, but do not guarantee immunity from prompt injection. I keep these boundaries visible in both the API response and interface.

## A comparison makes the behavior inspectable

RecallDesk includes a Demo Center that runs a prompt in stateless and memory-enabled modes. The comparison makes a specific behavior visible: does the memory-enabled response refer to prior issues, avoid a recorded failure, and present a candidate fix without claiming it is confirmed?

The Sarah scenario uses synthetic sync records with prior failures and a candidate token-reset fix. The stateless response lacks customer history; memory-enabled mode can use local outcomes and, when available, Hindsight. These are sample records, not a real customer case.

[Screenshot placeholder: Dashboard with SQLite, Hindsight, Groq, and Band health statuses]

[Screenshot placeholder: Demo Center comparison showing stateless and memory-enabled responses]

## Degraded behavior should be visible

The application can operate without every provider. Without Groq, it uses deterministic fallback templates and labels the response mode. Without Hindsight, local SQLite outcomes can still inform support, but remote recall and reflection are unavailable. Without Band credentials, an escalation can be recorded locally, but it should not be described as delivered to an external room.

Health checks help operators understand this state, but a health check is not a full integration test. A successful Hindsight version request proves reachability; it does not prove a retain-and-recall round trip. A successful Band identity request does not prove a task reached a staffed room. For a live demo, I verify the actual operation being shown and report degraded or unconfigured status honestly.

SQLite is simple and durable, but remains single-writer. WAL improves reader/writer coexistence; a busy timeout lets connections wait for transient locks. Neither removes SQLite's write limit. Keeping transactions short around external calls and treating audit logs as best effort reduces contention.

## What I learned

First, model the status of knowledge, not just its text. A failure, a verified success, and an unverified suggestion lead to different safe actions. Keeping those statuses explicit made both the UI and the prompt easier to reason about.

Second, use different storage tools for their strengths. SQLite is the source for exact structured outcomes and application records. Hindsight is the semantic memory layer. Treating them as complementary avoids making a remote service the sole copy of a critical operational fact.

Third, degrade visibly. A fallback can keep a local demo useful, but a fallback must never look like a live provider response. The same applies to remote writes: “connected” is not equivalent to “retained.”

Finally, test across boundaries. Unit tests with fake clients are useful for deterministic failure paths and customer isolation. Temporary SQLite databases test persistence across engine recreation. Neither proves live remote behavior, so a real provider check remains a separate release step.

RecallDesk is an exploration of how support software can carry forward evidence without overstating it. The useful memory is not every sentence ever exchanged. It is customer-scoped context with provenance and outcome status—enough for the next conversation to avoid a known dead end, while leaving room for a human to confirm what actually works.

[Screenshot placeholder: Memory Explorer showing a customer bank and recalled outcomes]
