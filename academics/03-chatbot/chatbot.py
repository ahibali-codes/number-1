"""
A retrieval + rule based chatbot — an AI chatbot project.

There is no external model call: the sandbox has no access to LLM APIs, and a
project that silently required an API key would be useless to a marker. Instead
this implements the classic architecture that powers most chatbots:

    normalise -> match intent (intent classification) -> build reply

It is deterministic, testable and explainable, which is exactly what an academic
project needs. The `Engine` class is deliberately small so the internals are
easy to defend in a viva: every answer can be traced to one intent and one
matching rule.

Run:  python3 chatbot.py
"""

from __future__ import annotations

import random
import re
from dataclasses import dataclass, field

# Words too common to carry meaning; dropping them makes matching sharper.
STOP_WORDS = frozenset(
    "a an the is are am was were be been being do does did can could will would "
    "i you he she it we they me my your our their this that these those of to in "
    "on at for with about please tell".split()
)


def tokenise(text: str) -> list[str]:
    """Lowercase, strip punctuation, split, drop stop words.

    >>> tokenise("Where is my ORDER, please?")
    ['where', 'order']
    """
    cleaned = re.sub(r"[^a-z0-9\s']", " ", text.lower())
    return [word for word in cleaned.split() if word and word not in STOP_WORDS]


@dataclass
class Intent:
    """One conversational goal and the patterns that trigger it."""

    name: str
    patterns: tuple[str, ...]
    replies: tuple[str, ...]
    required: tuple[str, ...] = field(default=())

    def score(self, tokens: list[str], text: str) -> float:
        """How well this intent matches the input, from 0 to 1.

        Scoring layers, most to least specific:
          1. a multi-word phrase found verbatim        -> 1.0
          2. a single keyword present                  -> 0.75 + coverage bonus
        Coverage (how many of the intent's keywords appear) breaks ties between
        intents, and a required keyword can veto a match entirely.
        """
        token_set = set(tokens)

        for pattern in self.patterns:
            if " " in pattern and pattern in text:
                return 1.0

        keywords = set(self.patterns)
        if not keywords:
            return 0.0

        hits = keywords & token_set
        if not hits:
            # A keyword may appear inside a longer word, e.g. "refunded".
            if not any(keyword in text for keyword in self.patterns):
                return 0.0

        required_hit = bool(set(self.required) & token_set) if self.required else True

        if self.required and not required_hit:
            if not any(word in text for word in self.required):
                return 0.0
            # Required word only appears as a substring: weaker signal.
            return 0.45

        if hits:
            coverage = len(hits) / len(keywords)
            # A longer keyword is a stronger signal than a short, generic one:
            # "delivered" should outrank "when". Length is capped so a single
            # long word cannot dominate a multi-keyword intent.
            longest = max(len(word) for word in hits)
            specificity = min(longest, 10) / 10
            # Matching several keywords ("cash" + "delivery") is stronger
            # evidence of a specific intent than one long keyword.
            breadth = min(len(hits), 3) / 3
            return round(0.75 + 0.10 * coverage + 0.07 * specificity + 0.08 * breadth, 3)

        # Keyword only appears as a substring of a longer word.
        return 0.5


@dataclass
class Reply:
    """A response plus the reasoning, so the bot is never a black box."""

    text: str
    intent: str
    confidence: float

    def __str__(self) -> str:
        return self.text


class Engine:
    """Intent matcher. Feed it intents, then ask it to respond."""

    def __init__(self, intents: list[Intent], fallbacks: tuple[str, ...], seed: int | None = 7):
        if not intents:
            raise ValueError("an engine needs at least one intent")
        self.intents = intents
        self.fallbacks = fallbacks
        self._random = random.Random(seed)

    def classify(self, text: str) -> tuple[Intent | None, float]:
        """Return the best-matching intent and its score.

        Ties are broken by declaration order, which keeps behaviour stable.
        """
        normalised = re.sub(r"[^a-z0-9\s']", " ", text.lower())
        normalised = " ".join(normalised.split())
        tokens = tokenise(text)

        best: Intent | None = None
        best_score = 0.0

        for intent in self.intents:
            score = intent.score(tokens, normalised)
            if score > best_score:
                best, best_score = intent, score

        return best, best_score

    def respond(self, text: str) -> Reply:
        """Produce a reply for the given input."""
        if not text or not text.strip():
            return Reply("Say something and I'll do my best to help.", "empty", 0.0)

        intent, score = self.classify(text)

        if intent is None or score < 0.35:
            return Reply(self._random.choice(self.fallbacks), "unknown", round(score, 3))

        return Reply(self._random.choice(intent.replies), intent.name, score)


# --------------------------------------------------------------------- intents

INTENTS: list[Intent] = [
    Intent(
        name="greeting",
        patterns=("hello", "hi", "hey", "good morning", "good evening"),
        replies=(
            "Hello! I can help with orders, returns, shipping and opening hours.",
            "Hi there. Ask me about orders, returns, shipping or opening hours.",
        ),
    ),
    Intent(
        name="order_status",
        patterns=("order", "status", "track", "tracking", "parcel", "package", "shipment"),
        replies=(
            "You can track an order from your account under Orders. "
            "Tracking updates appear within 24 hours of dispatch.",
            "Order tracking is available under Account > Orders. "
            "If the status has not changed in 48 hours, contact support.",
        ),
        required=("order", "track", "tracking", "parcel", "package", "shipment"),
    ),
    Intent(
        name="returns",
        patterns=("return", "refund", "exchange", "money back", "send back"),
        replies=(
            "Items can be returned within 30 days in original condition. "
            "Refunds are processed within 5 working days of receipt.",
            "Returns are free within 30 days. Start one from Account > Orders > Return.",
        ),
    ),
    Intent(
        name="shipping",
        patterns=("shipping", "delivery", "delivered", "deliver", "dispatch", "courier", "arrive"),
        replies=(
            "Standard delivery takes 3-5 working days. Express is next-day if "
            "ordered before 2pm.",
            "We ship with tracked couriers. Standard is 3-5 working days; "
            "express is next-day before 2pm.",
        ),
    ),
    Intent(
        name="hours",
        patterns=("hours", "open", "close", "closing", "timing", "when"),
        replies=(
            "Our stores are open 9am to 8pm Monday to Saturday, and 10am to 5pm on Sunday.",
            "Opening hours: Mon-Sat 9am-8pm, Sunday 10am-5pm.",
        ),
    ),
    Intent(
        name="payment",
        patterns=("cash on delivery", "pay", "payment", "card", "cards", "upi", "cash", "cod"),
        replies=(
            "We accept cards, UPI and cash on delivery for orders under 5,000.",
            "Payment options: credit/debit card, UPI, and cash on delivery below 5,000.",
        ),
    ),
    Intent(
        name="contact",
        patterns=("contact", "support", "help", "human", "agent", "phone", "email"),
        replies=(
            "You can reach a person at support@example.com or on 1800-000-0000, "
            "9am to 6pm.",
            "Support is available by email at support@example.com or by phone on "
            "1800-000-0000.",
        ),
    ),
    Intent(
        name="farewell",
        patterns=("bye", "goodbye", "thanks", "thank you", "see you"),
        replies=(
            "Happy to help. Have a good day!",
            "You're welcome. Come back any time!",
        ),
    ),
]

FALLBACKS = (
    "I'm not sure about that one. I can help with orders, returns, shipping, "
    "payment or opening hours.",
    "I didn't catch that. Try asking about your order, a return, or delivery times.",
)


def build_engine() -> Engine:
    """The default engine used by the CLI and the tests."""
    return Engine(INTENTS, FALLBACKS)


def main() -> int:
    engine = build_engine()
    print("Support bot — type 'bye' to exit.\n")

    while True:
        try:
            message = input("you > ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break

        if not message:
            continue

        reply = engine.respond(message)
        # Showing the reasoning teaches how the classifier works, and makes the
        # system easy to evaluate.
        print(f"bot > {reply.text}")
        print(f"      [intent={reply.intent} confidence={reply.confidence:.2f}]\n")

        if reply.intent == "farewell":
            break

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
