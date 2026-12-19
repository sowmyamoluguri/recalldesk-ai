from __future__ import annotations

import sys
from pathlib import Path
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.schemas import ProblemAnalysis
from app.services.troubleshooting_engine import (
    build_troubleshooting_plan,
    validate_support_response,
)
from app.services.conversation_service import _attempt_relevance


def _analysis(**updates) -> ProblemAnalysis:
    values = {
        "issue_category": "Technical Issue",
        "severity": "Medium",
        "sentiment_label": "Neutral",
        "sentiment_score": 0,
        "is_recurring": False,
        "has_unresolved_issue": True,
        "escalation_recommended": False,
    }
    values.update(updates)
    return ProblemAnalysis(**values)


def test_missing_module_plan_uses_recorded_windows_interpreter_and_verifies():
    plan = build_troubleshooting_plan(
        customer_message="Traceback: ModuleNotFoundError: No module named 'matplotlib'",
        tech_environment={
            "os": "Windows 11",
            "python_executable": r"C:\work\app\.venv\Scripts\python.exe",
        },
        analysis=_analysis(),
    )

    assert plan.error_identification == "ModuleNotFoundError: No module named 'matplotlib'"
    assert plan.commands[0] == '& "C:\\work\\app\\.venv\\Scripts\\python.exe" -m pip install matplotlib'
    assert "import matplotlib" in plan.commands[1]
    assert "same interpreter" in plan.verification_procedure[0]
    assert "No OS" not in plan.environment_assumptions[0]


def test_unknown_import_name_does_not_guess_distribution():
    plan = build_troubleshooting_plan(
        customer_message="ModuleNotFoundError: No module named 'private_sdk'",
        tech_environment={},
        analysis=_analysis(),
    )

    assert all("pip install" not in command for command in plan.commands)
    assert "distribution name" in plan.likely_root_cause


def test_failed_install_attempt_switches_to_environment_diagnostics():
    plan = build_troubleshooting_plan(
        customer_message="ModuleNotFoundError: No module named 'requests'",
        tech_environment={"os": "Windows"},
        analysis=_analysis(avoided_failed_steps=["pip install requests did not work"]),
    )

    assert all("pip install requests" not in command for command in plan.commands)
    assert any("pip --version" in command for command in plan.commands)
    assert "same install repeated" in plan.likely_root_cause


def test_validator_rejects_false_execution_claim_and_missing_verification():
    plan = build_troubleshooting_plan(
        customer_message="ModuleNotFoundError: No module named 'requests'",
        tech_environment={},
        analysis=_analysis(),
    )
    issues = validate_support_response(
        "I installed requests and fixed the issue.",
        plan=plan,
        analysis=_analysis(),
        tech_environment={},
    )

    assert any("verify" in issue.lower() for issue in issues)
    assert any("claim" in issue.lower() for issue in issues)
    assert any("environment-scoped installation" in issue for issue in issues)


def test_verified_solution_is_clearly_framed_as_a_candidate():
    analysis = _analysis(candidate_successful_solutions=["Use the project virtual environment"])
    plan = build_troubleshooting_plan(
        customer_message="The app fails to import a module",
        tech_environment={},
        analysis=analysis,
    )

    assert plan.verified_success_candidates == ["Use the project virtual environment"]
    invalid = validate_support_response(
        "Use the project virtual environment. Verify whether it works.",
        plan=plan,
        analysis=analysis,
        tech_environment={},
    )
    assert any("previous result" in issue for issue in invalid)

    valid = validate_support_response(
        "A previously verified candidate is Use the project virtual environment; if the symptoms match, try it. Verify the import.",
        plan=plan,
        analysis=analysis,
        tech_environment={},
    )
    assert not valid


def test_prior_outcomes_must_match_error_or_issue_before_becoming_relevant():
    unrelated = SimpleNamespace(
        problem_summary="A billing invoice was duplicated",
        solution_step="Retry the payment",
        issue_category="Billing & Payments",
    )
    relevant = SimpleNamespace(
        problem_summary="The app could not import matplotlib",
        solution_step="Install matplotlib into project venv",
        issue_category="Technical Issue",
    )

    assert _attempt_relevance(
        "ModuleNotFoundError: No module named 'matplotlib'", "Technical Issue", unrelated
    ) == 0
    assert _attempt_relevance(
        "ModuleNotFoundError: No module named 'matplotlib'", "Technical Issue", relevant
    ) > 0
