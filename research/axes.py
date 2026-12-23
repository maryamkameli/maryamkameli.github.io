"""Compare camera-to-world axes in two GaussianAvatars cameras.json exports.

python axes.py before.json after.json
Both lists need unique frame_camera names (img_name) and rotation matrices
expressed in a common world orientation. Translations do not affect an axis.
Only aggregate numbers and sequential view labels are printed.
"""
import json
import sys
from pathlib import Path
import numpy as np


def axes(path):
    result = {}
    for row in json.loads(Path(path).read_text()):
        key = row["img_name"]
        if key in result:
            raise ValueError("Duplicate view")
        matrix = np.asarray(row["rotation"], dtype=float)
        if matrix.shape != (3, 3) or not np.allclose(matrix.T @ matrix, np.eye(3), atol=1e-5):
            raise ValueError("Expected an orthonormal 3 by 3 rotation matrix")
        result[key] = matrix[:, 2]
    return result


def compare(before, after):
    keys = sorted(before.keys() & after.keys())
    if not keys:
        raise ValueError("No shared views")
    dots = np.sum(np.stack([before[k]*after[k] for k in keys]), axis=1)
    turns = np.degrees(np.arccos(np.clip(dots, -1, 1)))
    print(len(keys), "matched pairs. Quartiles (degrees):", np.percentile(turns, [25, 50, 75]).round(2))
    labels = np.array([k.split("_")[1] for k in keys])
    print("view,frames,min_degrees,median_degrees,max_degrees")
    for i, camera in enumerate(sorted({k.split("_")[1] for k in before}), 1):
        series = turns[labels == camera]
        if series.size:
            print(i, len(series), *np.percentile(series, [0, 50, 100]).round(2), sep=",")


if __name__ == "__main__":
    compare(*map(axes, sys.argv[1:]))
