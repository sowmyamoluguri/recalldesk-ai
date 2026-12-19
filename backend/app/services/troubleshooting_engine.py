"""Evidence-first troubleshooting context construction and response checks."""

from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass
from typing import Any

from ..schemas import ProblemAnalysis


_PYTHON_MODULE_ERROR = re.compile(
    r"ModuleNotFoundError\s*:\s*No module named\s+['\"]([A-Za-z_][\w.]*)['\"]",
    re.IGNORECASE,
)
_TRACEBACK_ERROR = re.compile(
    r"(?m)(?:^|\n)([A-Za-z_][\w.]*(?:Error|Exception))\s*:\s*([^\n]+)"
)
_KNOWN_DISTRIBUTIONS = {"requests": "requests", "matplotlib": "matplotlib"}
_SUCCESS_CLAIMS = re.compile(
    r"\b(?:I|we)\s+(?:(?:have|already)\s+)?(?:fixed|resolved|installed|ran|verified|confirmed)\b"
    r"|\b(?:your|the)\s+(?:issue|problem|error)\s+(?:is|has been)\s+(?:fixed|resolved)\b"
    r"|\b(?:this|that)\s+(?:will|has)\s+(?:fix|resolve|solve)\b",
    re.IGNORECASE,
)
_VERIFICATION_CUES = (
    "verify", "verification", "confirm", "check that", "test that", "expected output",
    "should print", "should show", "restart the application",
)
_NEGATIVE_CONTEXT = (
    "avoid", "skip", "do not", "don't", "did not work", "didn't work", "failed", "not repeat",
)
_ACTIVE_VERBS = re.compile(r"\b(?:try|run|repeat|restart|clear|reset|reinstall|install|execute)\b", re.I)


@dataclass(frozen=True)
class TroubleshootingPlan:
    error_identification: str
    likely_root_cause: str
    environment_assumptions: list[str]
    recommended_solution: str
    steps: list[str]
    commands: list[str]
    verification_procedure: list[str]
    alternatives: list[str]
    failed_steps_to_avoid: list[str]
    verified_success_candidates: list[str]
    unverified_suggestions: list[str]
    confidence: float

    def to_prompt_json(self) -> str:
        return json.dumps(asdict(self), ensure_ascii=False, indent=2)


def _get_env_value(environment: dict[str, Any], *names: str) -> str | None:
    for name in names:
        value = environment.get(name)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _python_prefix(environment: dict[str, Any]) -> tuple[str, str]:
    executable = _get_env_value(
        environment, "python_executable", "python_path", "interpreter", "sys_executable"
    )
    os_name = _get_env_value(environment, "os", "operating_system", "platform") or ""
    windows = "windows" in os_name.lower()
    if executable:
        quoted = f'"{executable}"'
        return (f"& {quoted}" if windows else quoted, os_name or f"Python executable: {executable}")

    venv = _get_env_value(environment, "venv_path", "virtualenv", "virtual_environment")
    if venv:
        if windows or "windows" in venv.lower():
            executable = venv.rstrip("\\/") + r"\Scripts\python.exe"
            return f'& "{executable}"', os_name or f"Virtual environment: {venv}"
        executable = venv.rstrip("/") + "/bin/python"
        return f'"{executable}"', os_name or f"Virtual environment: {venv}"
    return "python", os_name or "Python was identified from the exception; the operating system and interpreter path were not supplied."


def build_troubleshooting_plan(
    *,
    customer_message: str,
    tech_environment: dict[str, Any],
    analysis: ProblemAnalysis,
) -> TroubleshootingPlan:
    """Build an internal plan from the exact report, profile, and outcome evidence."""
    error_match = _TRACEBACK_ERROR.search(customer_message)
    module_match = _PYTHON_MODULE_ERROR.search(customer_message)
    error_identification = (
        module_match.group(0).strip()
        if module_match
        else (f"{error_match.group(1)}: {error_match.group(2).strip()}" if error_match else "No exact error message or traceback was provided.")
    )
    env_items = [f"{key}: {value}" for key, value in tech_environment.items() if value not in (None, "", [], {})]
    environment_assumptions = env_items or ["No OS, runtime version, or interpreter path is recorded; avoid OS-specific commands until confirmed."]
    failed = list(dict.fromkeys(analysis.avoided_failed_steps))
    successful = list(dict.fromkeys(analysis.candidate_successful_solutions))
    unverified = list(dict.fromkeys(analysis.unverified_suggested_steps))
    module_import = module_match.group(1).split(".", 1)[0] if module_match else None
    relevant_successes = (
        [s for s in successful if module_import.lower() in s.lower()]
        if module_import else successful
    )

    if module_match:
        module_path = module_match.group(1)
        import_name = module_path.split(".", 1)[0]
        distribution = _KNOWN_DISTRIBUTIONS.get(import_name)
        repeated_install = any(
            "install" in step.lower() and import_name.lower() in step.lower()
            for step in failed
        )
        python, env_label = _python_prefix(tech_environment)
        if distribution and not repeated_install:
            commands = [
                f'{python} -m pip install {distribution}',
                f'{python} -c "import {import_name}; print({import_name}.__version__)"',
                f'{python} -c "import sys; print(sys.executable)"',
            ]
            solution = (
                f"Install the known distribution '{distribution}' using the same Python interpreter that launches the application."
            )
            steps = [
                "Activate the project's existing virtual environment first, if it has one; do not install globally.",
                f"Run the install command with the interpreter identified for this application ({env_label}).",
                "Restart the application with that same interpreter.",
            ]
            verification = [
                f"Run the import check with the same interpreter; it should print the {import_name} version.",
                "Confirm the application's sys.executable matches the interpreter used for installation, then retry the original operation.",
            ]
            alternatives: list[str] = []
            root_cause = (
                f"The Python process handling the application cannot import '{module_path}'. The package may be absent from that environment, or the app may be using a different interpreter."
            )
            confidence = 0.88
        elif distribution:
            commands = [
                f'{python} -c "import sys; print(sys.executable)"',
                f'{python} -m pip --version',
                f'{python} -m pip show {distribution}',
            ]
            solution = "First identify which Python environment the application actually uses; the earlier install attempt did not resolve this import error."
            steps = [
                "Compare the application's Python executable with the executable shown in this terminal.",
                "Check whether pip reports the same environment; do not repeat the install until the interpreter mismatch is ruled out.",
                "If they differ, activate the application's virtual environment and install there, then restart with that interpreter.",
            ]
            verification = [
                f"After resolving the environment mismatch, run the import check for '{import_name}' with the app's interpreter.",
                "Retry the original operation and confirm the same ModuleNotFoundError is gone.",
            ]
            alternatives = ["If the module is declared in requirements.txt or a project lockfile, install the project dependencies using the application's interpreter."]
            root_cause = f"The previous install step for '{distribution}' failed to make it visible to the application's Python process; an interpreter or environment mismatch is more likely than needing the same install repeated."
            confidence = 0.8
        else:
            commands = [f'{python} -c "import sys; print(sys.executable)"', f'{python} -m pip --version']
            solution = f"Identify the application's interpreter and confirm the distribution name for import '{import_name}' before installing anything."
            steps = [
                "Compare the running application's interpreter with the terminal's interpreter.",
                "Check the project's dependency manifest or the module's official installation instructions; import names do not always match package names.",
            ]
            verification = ["After installing the confirmed distribution in the application's environment, retry the import and original operation."]
            alternatives = []
            root_cause = f"Python cannot import '{module_path}', but its installable distribution name is not safely inferable from the error alone."
            confidence = 0.7
    elif error_match:
        error_name = error_match.group(1)
        root_cause = "The exception is identified, but its root cause needs the surrounding traceback and the exact command/runtime that produced it."
        solution = "Use the final traceback location and the application's recorded runtime to narrow the failure before changing packages or configuration."
        commands = []
        steps = ["Share the complete traceback, the command that launched the application, and the relevant runtime/version output."]
        verification = ["After a targeted change, rerun the exact failing command and confirm the identified exception no longer occurs."]
        alternatives = []
        confidence = 0.48
        if error_name in {"HTTPError", "APIError", "ClientResponseError"} and re.search(r"\b429\b", customer_message):
            root_cause = "HTTP 429 indicates the service rejected the request for exceeding a rate limit or quota; the response headers and account limit determine which."
            solution = "Check Retry-After and rate-limit headers, then reduce request rate and wait for the indicated window before retrying."
            commands = ["# Inspect the response status and Retry-After header in the application's existing request logs."]
            steps = ["Record the endpoint, timestamp, status, Retry-After header, and request ID without exposing credentials.", "Pause or throttle requests for the stated window; do not increase retries blindly."]
            verification = ["Retry one request after the limit window and confirm a successful status or a new diagnostic response."]
            confidence = 0.82
    else:
        root_cause = "Not established: the message does not include an exact error, traceback, or status code."
        solution = "Collect the exact failure and runtime details before changing packages, configuration, or application files."
        commands = []
        steps = ["Copy the complete error text, the command or action that triggered it, and the relevant OS/runtime version."]
        verification = ["Re-run the same operation after a targeted change and compare the exact error/status."]
        alternatives = []
        confidence = 0.3

    # Verified history is always disclosed as a candidate that still needs context match/confirmation.
    if relevant_successes:
        solution = (
            f"First compare the current error and environment with the previously verified candidate: {relevant_successes[0]}. "
            "If the symptoms and environment match, try it as a candidate and verify the result; otherwise use the targeted diagnosis below."
        )
        confidence = min(0.95, confidence + 0.05)

    return TroubleshootingPlan(
        error_identification=error_identification,
        likely_root_cause=root_cause,
        environment_assumptions=environment_assumptions,
        recommended_solution=solution,
        steps=steps,
        commands=commands,
        verification_procedure=verification,
        alternatives=alternatives,
        failed_steps_to_avoid=failed,
        verified_success_candidates=relevant_successes,
        unverified_suggestions=unverified,
        confidence=confidence,
    )


def validate_support_response(
    response: str,
    *,
    plan: TroubleshootingPlan,
    analysis: ProblemAnalysis,
    tech_environment: dict[str, Any],
) -> list[str]:
    """Return issues that make a generated response unsafe or inconsistent."""
    issues: list[str] = []
    text = (response or "").strip()
    lower = text.lower()
    if not text:
        return ["The response is empty."]
    if not any(cue in lower for cue in _VERIFICATION_CUES):
        issues.append("Include a concrete way to verify whether the recommended step worked.")
    if _SUCCESS_CLAIMS.search(text):
        issues.append("Do not claim that commands were run or that the user's issue is already fixed.")

    module_match = _PYTHON_MODULE_ERROR.search(plan.error_identification)
    if module_match:
        module = module_match.group(1).split(".", 1)[0]
        if module.lower() not in lower:
            issues.append(f"Address the reported missing Python module '{module}'.")
        if plan.commands and ("-m pip install" not in lower or "import " + module.lower() not in lower):
            issues.append("Include an environment-scoped installation step and an import verification command.")

    for failed_step in analysis.avoided_failed_steps:
        needle = failed_step.strip().lower()
        if not needle or needle not in lower:
            continue
        index = lower.find(needle)
        context = lower[max(0, index - 100): min(len(lower), index + len(needle) + 100)]
        if not any(marker in context for marker in _NEGATIVE_CONTEXT):
            if _ACTIVE_VERBS.search(context):
                issues.append(f"Do not recommend the previously failed step '{failed_step}' without explaining why a new attempt could differ.")

    if any("windows" in value.lower() for key, value in tech_environment.items() if key.lower() in {"os", "operating_system", "platform"}):
        if re.search(r"\bsource\s+\.venv/|\.\.venv/bin/python|\.venv/bin/activate", lower):
            issues.append("Use Windows-compatible commands for the recorded operating system.")

    for candidate in plan.verified_success_candidates:
        if candidate and candidate.lower() in lower:
            # The prompt must frame a historic success as a candidate, not an automatic current fix.
            segment = lower[max(0, lower.find(candidate.lower()) - 120): lower.find(candidate.lower()) + len(candidate) + 120]
            if not any(word in segment for word in ("previous", "verified", "candidate", "worked before", "if the symptoms match")):
                issues.append(f"Frame '{candidate}' as a previous result that needs current confirmation.")
    return list(dict.fromkeys(issues))
