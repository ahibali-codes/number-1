"""
Number toolkit — a Python basics project.

Covers the fundamentals a first-semester Python course expects: functions,
loops, conditionals, string handling, list/dict operations, exceptions, type
hints, recursion and docstrings. Standard library only.

Run:  python3 toolkit.py 28
Test: python3 -m unittest discover -s .
"""

from __future__ import annotations

import sys
from typing import Iterable


def is_prime(n: int) -> bool:
    """Return True if n is prime.

    Uses trial division up to sqrt(n), which is fast enough for the range this
    project targets and is easy to reason about.

    >>> is_prime(7)
    True
    >>> is_prime(9)
    False
    """
    if n < 2:
        return False
    if n < 4:
        return True
    if n % 2 == 0:
        return False
    divisor = 3
    while divisor * divisor <= n:
        if n % divisor == 0:
            return False
        divisor += 2
    return True


def factorial(n: int) -> int:
    """Return n! using recursion.

    >>> factorial(5)
    120
    """
    if n < 0:
        raise ValueError("factorial is undefined for negative numbers")
    if n <= 1:
        return 1
    return n * factorial(n - 1)


def fibonacci(limit: int) -> list[int]:
    """Return Fibonacci numbers less than or equal to limit.

    >>> fibonacci(10)
    [0, 1, 1, 2, 3, 5, 8]
    """
    if limit < 0:
        return []
    series = [0, 1]
    while series[-1] + series[-2] <= limit:
        series.append(series[-1] + series[-2])
    return [value for value in series if value <= limit]


def digit_sum(n: int) -> int:
    """Return the sum of the decimal digits of abs(n).

    >>> digit_sum(1234)
    10
    """
    return sum(int(digit) for digit in str(abs(n)))


def word_frequency(text: str) -> dict[str, int]:
    """Count case-insensitive word occurrences, most common first.

    >>> word_frequency("a b a")
    {'a': 2, 'b': 1}
    """
    counts: dict[str, int] = {}
    for raw in text.lower().split():
        word = raw.strip(".,!?;:\"'()")
        if word:
            counts[word] = counts.get(word, 0) + 1
    return dict(sorted(counts.items(), key=lambda item: (-item[1], item[0])))


def collatz_steps(n: int) -> int:
    """Return how many Collatz steps n takes to reach 1.

    >>> collatz_steps(6)
    8
    """
    if n < 1:
        raise ValueError("collatz requires a positive integer")
    steps = 0
    while n != 1:
        n = n // 2 if n % 2 == 0 else 3 * n + 1
        steps += 1
    return steps


def mean(values: Iterable[float]) -> float:
    """Return the arithmetic mean, raising on an empty input.

    >>> mean([1, 2, 3])
    2.0
    """
    items = list(values)
    if not items:
        raise ValueError("mean of an empty sequence is undefined")
    return sum(items) / len(items)


def summary(n: int) -> dict[str, object]:
    """Collect every fact this toolkit can report about n."""
    if not isinstance(n, int):
        raise TypeError("summary expects an integer")
    return {
        "number": n,
        "is_prime": is_prime(n),
        "factorial": factorial(n) if 0 <= n <= 20 else None,
        "fibonacci_upto": fibonacci(n),
        "digit_sum": digit_sum(n),
        "collatz_steps": collatz_steps(n) if n >= 1 else None,
    }


def main(argv: list[str]) -> int:
    """Command-line entry point."""
    if len(argv) != 2:
        print("usage: python3 toolkit.py <positive integer>", file=sys.stderr)
        return 2

    try:
        value = int(argv[1])
    except ValueError:
        print(f"error: '{argv[1]}' is not an integer", file=sys.stderr)
        return 2

    if value < 0:
        print("error: please enter a non-negative integer", file=sys.stderr)
        return 2

    result = summary(value)
    print(f"Number: {result['number']}")
    print(f"Prime: {'yes' if result['is_prime'] else 'no'}")
    if result["factorial"] is not None:
        print(f"Factorial: {result['factorial']}")
    print(f"Fibonacci up to {value}: {result['fibonacci_upto']}")
    print(f"Digit sum: {result['digit_sum']}")
    if result["collatz_steps"] is not None:
        print(f"Collatz steps: {result['collatz_steps']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
