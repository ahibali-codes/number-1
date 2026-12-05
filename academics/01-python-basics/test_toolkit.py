"""Unit tests for the Python basics toolkit."""

import unittest

from toolkit import (
    collatz_steps,
    digit_sum,
    factorial,
    fibonacci,
    is_prime,
    mean,
    summary,
    word_frequency,
)


class TestPrimes(unittest.TestCase):
    def test_known_primes(self):
        for n in [2, 3, 5, 7, 11, 13, 97, 7919]:
            self.assertTrue(is_prime(n), f"{n} should be prime")

    def test_known_composites(self):
        for n in [0, 1, 4, 6, 9, 15, 100, 7917]:
            self.assertFalse(is_prime(n), f"{n} should not be prime")


class TestFactorial(unittest.TestCase):
    def test_values(self):
        self.assertEqual(factorial(0), 1)
        self.assertEqual(factorial(1), 1)
        self.assertEqual(factorial(5), 120)
        self.assertEqual(factorial(10), 3628800)

    def test_rejects_negative(self):
        with self.assertRaises(ValueError):
            factorial(-1)


class TestFibonacci(unittest.TestCase):
    def test_series(self):
        self.assertEqual(fibonacci(10), [0, 1, 1, 2, 3, 5, 8])
        self.assertEqual(fibonacci(0), [0])
        self.assertEqual(fibonacci(-5), [])


class TestDigits(unittest.TestCase):
    def test_digit_sum(self):
        self.assertEqual(digit_sum(1234), 10)
        self.assertEqual(digit_sum(-99), 18)
        self.assertEqual(digit_sum(0), 0)


class TestWordFrequency(unittest.TestCase):
    def test_counts_and_orders(self):
        result = word_frequency("the cat the dog the")
        self.assertEqual(result["the"], 3)
        self.assertEqual(list(result)[0], "the", "most common should come first")

    def test_strips_punctuation_and_case(self):
        result = word_frequency("Hello, hello! WORLD.")
        self.assertEqual(result["hello"], 2)
        self.assertEqual(result["world"], 1)


class TestCollatz(unittest.TestCase):
    def test_steps(self):
        self.assertEqual(collatz_steps(1), 0)
        self.assertEqual(collatz_steps(6), 8)
        self.assertEqual(collatz_steps(27), 111)

    def test_rejects_zero(self):
        with self.assertRaises(ValueError):
            collatz_steps(0)


class TestMean(unittest.TestCase):
    def test_mean(self):
        self.assertEqual(mean([1, 2, 3]), 2.0)
        self.assertAlmostEqual(mean([1.5, 2.5]), 2.0)

    def test_empty_raises(self):
        with self.assertRaises(ValueError):
            mean([])


class TestSummary(unittest.TestCase):
    def test_shape(self):
        result = summary(28)
        self.assertFalse(result["is_prime"])
        self.assertEqual(result["digit_sum"], 10)
        # 28 is not Fibonacci, but 21 is and 34 is above the limit.
        self.assertIn(21, result["fibonacci_upto"])
        self.assertNotIn(34, result["fibonacci_upto"])

    def test_rejects_non_integer(self):
        with self.assertRaises(TypeError):
            summary("28")


if __name__ == "__main__":
    unittest.main()
