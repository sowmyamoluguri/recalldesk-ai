"""Realistic synthetic demo dataset seeder for RecallDesk AI (10+ customers, 20+ tickets)."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .database import Conversation, Customer, Message, Ticket, TroubleshootingAttempt
from .services.hindsight_service import HindsightMemoryService

logger = logging.getLogger(__name__)


def _days_ago(days: int, hour: int = 10) -> datetime:
    base = datetime.now(timezone.utc).replace(hour=hour, minute=15, second=0, microsecond=0)
    return base - timedelta(days=days)


async def seed_demo_data(
    db: AsyncSession,
    memory_service: Optional[HindsightMemoryService] = None,
    sync_to_hindsight: bool = False,
) -> dict[str, int]:
    """Populate synthetic demo customers, tickets, conversations, and troubleshooting history."""
    existing_count = (await db.execute(select(func.count()).select_from(Customer))).scalar_one()
    if existing_count > 0:
        return {"customers": 0, "tickets": 0, "conversations": 0, "attempts": 0}

    ms = memory_service or HindsightMemoryService()

    customers_spec = [
        {
            "id": "CUST-1001",
            "name": "Sarah Mitchell",
            "email": "sarah.mitchell@northstar-demo.io",
            "phone": "+1-555-0101",
            "company": "Northstar Architecture Studio",
            "product": "CloudSync Pro",
            "plan_tier": "Enterprise",
            "status": "At Risk",
            "tech_env": {"os": "macOS 15.2 (Apple Silicon M3)", "client_version": "4.8.2", "network": "Corporate VPN + Zscaler"},
            "comm_pref": "Short, direct technical steps; do not repeat basic restart advice",
            "prefs": ["Concise direct explanations", "Skips Tier-1 restarts", "Prefers exact CLI/token steps"],
            "sentiment_score": -0.45,
            "sentiment_label": "Frustrated",
            "recurring": 3,
        },
        {
            "id": "CUST-1002",
            "name": "Marcus Vance",
            "email": "marcus.vance@finledger-demo.io",
            "phone": "+1-555-0102",
            "company": "FinLedger Ops",
            "product": "VaultPay Billing",
            "plan_tier": "Enterprise",
            "status": "VIP",
            "tech_env": {"erp": "NetSuite", "currency": "USD/EUR", "gateway": "ACH + Corporate Visa"},
            "comm_pref": "Executive summary first, then email follow-up with invoice IDs",
            "prefs": ["Prefers email follow-up", "Needs invoice PDF links", "Zero tolerance for duplicate charges"],
            "sentiment_score": -0.55,
            "sentiment_label": "Frustrated",
            "recurring": 2,
        },
        {
            "id": "CUST-1003",
            "name": "Priya Nair",
            "email": "priya.nair@pulsegrid-demo.io",
            "phone": "+1-555-0103",
            "company": "PulseGrid Logistics",
            "product": "EdgeStream API",
            "plan_tier": "Pro",
            "status": "At Risk",
            "tech_env": {"sdk": "Python 3.12 / httpx", "region": "us-east-1", "webhook_v": "v2"},
            "comm_pref": "Step-by-step technical guidance with exact HTTP headers and cURL",
            "prefs": ["Wants step-by-step technical guidance", "Has already tried advanced troubleshooting", "Prefers code snippets"],
            "sentiment_score": -0.7,
            "sentiment_label": "Critical",
            "recurring": 3,
        },
        {
            "id": "CUST-1004",
            "name": "David Kowalski",
            "email": "d.kowalski@harborhealth-demo.io",
            "phone": "+1-555-0104",
            "company": "Harbor Health Network",
            "product": "ShieldAuth SSO",
            "plan_tier": "Enterprise",
            "status": "At Risk",
            "tech_env": {"idp": "Okta SAML 2.0", "browser": "Chrome Enterprise 131", "mfa": "WebAuthn YubiKey"},
            "comm_pref": "Bullet points with root cause and audit timestamps",
            "prefs": ["Needs compliance audit trail", "Avoid generic password reset links"],
            "sentiment_score": -0.35,
            "sentiment_label": "Frustrated",
            "recurring": 3,
        },
        {
            "id": "CUST-1005",
            "name": "Elena Rostova",
            "email": "elena@vervecommerce-demo.io",
            "phone": "+1-555-0105",
            "company": "Verve Goods Co.",
            "product": "ShipFlow Commerce",
            "plan_tier": "Growth",
            "status": "Active",
            "tech_env": {"storefront": "Shopify Plus", "carrier": "FedEx Priority", "warehouse": "Chicago Hub"},
            "comm_pref": "Warm, empathetic tone with clear delivery ETAs",
            "prefs": ["Wants proactive carrier tracking updates", "Prefers replacement over store credit"],
            "sentiment_score": -0.25,
            "sentiment_label": "Frustrated",
            "recurring": 2,
        },
        {
            "id": "CUST-1006",
            "name": "Liam O'Connor",
            "email": "liam@celticcloud-demo.io",
            "phone": "+1-555-0106",
            "company": "CelticCloud Media",
            "product": "CloudSync Pro",
            "plan_tier": "Pro",
            "status": "Active",
            "tech_env": {"os": "Windows 11 24H2", "client_version": "4.8.0", "storage": "4TB NAS"},
            "comm_pref": "Friendly and detailed walkthroughs",
            "prefs": ["Prefers GUI instructions over terminal", "Works GMT timezone"],
            "sentiment_score": 0.4,
            "sentiment_label": "Positive",
            "recurring": 0,
        },
        {
            "id": "CUST-1007",
            "name": "Aisha Al-Mansoor",
            "email": "aisha@oasisretail-demo.io",
            "phone": "+1-555-0107",
            "company": "Oasis Retail Group",
            "product": "VaultPay Billing",
            "plan_tier": "Pro",
            "status": "Active",
            "tech_env": {"pos": "Square Terminal", "tax_mode": "VAT Automated"},
            "comm_pref": "Concise checklist with confirmation numbers",
            "prefs": ["Needs VAT receipts", "Prefers chat over phone calls"],
            "sentiment_score": 0.1,
            "sentiment_label": "Neutral",
            "recurring": 1,
        },
        {
            "id": "CUST-1008",
            "name": "Kenji Takahashi",
            "email": "kenji@kuroda-robotics-demo.io",
            "phone": "+1-555-0108",
            "company": "Kuroda Robotics",
            "product": "EdgeStream API",
            "plan_tier": "Enterprise",
            "status": "VIP",
            "tech_env": {"sdk": "Node.js 22 / TypeScript", "region": "ap-northeast-1", "throughput": "12k req/min"},
            "comm_pref": "Highly technical, zero fluff, link to changelog/incident IDs",
            "prefs": ["Already tried curl & packet capture", "Prefers direct engineering escalation"],
            "sentiment_score": 0.55,
            "sentiment_label": "Positive",
            "recurring": 0,
        },
        {
            "id": "CUST-1009",
            "name": "Hannah Lindqvist",
            "email": "hannah@nordicdesign-demo.io",
            "phone": "+1-555-0109",
            "company": "Nordic Design Lab",
            "product": "CloudSync Pro",
            "plan_tier": "Growth",
            "status": "Onboarding",
            "tech_env": {"os": "macOS 14.6", "client_version": "4.8.2", "team_size": 18},
            "comm_pref": "Step-by-step onboarding guides with visual checkmarks",
            "prefs": ["Needs team permission templates", "Prefers email recap"],
            "sentiment_score": 0.3,
            "sentiment_label": "Positive",
            "recurring": 0,
        },
        {
            "id": "CUST-1010",
            "name": "Carlos Mendez",
            "email": "carlos@solarisenergy-demo.io",
            "phone": "+1-555-0110",
            "company": "Solaris Field Services",
            "product": "ShieldAuth SSO",
            "plan_tier": "Pro",
            "status": "Active",
            "tech_env": {"idp": "Azure Entra ID", "mobile": "iOS 18 Field App", "offline_mode": True},
            "comm_pref": "Direct mobile-friendly steps",
            "prefs": ["Field technicians on iOS", "Needs offline token caching"],
            "sentiment_score": -0.1,
            "sentiment_label": "Neutral",
            "recurring": 1,
        },
    ]

    for c in customers_spec:
        db.add(
            Customer(
                id=c["id"],
                name=c["name"],
                email=c["email"],
                phone=c["phone"],
                company=c["company"],
                product=c["product"],
                plan_tier=c["plan_tier"],
                status=c["status"],
                tech_environment_json=json.dumps(c["tech_env"]),
                communication_preference=c["comm_pref"],
                known_preferences_json=json.dumps(c["prefs"]),
                hindsight_bank_id=ms.bank_id_for_customer(c["id"]),
                sentiment_score=c["sentiment_score"],
                sentiment_label=c["sentiment_label"],
                recurring_issue_count=c["recurring"],
                is_demo=True,
                created_at=_days_ago(20),
            )
        )

    tickets_spec = [
        # Sarah Mitchell (3 sync tickets)
        ("TKT-2001", "CUST-1001", "Laptop files stuck in 'Syncing Pending' state", "Unable to synchronize CAD files between macOS laptop and CloudSync Pro cloud vault.", "Sync & Storage", "High", "Resolved", "RecallDesk AI", "Frustrated", False, "Resetting the account synchronization token resolved the stall.", 14, 12),
        ("TKT-2002", "CUST-1001", "CloudSync Pro pauses after VPN reconnect", "Sync daemon drops after corporate VPN re-authenticates; restart & cache clear failed.", "Sync & Storage", "High", "Resolved", "RecallDesk AI", "Frustrated", True, "Account sync token reset + VPN split-tunnel rule restored live sync.", 7, 6),
        ("TKT-2003", "CUST-1001", "Recurring sync stall on shared workspace folder", "Files stopped syncing again on M3 MacBook after latest OS wake.", "Sync & Storage", "Urgent", "Open", "RecallDesk AI", "Frustrated", True, None, 1, None),

        # Marcus Vance (billing recurring)
        ("TKT-2004", "CUST-1002", "December subscription payment failure (INV-8812)", "Corporate Visa renewal declined with gateway timeout; automatic retry failed.", "Billing & Payments", "High", "Resolved", "Billing Specialist", "Frustrated", False, "Manual payment correction and gateway token rebind resolved invoice INV-8812.", 10, 8),
        ("TKT-2005", "CUST-1002", "Duplicate pre-authorization charge on renewal", "Account charged twice during manual invoice correction retry.", "Billing & Payments", "Urgent", "Escalated", "Billing Specialist", "Critical", True, None, 2, None),

        # Priya Nair (API & Webhooks recurring)
        ("TKT-2006", "CUST-1003", "Webhook signature verification failing with 401", "EdgeStream v2 webhook HMAC header mismatches Python verifier.", "API & Webhooks", "High", "Resolved", "RecallDesk AI", "Neutral", False, "Switched secret rotation window to dual-key grace period.", 15, 14),
        ("TKT-2007", "CUST-1003", "Intermittent 429 rate-limit spikes on /v2/events", "Burst traffic hits 429 despite Enterprise quota header showing remaining capacity.", "API & Webhooks", "Urgent", "In Progress", "Tier-2 Engineering", "Frustrated", True, None, 4, None),
        ("TKT-2008", "CUST-1003", "Webhook delivery timeout on us-east-1 worker", "Production webhook queue backing up > 15 minutes.", "API & Webhooks", "Urgent", "Escalated", "Tier-2 Engineering", "Critical", True, None, 1, None),

        # David Kowalski (SSO recurring)
        ("TKT-2009", "CUST-1004", "Okta SAML login loop for 12 clinicians", "Users redirected back to IdP after MFA prompt.", "Authentication & Access", "High", "Resolved", "RecallDesk AI", "Frustrated", False, "Updated ACS clock skew tolerance to 120s in ShieldAuth tenant config.", 11, 10),
        ("TKT-2010", "CUST-1004", "YubiKey WebAuthn prompt rejected in Chrome 131", "Hardware key fails assertion after browser update.", "Authentication & Access", "High", "Resolved", "Tier-2 Engineering", "Frustrated", True, "Enabled RP ID wildcard fallback for hospital subdomains.", 5, 4),
        ("TKT-2011", "CUST-1004", "Third SSO login outage for Chicago clinic", "Multiple clinicians locked out with SAML Assertion Expired.", "Authentication & Access", "Urgent", "Escalated", "Tier-2 Engineering", "Critical", True, None, 1, None),

        # Elena Rostova (Shipping)
        ("TKT-2012", "CUST-1005", "Wholesale hardware shipment delayed 4 days", "FedEx Priority label stuck at 'Label Created'.", "Shipping & Orders", "Medium", "Resolved", "RecallDesk AI", "Frustrated", False, "Dispatched replacement order #SHP-994 and refunded express shipping.", 9, 7),
        ("TKT-2013", "CUST-1005", "Second shipment arrived with damaged scanner", "Outer box crushed on arrival at Chicago hub.", "Shipping & Orders", "High", "In Progress", "RecallDesk AI", "Frustrated", True, None, 2, None),

        # Liam O'Connor
        ("TKT-2014", "CUST-1006", "NAS backup throttling overnight uploads", "CloudSync Pro bandwidth cap reset after client update.", "Performance & Bugs", "Low", "Resolved", "RecallDesk AI", "Positive", False, "Set scheduled bandwidth profile to unlimited 22:00-06:00 GMT.", 12, 11),
        ("TKT-2015", "CUST-1006", "Duplicate conflict files in /Footage/2026", "Two editors modified render manifest simultaneously.", "Sync & Storage", "Medium", "Resolved", "RecallDesk AI", "Positive", False, "Enabled advisory file-locking on shared media folders.", 6, 5),

        # Aisha Al-Mansoor
        ("TKT-2016", "CUST-1007", "Missing VAT breakdown on Q4 invoice", "PDF export omits UAE TRN tax registration header.", "Billing & Payments", "Medium", "Resolved", "RecallDesk AI", "Neutral", False, "Added TRN tax profile to billing entity and regenerated PDF.", 13, 12),
        ("TKT-2017", "CUST-1007", "Currency conversion discrepancy on EUR payout", "POS settlement report differs from dashboard total by 1.4%.", "Billing & Payments", "Medium", "Open", "Billing Specialist", "Neutral", True, None, 3, None),

        # Kenji Takahashi
        ("TKT-2018", "CUST-1008", "Node SDK connection pool exhaustion under 12k req/min", "Socket hang up errors after 30 minutes of peak telemetry ingestion.", "Performance & Bugs", "High", "Resolved", "Tier-2 Engineering", "Positive", False, "Enabled HTTP/2 keep-alive multiplexing in EdgeStream SDK v3.4.", 8, 7),

        # Hannah Lindqvist
        ("TKT-2019", "CUST-1009", "Configure read-only guest permissions for external agency", "Need folder-level access without exposing billing settings.", "Authentication & Access", "Low", "Resolved", "RecallDesk AI", "Positive", False, "Applied External Collaborator RBAC template to Design Assets folder.", 4, 3),

        # Carlos Mendez
        ("TKT-2020", "CUST-1010", "iOS Field App prompts for re-login in offline zones", "Offline OAuth refresh token expires after 4 hours in solar field sites.", "Authentication & Access", "High", "Open", "RecallDesk AI", "Neutral", True, None, 2, None),
        ("TKT-2021", "CUST-1010", "App freezes when uploading 40+ site inspection photos", "Memory spike on iOS 18 during background sync queue flush.", "Performance & Bugs", "Medium", "In Progress", "RecallDesk AI", "Neutral", False, None, 1, None),
    ]

    for tid, cid, title, desc, cat, prio, status, agent, sent, rec, res_sum, c_days, r_days in tickets_spec:
        db.add(
            Ticket(
                id=tid,
                customer_id=cid,
                title=title,
                description=desc,
                category=cat,
                priority=prio,
                status=status,
                assigned_agent=agent,
                sentiment=sent,
                is_recurring=rec,
                resolution_summary=res_sum,
                created_at=_days_ago(c_days),
                resolved_at=_days_ago(r_days) if r_days is not None else None,
            )
        )

    attempts_spec = [
        # Sarah Mitchell: 3 failed, 1 confirmed success
        ("ATT-5001", "CUST-1001", "TKT-2001", "Sync & Storage", "Files failing to sync between macOS and cloud", "Restarted CloudSync application", "failed", "Did not clear pending queue; remained stuck at 0%.", 14),
        ("ATT-5002", "CUST-1001", "TKT-2001", "Sync & Storage", "Files failing to sync between macOS and cloud", "Reinstalled CloudSync Pro desktop client", "failed", "Reinstallation completed but sync token remained corrupted.", 13),
        ("ATT-5003", "CUST-1001", "TKT-2001", "Sync & Storage", "Files failing to sync between macOS and cloud", "Cleared local cache directory", "failed", "Triggered full re-index without resolving auth handshake.", 13),
        ("ATT-5004", "CUST-1001", "TKT-2001", "Sync & Storage", "Files failing to sync between macOS and cloud", "Reset account synchronization token", "success", "Immediately restored bi-directional sync across 14,200 files.", 12),

        # Marcus Vance
        ("ATT-5005", "CUST-1002", "TKT-2004", "Billing & Payments", "Subscription payment failure on renewal", "Automatic payment retry via self-serve portal", "failed", "Portal retry failed with stale gateway mandate.", 9),
        ("ATT-5006", "CUST-1002", "TKT-2004", "Billing & Payments", "Subscription payment failure on renewal", "Manual payment correction and gateway token rebind", "success", "Cleared invoice INV-8812 and restored active billing.", 8),

        # Priya Nair
        ("ATT-5007", "CUST-1003", "TKT-2007", "API & Webhooks", "429 rate-limit spikes on /v2/events", "Added client-side exponential backoff retry", "failed", "Reduced spikes slightly but burst workers still dropped requests.", 3),
        ("ATT-5008", "CUST-1003", "TKT-2006", "API & Webhooks", "Webhook HMAC 401 mismatch", "Enabled dual-key webhook secret grace period", "success", "Zero 401 errors observed post-rotation.", 14),

        # David Kowalski
        ("ATT-5009", "CUST-1004", "TKT-2009", "Authentication & Access", "Okta SAML login redirect loop", "Cleared browser cookies and tested incognito", "failed", "Loop persisted across fresh browser profiles.", 11),
        ("ATT-5010", "CUST-1004", "TKT-2009", "Authentication & Access", "Okta SAML login redirect loop", "Increased SAML ACS clock skew tolerance to 120s", "success", "Clinicians signed in cleanly within 2 minutes.", 10),
        ("ATT-5011", "CUST-1004", "TKT-2010", "Authentication & Access", "YubiKey WebAuthn rejection in Chrome 131", "Enabled RP ID subdomain wildcard policy", "success", "Resolved hardware key assertion failures.", 4),

        # Elena Rostova
        ("ATT-5012", "CUST-1005", "TKT-2012", "Shipping & Orders", "FedEx shipment stuck at Label Created", "Requested standard carrier trace without replacement", "failed", "Carrier trace yielded no scan after 48 hours.", 8),
        ("ATT-5013", "CUST-1005", "TKT-2012", "Shipping & Orders", "FedEx shipment stuck at Label Created", "Dispatched priority replacement shipment #SHP-994", "success", "Delivered next business day; customer satisfied.", 7),

        # Kenji Takahashi
        ("ATT-5014", "CUST-1008", "TKT-2018", "Performance & Bugs", "Node SDK socket exhaustion at 12k req/min", "Enabled HTTP/2 keep-alive connection multiplexing in SDK v3.4", "success", "Sustained 15k req/min in load test with zero drops.", 7),

        # Carlos Mendez (suggested unverified!)
        ("ATT-5015", "CUST-1010", "TKT-2020", "Authentication & Access", "iOS offline token expiring after 4 hours", "Extend offline refresh TTL to 72 hours via MDM policy", "suggested", "Proposed to Carlos; awaiting field confirmation.", 1),
    ]

    for aid, cid, tid, cat, prob, step, outcome, notes, days in attempts_spec:
        db.add(
            TroubleshootingAttempt(
                id=aid,
                customer_id=cid,
                ticket_id=tid,
                issue_category=cat,
                problem_summary=prob,
                solution_step=step,
                outcome=outcome,
                notes=notes,
                retained_in_hindsight=False,
                created_at=_days_ago(days),
                verified_at=_days_ago(days) if outcome in ("success", "failed") else None,
            )
        )

    conversations_spec = [
        ("CONV-3001", "CUST-1001", "TKT-2001", "Initial CloudSync file sync stall (Resolved via Token Reset)", "Web Chat", "Resolved", "Sync stalled on macOS; restart/reinstall/cache clear failed; resolved by resetting account sync token.", 14),
        ("CONV-3002", "CUST-1001", "TKT-2002", "Follow-up sync drop after VPN reconnect", "Web Chat", "Resolved", "Skipped basic restarts; applied sync token reset + VPN split tunnel.", 7),
        ("CONV-3003", "CUST-1002", "TKT-2004", "December payment failure & manual correction", "Email", "Resolved", "Portal retry failed; manual payment correction fixed INV-8812.", 10),
        ("CONV-3004", "CUST-1002", "TKT-2005", "Duplicate pre-auth charge inquiry", "Email", "Escalated", "Escalated to Billing Specialist for immediate refund verification.", 2),
        ("CONV-3005", "CUST-1003", "TKT-2007", "EdgeStream 429 rate-limit spikes in production", "Web Chat", "Escalated", "Backoff failed; escalated to Tier-2 with burst quota diagnostics.", 4),
        ("CONV-3006", "CUST-1004", "TKT-2009", "Okta SAML redirect loop resolution", "In-App Widget", "Resolved", "Cookie clear failed; 120s clock skew adjustment resolved loop.", 11),
    ]

    for conv_id, cid, tid, title, chan, status, summary, days in conversations_spec:
        db.add(
            Conversation(
                id=conv_id,
                customer_id=cid,
                ticket_id=tid,
                title=title,
                channel=chan,
                status=status,
                summary=summary,
                created_at=_days_ago(days),
                updated_at=_days_ago(days),
            )
        )

    messages_spec = [
        ("MSG-4001", "CONV-3001", "CUST-1001", "customer", "My CAD files are not syncing between my MacBook and CloudSync Pro. I already restarted and reinstalled the app and cleared local cache, nothing worked.", "Frustrated", -0.45, "Sync & Storage", "High", 14),
        ("MSG-4002", "CONV-3001", "CUST-1001", "ai", "Thank you for sharing what you already tried, Sarah. Since restarting, reinstalling, and clearing cache did not clear the stall, let's reset your account synchronization token directly from Account Settings -> Security -> Revoke & Reissue Sync Token.", "Frustrated", -0.3, "Sync & Storage", "High", 14),
        ("MSG-4003", "CONV-3001", "CUST-1001", "customer", "Resetting the account synchronization token worked immediately! All 14,200 files synced.", "Positive", 0.7, "Sync & Storage", "Low", 12),
        ("MSG-4004", "CONV-3003", "CUST-1002", "customer", "Invoice INV-8812 failed again on our corporate Visa. Retrying in the portal failed.", "Frustrated", -0.5, "Billing & Payments", "High", 10),
        ("MSG-4005", "CONV-3003", "CUST-1002", "ai", "Marcus, I've noted the portal retry failed. Our billing team applied a manual payment correction and rebound your gateway mandate—INV-8812 is now paid.", "Neutral", 0.1, "Billing & Payments", "Medium", 8),
        ("MSG-4006", "CONV-3005", "CUST-1003", "customer", "We are seeing 429 errors on /v2/events even with exponential backoff. Please do not suggest basic retry loops.", "Critical", -0.7, "API & Webhooks", "Critical", 4),
    ]

    for mid, conv_id, cid, sender, content, sent_lbl, sent_score, cat, sev, days in messages_spec:
        db.add(
            Message(
                id=mid,
                conversation_id=conv_id,
                customer_id=cid,
                sender=sender,
                content=content,
                sentiment_label=sent_lbl,
                sentiment_score=sent_score,
                issue_category=cat,
                severity=sev,
                recalled_memories_json="[]",
                hindsight_retained=False,
                hindsight_degraded=False,
                suggested_actions_json="[]",
                created_at=_days_ago(days),
            )
        )

    await db.commit()

    if sync_to_hindsight:
        await sync_demo_memories_to_hindsight(db, ms)

    return {
        "customers": len(customers_spec),
        "tickets": len(tickets_spec),
        "conversations": len(conversations_spec),
        "attempts": len(attempts_spec),
    }


async def sync_demo_memories_to_hindsight(
    db: AsyncSession, memory_service: Optional[HindsightMemoryService] = None
) -> dict[str, int]:
    """Push structured demo customer facts and troubleshooting history into Hindsight banks."""
    ms = memory_service or HindsightMemoryService()
    customers = list((await db.execute(select(Customer))).scalars().all())
    synced_banks = 0
    retained_facts = 0
    failed = 0

    for cust in customers:
        ok, _ = await ms.ensure_customer_bank(
            customer_id=cust.id,
            customer_name=cust.name,
            product=cust.product,
            db=db,
        )
        if not ok:
            failed += 1
            continue
        synced_banks += 1

        # Retain profile + preferences
        prefs = json.loads(cust.known_preferences_json or "[]")
        tech = json.loads(cust.tech_environment_json or "{}")
        r1 = await ms.retain_memory(
            customer_id=cust.id,
            content=(
                f"Customer profile: {cust.name} ({cust.company}) uses {cust.product} ({cust.plan_tier}). "
                f"Communication preference: {cust.communication_preference}. "
                f"Known preferences: {', '.join(prefs)}. Tech environment: {json.dumps(tech)}."
            ),
            context="customer_profile",
            tags=["profile", "preferences"],
            document_id=f"recalldesk_profile_{cust.id}",
            update_mode="replace",
            db=db,
        )
        if r1.retained:
            retained_facts += 1

        # Retain troubleshooting attempts
        attempts = list(
            (
                await db.execute(
                    select(TroubleshootingAttempt).where(
                        TroubleshootingAttempt.customer_id == cust.id
                    )
                )
            )
            .scalars()
            .all()
        )
        for att in attempts:
            if att.outcome == "failed":
                txt = (
                    f"FAILED TROUBLESHOOTING ({att.issue_category}): '{att.solution_step}' FAILED "
                    f"for '{att.problem_summary}'. Notes: {att.notes}. Do NOT blindly repeat this step."
                )
                tags = ["troubleshooting", "failed_solution"]
            elif att.outcome == "success":
                txt = (
                    f"CONFIRMED RESOLUTION ({att.issue_category}): '{att.solution_step}' WORKED "
                    f"for '{att.problem_summary}'. Notes: {att.notes}."
                )
                tags = ["troubleshooting", "successful_resolution"]
            else:
                txt = (
                    f"SUGGESTED UNVERIFIED ({att.issue_category}): '{att.solution_step}' was suggested "
                    f"for '{att.problem_summary}' (outcome not yet confirmed)."
                )
                tags = ["troubleshooting", "suggested_unverified"]

            r2 = await ms.retain_memory(
                customer_id=cust.id,
                content=txt,
                context="troubleshooting_outcome",
                tags=tags,
                timestamp=att.created_at.isoformat(),
                document_id=f"recalldesk_attempt_{att.id}",
                update_mode="replace",
                db=db,
            )
            if r2.retained:
                att.retained_in_hindsight = True
                retained_facts += 1

    await db.commit()
    return {
        "synced_banks": synced_banks,
        "retained_facts": retained_facts,
        "degraded_customers": failed,
    }
