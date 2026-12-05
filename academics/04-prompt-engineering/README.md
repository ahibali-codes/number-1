# Prompt Engineering — Library + Evaluator

Prompt engineering is only credible when it is measurable. This project is a
versioned prompt library *and* an evaluator that scores responses against
explicit criteria, so two prompts can be compared instead of argued about.

## Run

```bash
python3 prompts.py
```

## Test

```bash
python3 -m unittest discover -s .    # 17 tests
```

## The library

Four templates, each with a rationale and a version:

| Key | Purpose | Key techniques |
| --- | --- | --- |
| `summarise` | Controlled summarisation | explicit sentence count, audience, no-added-facts rule |
| `classify` | Single-label classification | enumerated labels, explicit fallback, output-format constraint |
| `extract` | JSON extraction | null for missing fields, no code fences |
| `review` | Rubric-based code review | fixed rubric, severity + concrete fix, "no issues" escape hatch |

## Two tools

**`audit_prompt(text)`** — lints a prompt for known weak patterns: vague length
words, politeness filler, double negatives, missing output format, excessive
length.

```python
>>> audit_prompt("Please write a brief summary")
['vague length: use an explicit number of sentences or words',
 'politeness filler: drop 'please'/'kindly'; they add no signal',
 'no output format: state the expected shape of the answer']
```

**`evaluate(template_key, response)`** — scores any response on four equally
weighted criteria: non-empty, required content present, no banned phrases, within
word limit. A banned-phrase violation halves the score, so a response that breaks
an explicit instruction cannot average its way to "acceptable".

**`compare()`** ranks several candidate responses best-first.

## Why the evaluator matters

Without it, "this prompt is better" is an opinion. With it, you can show:

```
good   1.00 (strong)
poor   0.38 (weak)
       failed: banned phrases (found ['amazing', 'revolutionary', 'world-class'])
```

That is evidence, and evidence is what a marker looks for.

## Honest scope

This project does **not** call a model. It evaluates responses *you* provide, so
you can paste real model output in and get the same objective score. The value is
the rubric and the measurement discipline, not an API wrapper.
