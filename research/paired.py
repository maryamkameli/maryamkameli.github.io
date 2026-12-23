"""Paired participant bootstrap for one target distance or the pooled trials.

python paired.py participant_means.csv
Supply a numeric CSV with a header, one row per participant, and the columns
full_color,sketch,teleport (mean unsigned angle in degrees, in that order).
The public results table contains aggregates, not participant-level inputs.
"""
import sys
import numpy as np


def paired(scores, seed=2026):
    if scores.ndim != 2 or scores.shape[1] != 3 or len(scores) < 2:
        raise ValueError("Supply at least two rows with three columns")
    if not np.isfinite(scores).all():
        raise ValueError("Use complete paired means")
    values = np.column_stack((scores, scores[:, 1] - scores[:, 2]))
    ids = np.random.default_rng(seed).integers(0, len(scores), (10000, len(scores)))
    bounds = np.percentile(values[ids].mean(axis=1), [2.5, 97.5], axis=0)
    return np.vstack([values.mean(axis=0), bounds]).T


if __name__ == "__main__":
    rows = np.loadtxt(sys.argv[1], delimiter=",", skiprows=1, ndmin=2)
    print("method,mean_deg,ci_low_deg,ci_high_deg")
    for label, stats in zip(["Full color", "Sketch", "Teleport", "Sketch minus teleport"], paired(rows)):
        print(label, *stats.round(3), sep=",")
