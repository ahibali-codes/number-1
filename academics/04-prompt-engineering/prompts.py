"""
Prompt engineering — a working prompt library and evaluator.

Prompt engineering is easier to defend when it is measurable. This module holds
prompt templates written to a consistent structure, plus tooling that scores
model responses against explicit criteria so prompt changes can be compared
instead of guessed at.

It runs offline: no API key, no network. `evaluate` scores *any* response you
supply, so you can paste in real model output and get the same objective score.

Run:  python3 prompts.py
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class PromptTemplate:
    """A reusable prompt with the reasoning behind its structure."""

    key: str
    title: str
    template: str
    version: str
    notes: tuple[str, ...] = field(default=())
    must_include: tuple[str, ...] = field(default=())
    must_avoid: tuple[str, ...] = field(default=())
    max_words: int | None = None


TEMPLATES: dict[str, PromptTemplate] = {
    "summarise": PromptTemplate(
        key="summarise",
        title="Controlled summarisation",
        version="1.2",
        template=(
            "Summarise the text below in exactly {sentences} sentences for a "
            "{audience} audience.\n"
            "Rules:\n"
            "- Preserve every number and proper noun exactly.\n"
            "- Do not add facts that are absent from the text.\n"
            "- Use plain language; no marketing adjectives.\n\n"
            "TEXT:\n{text}\n\nSUMMARY:"
        ),
        notes=(
            "Length and audience are explicit because vague length words "
            "('brief') produce inconsistent output.",
            "The 'do not add facts' rule targets hallucination directly.",
            "Negative rules are last so they are closest to the output request.",
        ),
        must_avoid=("amazing", "revolutionary", "world-class", "cutting-edge"),
    ),
    "classify": PromptTemplate(
        key="classify",
        title="Labelled classification with a fallback",
        version="1.1",
        template=(
            "Classify the input into exactly one category.\n"
            "Categories: {categories}\n"
            "If the input does not fit any category, answer {fallback}.\n\n"
            "Respond with the category name only — no explanation.\n\n"
            "INPUT:\n{input}\n\nCATEGORY:"
        ),
        notes=(
            "An explicit fallback prevents forced-fit answers.",
            "Enumerated categories remove open-ended guessing.",
            "'Name only' makes the output machine-parseable.",
        ),
    ),
    "extract": PromptTemplate(
        key="extract",
        title="Structured extraction to JSON",
        version="1.3",
        template=(
            "Extract the requested fields from the text and return a single JSON "
            "object. Use null for any field that is not present.\n"
            "Do not invent values. Do not wrap the JSON in a code block.\n\n"
            "FIELDS: {fields}\n\n"
            "TEXT:\n{text}\n\nJSON:"
        ),
        notes=(
            "'Use null' is more reliable than 'leave blank'.",
            "Disallowing code fences makes the output directly parseable.",
        ),
        must_include=("{", "}"),
    ),
    "review": PromptTemplate(
        key="review",
        title="Rubric-based code review",
        version="1.0",
        template=(
            "Review the code below against this rubric: correctness, clarity, "
            "error handling, and test coverage.\n"
            "For each rubric item, give a severity (high/medium/low) and a "
            "concrete fix. Do not restate the code.\n"
            "If an item has no issues, say 'no issues' for it.\n\n"
            "CODE:\n```\n{code}\n```\n\nREVIEW:"
        ),
        notes=(
            "A fixed rubric stops the review drifting into a summary.",
            "'Concrete fix' forces actionable output.",
            "Requiring 'no issues' prevents inventing problems to fill space.",
        ),
    ),
}


_ANTIPATTERNS = {
    "vague_length": (r"\bbrief(ly)?\b", r"\bshort\b", r"\blong\b"),
    "politeness_filler": (r"\bplease\b", r"\bkindly\b", r"\bif you (could|would)\b"),
    "double_negative_instruction": (r"\bdo not not\b",),
    "missing_format": (),
}


def audit_prompt(text: str) -> list[str]:
    """Review a prompt for known weak patterns.

    Returns human-readable findings; empty means nothing stood out.

    >>> audit_prompt("Write a brief summary")
    ['vague length: use an explicit number of sentences or words']
    """
    findings: list[str] = []
    lowered = text.lower()

    if any(re.search(pattern, lowered) for pattern in _ANTIPATTERNS["vague_length"]):
        findings.append("vague length: use an explicit number of sentences or words")

    if any(re.search(pattern, lowered) for pattern in _ANTIPATTERNS["politeness_filler"]):
        findings.append("politeness filler: drop 'please'/'kindly'; they add no signal")

    if any(re.search(pattern, lowered) for pattern in _ANTIPATTERNS["double_negative_instruction"]):
        findings.append("double negative: rewrite as a single positive instruction")

    if len(text.split()) > 300:
        findings.append("very long prompt: consider splitting into steps")

    if "format" not in lowered and "json" not in lowered and "respond with" not in lowered:
        findings.append("no output format: state the expected shape of the answer")

    return findings


def render(template_key: str, **values: str) -> str:
    """Fill a template, failing loudly on missing placeholders."""
    template = TEMPLATES[template_key]
    try:
        return template.template.format(**values)
    except KeyError as error:
        raise KeyError(f"{template_key} requires a value for {error}") from error


@dataclass
class Score:
    """Result of scoring one response against one template's criteria."""

    total: float
    passed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)

    @property
    def verdict(self) -> str:
        if self.total >= 0.85:
            return "strong"
        if self.total >= 0.6:
            return "acceptable"
        return "weak"


def evaluate(template_key: str, response: str) -> Score:
    """Score a response against the template's explicit criteria.

    Four checks, equally weighted:
      1. non-empty
      2. contains every required literal
      3. contains none of the banned phrases
      4. within the word limit, when one is set
    """
    template = TEMPLATES[template_key]
    passed: list[str] = []
    failed: list[str] = []
    lowered = response.lower()

    if response.strip():
        passed.append("non-empty")
    else:
        failed.append("non-empty")

    if template.must_include:
        missing = [item for item in template.must_include if item not in response]
        (passed if not missing else failed).append(
            "required content" if not missing else f"required content (missing {missing})"
        )
    else:
        passed.append("required content")

    banned_found = [phrase for phrase in template.must_avoid if phrase in lowered]
    (failed if banned_found else passed).append(
        f"banned phrases (found {banned_found})" if banned_found else "banned phrases"
    )

    if template.max_words is None:
        passed.append("word limit")
    elif len(response.split()) <= template.max_words:
        passed.append("word limit")
    else:
        failed.append(f"word limit (over {template.max_words})")

    total = round(len(passed) / (len(passed) + len(failed)), 3)
    if any(item.startswith("banned phrases (found") for item in failed):
        # A banned phrase means the response broke an explicit instruction.
        # Halve the score so a violation cannot average out to "acceptable".
        total = round(total / 2, 3)
    return Score(total=total, passed=passed, failed=failed)


def compare(template_key: str, responses: dict[str, str]) -> list[tuple[str, Score]]:
    """Score several candidate responses and rank them best first."""
    scored = [(label, evaluate(template_key, text)) for label, text in responses.items()]
    return sorted(scored, key=lambda item: item[1].total, reverse=True)


def main() -> int:
    print("Prompt library\n" + "=" * 60)
    for template in TEMPLATES.values():
        print(f"\n{template.key} (v{template.version}) — {template.title}")
        for note in template.notes:
            print(f"  * {note}")

    print("\n" + "=" * 60)
    print("Example audit\n" + "-" * 60)
    weak = "Please write a brief summary of this article."
    print(f"prompt: {weak}")
    for finding in audit_prompt(weak) or ["no issues found"]:
        print(f"  ! {finding}")

    print("\n" + "=" * 60)
    print("Example evaluation\n" + "-" * 60)
    good = "Revenue rose 12% to 4.2 million. Two new stores opened."
    poor = "The company had an amazing, revolutionary year with world-class growth."
    for label, score in compare("summarise", {"good": good, "poor": poor}):
        print(f"{label:6} {score.total:.2f} ({score.verdict})")
        if score.failed:
            print(f"       failed: {', '.join(score.failed)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
