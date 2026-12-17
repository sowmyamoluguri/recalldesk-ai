"""Sentiment analysis and issue classification service."""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class ClassificationResult:
    issue_category: str
    severity: str  # Low | Medium | High | Critical
    sentiment_label: str  # Positive | Neutral | Frustrated | Critical
    sentiment_score: float  # -1.0 to 1.0


_CATEGORY_KEYWORDS: list[tuple[str, list[str]]] = [
    (
        "Sync & Storage",
        ["sync", "synchroniz", "files", "cloud", "backup", "upload", "download", "cache", "token", "storage", "conflict"],
    ),
    (
        "Billing & Payments",
        ["bill", "payment", "invoice", "charge", "charged", "refund", "card", "subscription", "renewal", "plan", "pricing"],
    ),
    (
        "Authentication & Access",
        ["login", "log in", "sign in", "sso", "mfa", "2fa", "password", "locked", "unauthorized", "403", "401", "permission"],
    ),
    (
        "API & Webhooks",
        ["api", "webhook", "rate limit", "429", "500", "502", "timeout", "sdk", "endpoint", "payload", "integration"],
    ),
    (
        "Shipping & Orders",
        ["ship", "shipping", "delivery", "order", "package", "tracking", "damaged", "arrived", "delayed", "courier"],
    ),
    (
        "Performance & Bugs",
        ["crash", "slow", "freeze", "lag", "memory", "cpu", "bug", "error", "broken", "glitch", "unresponsive"],
    ),
]

_FRUSTRATED_WORDS = {
    "again",
    "still",
    "broken",
    "failed",
    "fail",
    "frustrated",
    "frustrating",
    "annoying",
    "unacceptable",
    "terrible",
    "useless",
    "waste",
    "stuck",
    "blocked",
    "third time",
    "multiple times",
    "every time",
    "ridiculous",
    "never works",
    "stopped",
}

_CRITICAL_WORDS = {
    "outage",
    "down",
    "data loss",
    "lost data",
    "urgent",
    "immediately",
    "cancel",
    "canceling",
    "cancelling",
    "chargeback",
    "lawsuit",
    "security breach",
    "production",
    "all users",
}

_POSITIVE_WORDS = {
    "thanks",
    "thank you",
    "worked",
    "works",
    "resolved",
    "fixed",
    "great",
    "awesome",
    "appreciate",
    "helpful",
    "perfect",
    "solved",
}


class SentimentService:
    """Deterministic + rule-enhanced sentiment & issue classification helper."""

    @staticmethod
    def analyze(text: str, is_recurring: bool = False) -> ClassificationResult:
        lower = text.lower()

        # Issue category detection
        best_cat = "Technical Troubleshooting"
        best_hits = 0
        for cat, keywords in _CATEGORY_KEYWORDS:
            hits = sum(1 for kw in keywords if kw in lower)
            if hits > best_hits:
                best_hits = hits
                best_cat = cat

        # Sentiment scoring
        score = 0.0
        for word in _POSITIVE_WORDS:
            if word in lower:
                score += 0.28
        for word in _FRUSTRATED_WORDS:
            if word in lower:
                score -= 0.26
        for word in _CRITICAL_WORDS:
            if word in lower:
                score -= 0.35

        if "!" in text:
            score -= 0.08 * min(text.count("!"), 3)
        if re.search(r"\b[A-Z]{4,}\b", text):
            score -= 0.12
        if is_recurring:
            score -= 0.15

        score = max(-1.0, min(1.0, round(score, 2)))

        if score <= -0.65 or any(w in lower for w in ("outage", "data loss", "chargeback", "cancelling")):
            sentiment_label = "Critical"
        elif score <= -0.2:
            sentiment_label = "Frustrated"
        elif score >= 0.25:
            sentiment_label = "Positive"
        else:
            sentiment_label = "Neutral"

        # Severity
        if sentiment_label == "Critical" or any(w in lower for w in ("production", "urgent", "data loss", "outage")):
            severity = "Critical"
        elif is_recurring or sentiment_label == "Frustrated":
            severity = "High"
        elif best_hits >= 1:
            severity = "Medium"
        else:
            severity = "Low"

        return ClassificationResult(
            issue_category=best_cat,
            severity=severity,
            sentiment_label=sentiment_label,
            sentiment_score=score,
        )
