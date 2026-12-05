# Python Basics — Number Toolkit

A first-project Python toolkit: functions, recursion, loops, conditionals,
collections, exceptions, type hints and doctests. Standard library only.

## Run

```bash
python3 toolkit.py 28
```

```
Number: 28
Prime: no
Factorial: 304888344611713860501504000000
Fibonacci up to 28: [0, 1, 1, 2, 3, 5, 8, 13, 21]
Digit sum: 10
Collatz steps: 18
```

## Test

```bash
python3 -m unittest discover -s .    # 14 tests
```

## What it covers

| Concept | Where |
| --- | --- |
| Functions + docstrings | every function |
| Recursion | `factorial` |
| Loops + conditionals | `is_prime`, `collatz_steps` |
| Collections | `word_frequency` (dict), `fibonacci` (list) |
| Exceptions | `ValueError`, `TypeError` paths |
| Type hints | all signatures |
| Doctests | `is_prime`, `factorial`, `fibonacci`, `digit_sum` |
| CLI + exit codes | `main` |

Run the doctests too:

```bash
python3 -m doctest toolkit.py -v
```
