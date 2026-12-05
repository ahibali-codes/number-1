"""Unit tests for the intent-based chatbot."""

import unittest

from chatbot import Engine, Intent, build_engine, tokenise


class TestTokenise(unittest.TestCase):
    def test_removes_stop_words_and_punctuation(self):
        self.assertEqual(tokenise("Where is my ORDER, please?"), ["where", "order"])

    def test_keeps_meaningful_words(self):
        self.assertIn("refund", tokenise("I want a refund for this item"))

    def test_empty_input(self):
        self.assertEqual(tokenise(""), [])


class TestIntentScoring(unittest.TestCase):
    def setUp(self):
        self.intent = Intent(
            name="test",
            patterns=("order", "track"),
            replies=("ok",),
            required=("order",),
        )

    def test_keyword_match_scores_high(self):
        score = self.intent.score(["order"], "order")
        self.assertGreaterEqual(score, 0.75)

    def test_phrase_match_scores_perfect(self):
        intent = Intent("t", ("good morning",), ("hi",))
        self.assertEqual(intent.score(["good", "morning"], "good morning"), 1.0)

    def test_unrelated_scores_zero(self):
        self.assertEqual(self.intent.score(["weather"], "weather"), 0.0)

    def test_required_word_vetoes(self):
        # "track" is a keyword but "order" is required, so this must not fire.
        self.assertEqual(self.intent.score(["track"], "track"), 0.0)


class TestEngine(unittest.TestCase):
    def setUp(self):
        self.engine = build_engine()

    def assert_intent(self, text, expected):
        reply = self.engine.respond(text)
        self.assertEqual(
            reply.intent, expected, f"'{text}' -> got {reply.intent} ({reply.confidence})"
        )

    def test_greeting(self):
        self.assert_intent("hello", "greeting")
        self.assert_intent("hey there", "greeting")

    def test_order_status(self):
        self.assert_intent("where is my order", "order_status")
        self.assert_intent("track my order", "order_status")

    def test_returns(self):
        self.assert_intent("can i return this", "returns")
        self.assert_intent("i want a refund", "returns")

    def test_shipping(self):
        self.assert_intent("how long is delivery", "shipping")

    def test_hours(self):
        self.assert_intent("what are your opening hours", "hours")

    def test_payment(self):
        self.assert_intent("do you accept upi", "payment")

    def test_contact(self):
        self.assert_intent("i want to speak to an agent", "contact")

    def test_farewell(self):
        self.assert_intent("bye", "farewell")
        self.assert_intent("thanks", "farewell")

    def test_unknown_input_falls_back(self):
        reply = self.engine.respond("what is the airspeed of a swallow")
        self.assertEqual(reply.intent, "unknown")
        self.assertLess(reply.confidence, 0.35)

    def test_empty_input_is_handled(self):
        self.assertEqual(self.engine.respond("").intent, "empty")
        self.assertEqual(self.engine.respond("   ").intent, "empty")

    def test_replies_are_reproducible(self):
        # A fixed seed means the same input gives the same reply, which matters
        # for marking and for regression tests.
        first = [self.engine.respond("hello").text for _ in range(5)]
        second = build_engine()
        third = [second.respond("hello").text for _ in range(5)]
        self.assertEqual(first, third)

    def test_every_intent_has_replies(self):
        for intent in self.engine.intents:
            self.assertTrue(intent.replies, f"{intent.name} has no replies")
            self.assertTrue(intent.patterns, f"{intent.name} has no patterns")

    def test_engine_requires_intents(self):
        with self.assertRaises(ValueError):
            Engine([], ("fallback",))


class TestClassifierAccuracy(unittest.TestCase):
    """A small held-out set — the honest way to report chatbot quality."""

    CASES = [
        ("hi there", "greeting"),
        ("good morning", "greeting"),
        ("where is my parcel", "order_status"),
        ("i need to track my package", "order_status"),
        ("can i exchange this", "returns"),
        ("i want my money back", "returns"),
        ("when will it be delivered", "shipping"),
        ("are you open on sunday", "hours"),
        ("can i pay with card", "payment"),
        ("is cash on delivery available", "payment"),
        ("connect me to support", "contact"),
        ("goodbye", "farewell"),
        ("do you take cards", "payment"),
        ("how many days for delivery", "shipping"),
        ("i need a refund please", "returns"),
        ("what time do you close", "hours"),
    ]

    def test_accuracy_meets_threshold(self):
        engine = build_engine()
        correct = sum(1 for text, expected in self.CASES if engine.respond(text).intent == expected)
        accuracy = correct / len(self.CASES)
        self.assertGreaterEqual(
            accuracy, 0.9, f"accuracy {accuracy:.0%} is below the 90% threshold"
        )


if __name__ == "__main__":
    unittest.main()
