"""Unit tests for the data analysis pipeline."""

import csv
import tempfile
import unittest
from pathlib import Path

from analyze import (
    Student,
    correlations,
    describe,
    gender_breakdown,
    grade_distribution,
    load_students,
    pearson,
    report,
    subject_summary,
    topper,
)

HEADER = [
    "student_id", "name", "gender", "study_hours", "attendance",
    "maths", "science", "english", "computer",
]


def make(**overrides) -> Student:
    """A valid student, with fields overridable per test."""
    base = dict(
        student_id="S1", name="Test", gender="female", study_hours=5.0, attendance=90.0,
        maths=80, science=80, english=80, computer=80,
    )
    base.update(overrides)
    return Student(**base)


class TestStudentModel(unittest.TestCase):
    def test_total_and_average(self):
        student = make(maths=90, science=80, english=70, computer=60)
        self.assertEqual(student.total, 300)
        self.assertEqual(student.average, 75.0)

    def test_grade_bands(self):
        self.assertEqual(make(maths=90, science=90, english=90, computer=90).grade, "A+")
        self.assertEqual(make(maths=80, science=80, english=80, computer=80).grade, "A")
        self.assertEqual(make(maths=70, science=70, english=70, computer=70).grade, "B")
        self.assertEqual(make(maths=60, science=60, english=60, computer=60).grade, "C")
        self.assertEqual(make(maths=50, science=50, english=50, computer=50).grade, "D")
        self.assertEqual(make(maths=10, science=10, english=10, computer=10).grade, "F")


class TestDescribe(unittest.TestCase):
    def test_basic_statistics(self):
        result = describe([1, 2, 3, 4])
        self.assertEqual(result["count"], 4)
        self.assertEqual(result["mean"], 2.5)
        self.assertEqual(result["median"], 2.5)
        self.assertEqual(result["min"], 1)
        self.assertEqual(result["max"], 4)

    def test_empty_series(self):
        result = describe([])
        self.assertEqual(result["count"], 0)
        self.assertEqual(result["mean"], 0.0)

    def test_single_value_has_zero_spread(self):
        result = describe([7])
        self.assertEqual(result["stdev"], 0.0)


class TestCorrelation(unittest.TestCase):
    def test_perfect_positive(self):
        self.assertEqual(pearson([1, 2, 3], [2, 4, 6]), 1.0)

    def test_perfect_negative(self):
        self.assertEqual(pearson([1, 2, 3], [6, 4, 2]), -1.0)

    def test_undefined_cases(self):
        self.assertIsNone(pearson([1, 1, 1], [1, 2, 3]), "no variance in x")
        self.assertIsNone(pearson([1, 2], [1]), "length mismatch")
        self.assertIsNone(pearson([1], [1]), "too few points")


class TestLoading(unittest.TestCase):
    def _write(self, rows):
        handle = tempfile.NamedTemporaryFile(
            "w", suffix=".csv", delete=False, newline="", encoding="utf-8"
        )
        writer = csv.DictWriter(handle, fieldnames=HEADER)
        writer.writeheader()
        writer.writerows(rows)
        handle.close()
        return Path(handle.name)

    def test_clean_row_loads(self):
        path = self._write([dict(
            student_id="S1", name="A", gender="female", study_hours=5,
            attendance=90, maths=80, science=80, english=80, computer=80,
        )])
        students, warnings = load_students(path)
        self.assertEqual(len(students), 1)
        self.assertEqual(warnings, [])
        self.assertEqual(students[0].name, "A")

    def test_missing_id_is_skipped_with_warning(self):
        path = self._write([dict(
            student_id="", name="X", gender="male", study_hours=5,
            attendance=90, maths=80, science=80, english=80, computer=80,
        )])
        students, warnings = load_students(path)
        self.assertEqual(students, [])
        self.assertIn("missing student_id", warnings[0])

    def test_unparseable_number_is_skipped(self):
        path = self._write([dict(
            student_id="S2", name="Y", gender="male", study_hours="n/a",
            attendance=90, maths=80, science=80, english=80, computer=80,
        )])
        students, warnings = load_students(path)
        self.assertEqual(students, [])
        self.assertIn("unparseable", warnings[0])

    def test_out_of_range_marks_are_clamped(self):
        path = self._write([dict(
            student_id="S3", name="Z", gender="female", study_hours=2,
            attendance=70, maths=150, science=-20, english=70, computer=70,
        )])
        students, warnings = load_students(path)
        self.assertEqual(students[0].maths, 100)
        self.assertEqual(students[0].science, 0)
        self.assertEqual(len(warnings), 2)

    def test_negative_hours_rejected(self):
        path = self._write([dict(
            student_id="S4", name="W", gender="male", study_hours=-3,
            attendance=70, maths=70, science=70, english=70, computer=70,
        )])
        students, warnings = load_students(path)
        self.assertEqual(students, [])
        self.assertIn("negative", warnings[0])


class TestAggregations(unittest.TestCase):
    students = [
        make(student_id="S1", study_hours=2, maths=100, science=100, english=100, computer=100),
        make(student_id="S2", study_hours=8, maths=40, science=40, english=40, computer=40),
        make(student_id="S3", study_hours=5, maths=70, science=70, english=70, computer=70),
    ]

    def test_topper(self):
        self.assertEqual(topper(self.students).student_id, "S1")
        self.assertIsNone(topper([]), "empty cohort has no topper")

    def test_subject_summary_covers_every_subject(self):
        summary = subject_summary(self.students)
        self.assertEqual(set(summary), {"maths", "science", "english", "computer"})
        self.assertEqual(summary["maths"]["max"], 100)

    def test_grade_distribution_is_ordered(self):
        distribution = grade_distribution(self.students)
        self.assertEqual(list(distribution)[0], "A+")

    def test_correlations(self):
        result = correlations(self.students)
        # Study hours fall as marks fall here, so the correlation is negative.
        self.assertLess(result["study_hours_vs_average"], 0)

    def test_gender_breakdown(self):
        groups = gender_breakdown(self.students)
        self.assertIn("female", groups)
        self.assertEqual(groups["female"]["count"], 3)

    def test_report_contains_key_sections(self):
        text = report(self.students, ["line 9: test warning"])
        self.assertIn("STUDENT PERFORMANCE ANALYSIS", text)
        self.assertIn("Grade distribution", text)
        self.assertIn("test warning", text)


if __name__ == "__main__":
    unittest.main()
