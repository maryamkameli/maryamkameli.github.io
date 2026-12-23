"""Reproduce the interactive example at maryamkameli.github.io/confidence.html.

Python 3. No packages or study data required. These are 20 illustrative
predictions, ordered by decreasing confidence. A zero means a correct answer.
A positive number is the penalty for a mistake in this example.
"""
from itertools import accumulate

COSTS = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0, 0, 0, 1, 0, 2, 0, 3, 0]


def curve(costs, weighted=False):
    """Return (coverage, risk) for each nonempty prefix."""
    losses = costs if weighted else [int(cost > 0) for cost in costs]
    return [(k / len(losses), total / k)
            for k, total in enumerate(accumulate(losses), 1)]


def aurc(points):
    """Average risk at each attainable coverage (equal increments)."""
    return sum(risk for _, risk in points) / len(points)


if __name__ == "__main__":
    for weighted in (False, True):
        points = curve(COSTS, weighted)
        print("Weighted" if weighted else "Unweighted")
        for coverage, risk in points:
            print(f"coverage {coverage:.0%}   risk {risk:.3f}")
        print(f"AURC {aurc(points):.3f}\n")
