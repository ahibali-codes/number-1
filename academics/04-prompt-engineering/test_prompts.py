"""Unit tests for the prompt library and evaluator."""

import unittest

from prompts import (
    TEMPLATES,
    audit_prompt,
    compare,
    evaluate,
    render,
)


class TestRender(unittest.TestCase):
    def test_fills_placeholders(self):
        result = render(
            "classify", categories="billing, shipping", fallback="other", input="my box is late"
        )
        self.assertIn("billing, shipping", result)
        self.assertIn("my box is late", result)
        self.assertTrue(result.rstrip().endswith("CATEGORY:"))

    def test_missing_placeholder_raises(self):
        with self.assertRaises(KeyError):
            render("classify", categories="a, b")

    def test_unknown_template_raises(self):
        with self.assertRaises(KeyError):
            render("does-not-exist")


class TestAudit(unittest.TestCase):
    def test_flags_vague_length(self):
        findings = audit_prompt("Write a brief summary")
        self.assertTrue(any("vague length" in f for f in findings))

    def test_flags_politeness_filler(self):
        findings = audit_prompt("Please summarise this. Format: 3 bullets.")
        self.assertTrue(any("politeness filler" in f for f in findings))

    def test_flags_missing_format(self):
        findings = audit_prompt("Explain photosynthesis to a ten year old child.")
        self.assertTrue(any("no output format" in f for f in findings))

    def test_clean_prompt_has_no_critical_findings(self):
        findings = audit_prompt(
            "Summarise the text in exactly 3 sentences. Format: a JSON list of strings."
        )
        self.assertFalse(any("vague length" in f for f in findings))
        self.assertFalse(any("no output format" in f for f in findings))

    def test_flags_overlong_prompt(self):
        findings = audit_prompt(("word " * 320) + " Format: text.")
        self.assertTrue(any("very long prompt" in f for f in findings))


class TestEvaluate(unittest.TestCase):
    def test_clean_response_scores_strong(self):
        score = evaluate("summarise", "Revenue rose 12% to 4.2 million.")
        self.assertEqual(score.total, 1.0)
        self.assertEqual(score.verdict, "strong")

    def test_banned_phrase_is_disqualifying(self):
        score = evaluate("summarise", "An amazing year with revolutionary growth.")
        self.assertIn("weak", score.verdict)
        self.assertLess(score.total, 0.6)

    def test_empty_response_scores_weak(self):
        score = evaluate("summarise", "")
        self.assertLess(score.total, 0.85)

    def test_required_content_detected(self):
        good = evaluate("extract", '{"name": "A", "total": 10}')
        bad = evaluate("extract", "name is A total 10")
        self.assertGreater(good.total, bad.total)

    def test_word_limit_enforced(self):
        TEMPLATES["summarise"]  # unchanged, no limit set by default
        score = evaluate("summarise", "one two three")
        self.assertIn("word limit", score.passed)


class TestCompare(unittest.TestCase):
    def test_ranks_best_first(self):
        ranked = compare(
            "summarise",
            {
                "bad": "An amazing and revolutionary result.",
                "good": "Revenue rose 12% to 4.2 million.",
            },
        )
        self.assertEqual(ranked[0][0], "good")
        self.assertGreater(ranked[0][1].total, ranked[1][1].total)

    def test_scores_are_within_range(self):
        for _, score in compare("classify", {"a": "on-topic answer", "b": ""}):
            self.assertGreaterEqual(score.total, 0.0)
            self.assertLessEqual(score.total, 1.0)


class TestLibraryIntegrity(unittest.TestCase):
    def test_every_template_is_complete(self):
        for key, template in TEMPLATES.items():
            self.assertEqual(key, template.key)
            self.assertTrue(template.title, f"{key} has no title")
            self.assertTrue(template.version, f"{key} has no version")
            self.assertTrue(template.notes, f"{key} has no rationale notes")
            self.assertIn("{", template.template, f"{key} has no placeholders")

    def test_versions_are_semver_like(self):
        for template in TEMPLATES.values():
            parts = template.version.split(".")
            self.assertEqual(len(parts), 2, f"{template.key} version is not major.minor")


if __name__ == "__main__":
    unittest.main()
