# Academic Projects

Five self-contained academic projects, kept in one place. Each has its own
README, tests, and a runnable entry point — nothing here is a mock-up.

| # | Project | Level | Stack | Tests |
|---|---|---|---|---|
| 1 | [Python Basics — Number Toolkit](01-python-basics/) | Basic | Python 3 (stdlib) | 14 |
| 2 | [Data Analysis — Student Performance](02-data-analysis/) | Basic → Intermediate | Python 3 (stdlib) | 19 |
| 3 | [AI Chatbot — Intent Engine](03-chatbot/) | Intermediate | Python 3 (stdlib) | 21 |
| 4 | [Prompt Engineering — Library + Evaluator](04-prompt-engineering/) | Basic → Intermediate | Python 3 (stdlib) | 17 |
| 5 | [AI-Assisted Web App — Study Planner](05-ai-web-app/) | Intermediate | Node.js (zero deps) | 28 |

**Total: 99 tests, all passing.**

## Quick start

Every project runs with the Python or Node standard library — there is nothing
to install.

```bash
# 1. Python basics
cd 01-python-basics && python3 toolkit.py 28

# 2. Data analysis
cd 02-data-analysis && python3 analyze.py

# 3. Chatbot (interactive)
cd 03-chatbot && python3 chatbot.py

# 4. Prompt engineering
cd 04-prompt-engineering && python3 prompts.py

# 5. Web app
cd 05-ai-web-app && npm test && npm start   # then open http://localhost:3000
```

## Running all the tests

```bash
# Python projects
for d in 01-python-basics 02-data-analysis 03-chatbot 04-prompt-engineering; do
  (cd "$d" && python3 -m unittest discover -s . 2>&1 | tail -3)
done

# JavaScript project
(cd 05-ai-web-app && npm test)
```

## Design notes (worth knowing before you read the code)

**No external services.** Projects 3 and 5 are "AI" projects without an API
call. That is a deliberate choice, not a shortcut: the environment this was
built in has no access to LLM APIs, so instead of shipping code that silently
fails without a key, both projects implement real decision logic that can be
explained, tested, and marked.

- **Chatbot** — intent classification with weighted keyword and phrase matching,
  plus a measured accuracy suite.
- **Study planner** — a weighted scoring model and a greedy packing scheduler.

If your brief requires a real model call, the integration point is a single
function in each project (`Engine.respond` and `scoreTask`), and the tests
describe the exact contract it must satisfy.

**Deterministic by design.** The chatbot uses a fixed random seed; the planner
uses no randomness at all. The same input always produces the same output, which
makes marking and regression testing straightforward.

## Honest attribution

These projects were built with AI assistance. The commit history records this
via `Co-authored-by` trailers. If you are submitting them for assessment, check
your institution's policy on AI assistance and declare it as required — the
history is there to support that declaration, not to hide it.
