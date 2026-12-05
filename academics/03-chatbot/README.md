# AI Chatbot — Intent Engine

A customer-support chatbot built on classic intent classification: normalise →
tokenise → score every intent → reply. It is deterministic, explainable, and
measurable.

## Run

```bash
python3 chatbot.py
```

```
you > where is my order
bot > You can track an order from your account under Orders. ...
      [intent=order_status confidence=0.85]
```

The `[intent=... confidence=...]` line is intentional: it makes the classifier's
decision visible, which is what you need to explain the system in a viva.

## Test

```bash
python3 -m unittest discover -s .    # 21 tests
```

Includes a 16-case held-out accuracy suite that must stay at **≥90%**.

## How matching works

Each `Intent` holds keyword patterns, a required word, and candidate replies.
`Intent.score` layers the signals:

| Signal | Score |
| --- | --- |
| Multi-word phrase found verbatim (`"cash on delivery"`) | 1.0 |
| Keyword present | 0.75 + coverage + specificity + breadth bonuses |
| Keyword only as a substring (`"refunded"`) | 0.5 |
| Required word missing | 0.0 |

Below a 0.35 threshold the engine returns a fallback instead of guessing. That
threshold is the single knob to tune precision against coverage.

## Why no LLM

This environment has no access to a model API, and code that silently requires an
API key is not a working project. To swap in a real model, replace
`Engine.respond` — the tests define the contract it must satisfy (`Reply` with
`text`, `intent`, `confidence`).

## Design decisions worth defending

- **Stop words are removed** so "the order" and "order" match identically.
- **Ties break by declaration order**, so behaviour never drifts.
- **Random seed is fixed** so replies are reproducible for marking.
- **Accuracy is measured, not claimed** — the test suite reports it.
