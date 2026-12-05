# Data Analysis — Student Performance

A complete analysis pipeline in the standard library: load → clean → summarise →
group → correlate → report. No pandas required, so it runs anywhere.

## Run

```bash
python3 analyze.py
```

## Test

```bash
python3 -m unittest discover -s .    # 19 tests
```

## Pipeline

| Stage | Function | Notes |
| --- | --- | --- |
| Load + clean | `load_students` | skips unparseable rows, clamps out-of-range marks, records a warning per fix |
| Summary stats | `describe` | count, mean, median, stdev, min, max |
| Per subject | `subject_summary` | all four subjects |
| Grouping | `grade_distribution`, `gender_breakdown` | |
| Correlation | `pearson` | returns `None` when variance is zero, rather than a misleading 0 |
| Report | `report` | plain-text output |

## About the data

`data/students.csv` is a **synthetic dataset** (seeded, reproducible) of 27 rows,
including three deliberately dirty rows so the cleaning logic is visible in the
output:

- `study_hours` of `n/a` → row skipped
- blank `student_id` → row skipped
- marks of `105` and `-5` → clamped to `100` and `0`, both warned

Real dataset? Drop a CSV with the same columns at `data/students.csv`. The loader
takes a path argument, so tests never touch the real file.

## Sample correlation result

`study_hours_vs_average: +0.9021` — strong positive, which is expected by
construction of the synthetic data. On real data the number would be lower; that
is the point of having the correlation stage at all.
