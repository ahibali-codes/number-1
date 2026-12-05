"""
Student performance analysis — a data analysis project.

Deliberately standard-library only (`csv`, `statistics`, `dataclasses`) so the
project runs anywhere with no install step, while still demonstrating the full
analysis pipeline: load -> clean -> summarise -> group -> correlate -> report.

Run:  python3 analyze.py
"""

from __future__ import annotations

import csv
import statistics
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

DATA_PATH = Path(__file__).parent / "data" / "students.csv"

SUBJECTS = ("maths", "science", "english", "computer")


@dataclass(frozen=True)
class Student:
    """One cleaned row of the dataset."""

    student_id: str
    name: str
    gender: str
    study_hours: float
    attendance: float
    maths: int
    science: int
    english: int
    computer: int

    @property
    def total(self) -> int:
        return self.maths + self.science + self.english + self.computer

    @property
    def average(self) -> float:
        return self.total / len(SUBJECTS)

    @property
    def grade(self) -> str:
        """Letter grade from the average, using a 10-point banding."""
        score = self.average
        if score >= 90:
            return "A+"
        if score >= 80:
            return "A"
        if score >= 70:
            return "B"
        if score >= 60:
            return "C"
        if score >= 50:
            return "D"
        return "F"


def load_students(path: Path = DATA_PATH) -> tuple[list[Student], list[str]]:
    """Load and clean the CSV, returning (students, warnings).

    Cleaning rules, applied per row:
      * blank or unparseable numeric fields -> row skipped, warning recorded
      * marks outside 0..100          -> clamped to the boundary
      * study_hours / attendance < 0  -> row skipped
    """
    students: list[Student] = []
    warnings: list[str] = []

    with path.open(newline="", encoding="utf-8") as handle:
        for line_number, row in enumerate(csv.DictReader(handle), start=2):
            student_id = (row.get("student_id") or "").strip()
            if not student_id:
                warnings.append(f"line {line_number}: missing student_id, skipped")
                continue

            try:
                marks = {subject: int(row[subject]) for subject in SUBJECTS}
                study_hours = float(row["study_hours"])
                attendance = float(row["attendance"])
            except (KeyError, TypeError, ValueError) as error:
                warnings.append(f"line {line_number}: unparseable value ({error}), skipped")
                continue

            if study_hours < 0 or attendance < 0:
                warnings.append(f"line {line_number}: negative hours/attendance, skipped")
                continue

            clamped = {}
            for subject, mark in marks.items():
                if mark < 0 or mark > 100:
                    warnings.append(
                        f"line {line_number}: {subject}={mark} out of range, clamped"
                    )
                    clamped[subject] = min(100, max(0, mark))
                else:
                    clamped[subject] = mark

            students.append(
                Student(
                    student_id=student_id,
                    name=(row.get("name") or "Unknown").strip(),
                    gender=(row.get("gender") or "unspecified").strip().lower(),
                    study_hours=study_hours,
                    attendance=attendance,
                    **clamped,
                )
            )

    return students, warnings


def describe(values: Iterable[float]) -> dict[str, float]:
    """Summary statistics for a numeric series."""
    numbers = list(values)
    if not numbers:
        return {"count": 0, "mean": 0.0, "median": 0.0, "stdev": 0.0, "min": 0.0, "max": 0.0}
    return {
        "count": len(numbers),
        "mean": round(statistics.fmean(numbers), 2),
        "median": round(statistics.median(numbers), 2),
        # Single-value series have no spread; report 0 rather than raising.
        "stdev": round(statistics.stdev(numbers), 2) if len(numbers) > 1 else 0.0,
        "min": min(numbers),
        "max": max(numbers),
    }


def subject_summary(students: list[Student]) -> dict[str, dict[str, float]]:
    """Per-subject statistics across all students."""
    return {subject: describe(getattr(s, subject) for s in students) for subject in SUBJECTS}


def grade_distribution(students: list[Student]) -> dict[str, int]:
    """Count students in each grade band, highest band first."""
    counts: dict[str, int] = {}
    for student in students:
        counts[student.grade] = counts.get(student.grade, 0) + 1
    order = {grade: index for index, grade in enumerate(["A+", "A", "B", "C", "D", "F"])}
    return dict(sorted(counts.items(), key=lambda item: order[item[0]]))


def topper(students: list[Student]) -> Student | None:
    """The student with the highest total, or None for an empty cohort."""
    if not students:
        return None
    return max(students, key=lambda s: (s.total, s.student_id))


def pearson(xs: Iterable[float], ys: Iterable[float]) -> float | None:
    """Pearson correlation coefficient, or None if undefined.

    Returns None when either series has zero variance, since the coefficient is
    then mathematically undefined rather than zero.

    >>> round(pearson([1, 2, 3], [2, 4, 6]), 4)
    1.0
    """
    x = list(xs)
    y = list(ys)
    if len(x) != len(y) or len(x) < 2:
        return None
    mean_x, mean_y = statistics.fmean(x), statistics.fmean(y)
    dx = [value - mean_x for value in x]
    dy = [value - mean_y for value in y]
    denominator = (sum(v * v for v in dx) * sum(v * v for v in dy)) ** 0.5
    if denominator == 0:
        return None
    return round(sum(a * b for a, b in zip(dx, dy)) / denominator, 4)


def correlations(students: list[Student]) -> dict[str, float | None]:
    """Correlation of study hours and attendance against the average score."""
    averages = [s.average for s in students]
    return {
        "study_hours_vs_average": pearson([s.study_hours for s in students], averages),
        "attendance_vs_average": pearson([s.attendance for s in students], averages),
    }


def gender_breakdown(students: list[Student]) -> dict[str, dict[str, float]]:
    """Average score per gender group."""
    groups: dict[str, list[float]] = {}
    for student in students:
        groups.setdefault(student.gender, []).append(student.average)
    return {
        group: {"count": len(scores), "mean": round(statistics.fmean(scores), 2)}
        for group, scores in sorted(groups.items())
    }


def report(students: list[Student], warnings: list[str]) -> str:
    """Render the full analysis as readable text."""
    lines: list[str] = []
    add = lines.append

    add("=" * 62)
    add("STUDENT PERFORMANCE ANALYSIS")
    add("=" * 62)
    add(f"Rows analysed: {len(students)}")
    if warnings:
        add(f"Rows with warnings: {len(warnings)}")
    add("")

    add("-- Overall average score --")
    overall = describe(s.average for s in students)
    for key, value in overall.items():
        add(f"  {key:8}: {value}")
    add("")

    add("-- Per subject --")
    add(f"  {'subject':10} {'mean':>7} {'median':>7} {'stdev':>7} {'min':>5} {'max':>5}")
    for subject, stats in subject_summary(students).items():
        add(
            f"  {subject:10} {stats['mean']:>7} {stats['median']:>7} "
            f"{stats['stdev']:>7} {stats['min']:>5.0f} {stats['max']:>5.0f}"
        )
    add("")

    add("-- Grade distribution --")
    for grade, count in grade_distribution(students).items():
        bar = "#" * count
        add(f"  {grade:2} {count:>3} {bar}")
    add("")

    top = topper(students)
    if top:
        add(f"-- Topper --\n  {top.name} ({top.student_id}) — total {top.total}, average {top.average:.2f}")
        add("")

    add("-- Correlations with average score --")
    for name, value in correlations(students).items():
        shown = "undefined" if value is None else f"{value:+.4f}"
        add(f"  {name:28}: {shown}")
    add("")

    add("-- By gender --")
    for group, values in gender_breakdown(students).items():
        add(f"  {group:12} n={values['count']:<3} mean={values['mean']}")
    add("")

    if warnings:
        add("-- Data quality warnings --")
        for warning in warnings:
            add(f"  ! {warning}")

    return "\n".join(lines)


def main() -> int:
    students, warnings = load_students()
    print(report(students, warnings))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
