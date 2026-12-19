"""Data-driven Dashboard Analytics and AI Insights derived from real DB + Hindsight records."""

from __future__ import annotations

import json
from collections import Counter, defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import Customer, Message, Ticket, TroubleshootingAttempt
from ..schemas import DashboardAnalyticsOut, InsightItem


class AnalyticsService:
    """Computes live metrics and evidence-backed insights strictly from persisted data."""

    @staticmethod
    async def get_dashboard_analytics(db: AsyncSession) -> DashboardAnalyticsOut:
        customers = list((await db.execute(select(Customer))).scalars().all())
        tickets = list((await db.execute(select(Ticket))).scalars().all())
        attempts = list((await db.execute(select(TroubleshootingAttempt))).scalars().all())
        ai_messages = list((await db.execute(select(Message).where(Message.sender == "ai"))).scalars().all())

        total_tickets = len(tickets)
        open_tickets = sum(1 for t in tickets if t.status == "Open")
        in_progress_tickets = sum(1 for t in tickets if t.status == "In Progress")
        resolved_tickets = sum(1 for t in tickets if t.status == "Resolved")
        escalated_tickets = sum(1 for t in tickets if t.status == "Escalated")
        recurring_issues_count = sum(1 for t in tickets if t.is_recurring)

        ai_resolved = sum(
            1 for t in tickets if t.status == "Resolved" and "ai" in t.assigned_agent.lower()
        )
        ai_resolution_rate = round((ai_resolved / resolved_tickets) * 100, 1) if resolved_tickets else 0.0

        successful_resolutions_count = sum(1 for a in attempts if a.outcome == "success")
        failed_attempts_count = sum(1 for a in attempts if a.outcome == "failed")
        suggested_count = sum(1 for a in attempts if a.outcome == "suggested")

        # Ticket volume & recurring trends grouped by date (YYYY-MM-DD)
        vol_by_day: dict[str, dict[str, int]] = defaultdict(
            lambda: {"total": 0, "resolved": 0, "recurring": 0}
        )
        for t in tickets:
            day = t.created_at.strftime("%b %d")
            vol_by_day[day]["total"] += 1
            if t.status == "Resolved":
                vol_by_day[day]["resolved"] += 1
            if t.is_recurring:
                vol_by_day[day]["recurring"] += 1

        ticket_volume_over_time = [
            {"date": day, "tickets": counts["total"], "resolved": counts["resolved"]}
            for day, counts in vol_by_day.items()
        ]
        recurring_complaint_trends = [
            {"date": day, "recurring": counts["recurring"], "total": counts["total"]}
            for day, counts in vol_by_day.items()
        ]

        # Issue category distribution
        cat_counts = Counter(t.category for t in tickets)
        issue_category_distribution = [
            {"category": cat, "count": cnt} for cat, cnt in cat_counts.most_common()
        ]

        # Resolution outcome breakdown
        resolution_outcome_breakdown = [
            {"outcome": "Confirmed Worked", "count": successful_resolutions_count},
            {"outcome": "Confirmed Failed", "count": failed_attempts_count},
            {"outcome": "Unverified / Suggested", "count": suggested_count},
        ]

        # Sentiment distribution / trends across customers & messages
        sent_counts = Counter(c.sentiment_label for c in customers)
        sentiment_trends = [
            {"sentiment": label, "customers": sent_counts.get(label, 0)}
            for label in ("Positive", "Neutral", "Frustrated", "Critical")
        ]

        memory_powered_interactions = sum(
            1 for message in ai_messages
            if any(
                item.get("source") in {"hindsight", "local_audit"}
                for item in (json.loads(message.recalled_memories_json or "[]")
                             if message.recalled_memories_json else [])
                if isinstance(item, dict)
            )
        )

        return DashboardAnalyticsOut(
            total_customers=len(customers),
            total_tickets=total_tickets,
            open_tickets=open_tickets,
            in_progress_tickets=in_progress_tickets,
            resolved_tickets=resolved_tickets,
            escalated_tickets=escalated_tickets,
            recurring_issues_count=recurring_issues_count,
            ai_resolution_rate=ai_resolution_rate,
            memory_powered_interactions=memory_powered_interactions,
            successful_resolutions_count=successful_resolutions_count,
            failed_attempts_count=failed_attempts_count,
            ticket_volume_over_time=ticket_volume_over_time,
            issue_category_distribution=issue_category_distribution,
            resolution_outcome_breakdown=resolution_outcome_breakdown,
            sentiment_trends=sentiment_trends,
            recurring_complaint_trends=recurring_complaint_trends,
        )

    @staticmethod
    async def generate_insights(db: AsyncSession) -> list[InsightItem]:
        customers = list((await db.execute(select(Customer))).scalars().all())
        tickets = list((await db.execute(select(Ticket))).scalars().all())
        attempts = list((await db.execute(select(TroubleshootingAttempt))).scalars().all())

        cust_map = {c.id: c for c in customers}
        insights: list[InsightItem] = []

        # 1. Most common complaint category
        cat_counts = Counter(t.category for t in tickets)
        if cat_counts:
            top_cat, top_cnt = cat_counts.most_common(1)[0]
            supporting = [
                f"{t.id} ({cust_map[t.customer_id].name}): {t.title}"
                for t in tickets
                if t.category == top_cat and t.customer_id in cust_map
            ][:4]
            insights.append(
                InsightItem(
                    id="ins-top-category",
                    title=f"Top Complaint Category: {top_cat}",
                    category="Category Intelligence",
                    severity="info",
                    summary=f"{top_cat} accounts for {top_cnt} of {len(tickets)} support tickets ({round(top_cnt / max(len(tickets), 1) * 100)}%).",
                    evidence=supporting,
                    customer_ids=list({t.customer_id for t in tickets if t.category == top_cat}),
                )
            )

        # 2. Customers with repeated unresolved issues
        unresolved_by_cust: dict[str, list[Ticket]] = defaultdict(list)
        for t in tickets:
            if t.status in ("Open", "In Progress", "Escalated"):
                unresolved_by_cust[t.customer_id].append(t)

        repeat_unresolved = [
            (cid, tlist)
            for cid, tlist in unresolved_by_cust.items()
            if cid in cust_map and (len(tlist) >= 2 or cust_map[cid].recurring_issue_count >= 2)
        ]
        if repeat_unresolved:
            ev = [
                f"{cust_map[cid].name} ({cust_map[cid].product}): {len(tl)} active tickets, recurring_count={cust_map[cid].recurring_issue_count}"
                for cid, tl in repeat_unresolved
            ]
            insights.append(
                InsightItem(
                    id="ins-repeat-unresolved",
                    title="Customers With Repeated Unresolved Issues",
                    category="Retention & Escalation Risk",
                    severity="critical",
                    summary=f"{len(repeat_unresolved)} customer(s) show repeated or unresolved incidents requiring proactive intervention.",
                    evidence=ev,
                    customer_ids=[cid for cid, _ in repeat_unresolved],
                )
            )

        # 3. Frequently successful solutions
        success_steps = Counter(a.solution_step for a in attempts if a.outcome == "success")
        if success_steps:
            ev = [
                f"'{step}' — verified successful {cnt} time(s)"
                for step, cnt in success_steps.most_common(4)
            ]
            insights.append(
                InsightItem(
                    id="ins-top-resolutions",
                    title="Highest-Confidence Verified Resolutions",
                    category="Resolution Knowledge Base",
                    severity="positive",
                    summary="Solutions confirmed working in the SQLite troubleshooting log and available to future support conversations; Hindsight retention is reported per attempt.",
                    evidence=ev,
                    customer_ids=list({a.customer_id for a in attempts if a.outcome == "success"}),
                )
            )

        # 4. Failed troubleshooting patterns to avoid
        failed_steps = Counter(a.solution_step for a in attempts if a.outcome == "failed")
        if failed_steps:
            ev = [
                f"'{step}' — failed {cnt} time(s) (blocked from blind repetition)"
                for step, cnt in failed_steps.most_common(4)
            ]
            insights.append(
                InsightItem(
                    id="ins-failed-patterns",
                    title="Repeatedly Failing Troubleshooting Steps",
                    category="Never-Repeat Safeguard",
                    severity="warning",
                    summary="RecallDesk blocks generic steps that repeatedly fail so customers never repeat futile instructions.",
                    evidence=ev,
                    customer_ids=list({a.customer_id for a in attempts if a.outcome == "failed"}),
                )
            )

        # 5. Customers needing escalation / negative sentiment
        at_risk = [
            c
            for c in customers
            if c.sentiment_label in ("Critical", "Frustrated") or c.status == "At Risk"
        ]
        if at_risk:
            insights.append(
                InsightItem(
                    id="ins-sentiment-escalation",
                    title="Sentiment Deterioration & Escalation Candidates",
                    category="Customer Sentiment",
                    severity="warning",
                    summary=f"{len(at_risk)} customer(s) currently exhibit Frustrated or Critical sentiment.",
                    evidence=[
                        f"{c.name} ({c.product}): sentiment={c.sentiment_label} ({c.sentiment_score}), status={c.status}"
                        for c in at_risk[:5]
                    ],
                    customer_ids=[c.id for c in at_risk],
                )
            )

        return insights
