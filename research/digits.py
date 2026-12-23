"""Reproduce maryamkameli.github.io/confidence.html with Python 3.12.

python -m pip install numpy==2.2.5 scipy==1.15.2 scikit-learn==1.6.1
python digits.py

Input: scikit-learn's copy of the UCI optical handwritten digits test set.
Alpaydin & Kaynak (1998), https://doi.org/10.24432/C50P49
CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
The demo rescales and perturbs the inputs, then displays selected examples.
"""
import csv
import json
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold


def fixed_cutoff(x, y, images, scales, split):
    """Select a cutoff on clean validation images only. Keep test folds unseen."""
    held = [test for _, test in split.split(x, y)]
    rows = []
    for i, test in enumerate(held):
        validation = held[(i+1) % 5]
        train = np.concatenate([held[(i+j) % 5] for j in (2, 3, 4)])
        assert len(np.unique(np.concatenate([train, validation, test]))) == len(y)
        model = LogisticRegression(C=1, solver="lbfgs", max_iter=2000, tol=1e-8)
        model.fit(csr_matrix(x[train]), y[train])
        # Reject the least confident fifth of the clean validation fold.
        score = model.predict_proba(csr_matrix(x[validation])).max(axis=1)
        k = round(len(score)*.8)
        cutoff = np.sort(score)[-k]
        for sigma, pixels in zip(scales, images):
            p = model.predict_proba(csr_matrix(pixels[test]))
            keep = p.max(axis=1) >= cutoff
            errors = np.sum((p.argmax(axis=1) != y[test]) & keep)
            rows.append([i+1, sigma, len(train), len(validation), round(float(cutoff), 9),
                         len(test), int(keep.sum()), int(errors)])
    with open("fixed-cutoff.csv", "w", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(["fold", "sigma", "train", "validation", "cutoff", "test", "kept", "errors"])
        writer.writerows(rows)
    for sigma in scales:
        totals = np.sum([r[-3:] for r in rows if r[1] == sigma], axis=0)
        n, kept, errors = totals
        print(sigma, 'fixed threshold', kept, 'of', n, 'errors', errors,
              'coverage %.2f%% risk %.2f%%' % (100*kept/n, 100*errors/kept))


def experiment():
    x, y = load_digits(return_X_y=True)
    x /= 16.0
    noise = np.random.default_rng(2026).standard_normal(x.shape)
    scales = (0.0, 0.2, 0.4, 0.6)
    images = [np.clip(x + sigma * noise, 0, 1) for sigma in scales]
    prob = np.zeros((len(scales), len(y), 10))
    split = StratifiedKFold(n_splits=5, shuffle=True, random_state=2026)
    fixed_cutoff(x, y, images, scales, split)
    for train, test in split.split(x, y):
        model = LogisticRegression(C=1, solver="lbfgs", max_iter=2000, tol=1e-8)
        model.fit(csr_matrix(x[train]), y[train])
        assert np.isfinite(model.coef_).all()
        for j, pixels in enumerate(images):
            prob[j, test] = model.predict_proba(csr_matrix(pixels[test]))
    assert np.isfinite(prob).all() and np.allclose(prob.sum(axis=2), 1)
    result, rows = [], []
    for sigma, pixels, p in zip(scales, images, prob):
        prediction = p.argmax(axis=1)
        miss = prediction != y
        sorted_p = np.sort(p, axis=1)
        best = sorted_p[:, -1]
        scores = {
            "Probability": best,
            "Margin": best - sorted_p[:, -2],
            "Negative entropy": (p * np.log(p)).sum(axis=1),
        }
        series = []
        for name, score in scores.items():
            order = np.argsort(-score, kind="stable")
            count = np.cumsum(miss[order])
            risk = count / np.arange(1, len(y)+1)
            # Nearest whole image, rounded up at a half.
            keep = np.floor(len(y)*np.arange(1, 101)/100 + .5).astype(int)
            at = (100 * risk[keep-1]).round(5).tolist()
            series.append(dict(name=name, curve=at, aurc=round(float(risk.mean()), 6),
                               errors=count[keep-1].tolist()))
            for k in keep:
                rows.append([sigma, name, k, round(k/len(y), 6), count[k-1],
                             round(float(risk[k-1]), 6), round(float(risk.mean()), 6)])
        # For each condition, show the twelve most confident errors, not a random sample.
        examples = []
        ids = np.flatnonzero(miss)
        for i in ids[np.argsort(-best[ids],kind="stable")[:12]]:
            examples.append(dict(index=int(i), label=int(y[i]), prediction=int(prediction[i]),
                                 confidence=round(float(best[i]), 7),
                                 clean=(x[i]*255).round().astype(int).tolist(),
                                 noisy=(pixels[i]*255).round().astype(int).tolist()))
        result.append(dict(sigma=sigma, series=series, examples=examples))
        print(sigma, 'errors', miss.sum(), 'AURC', [s['aurc'] for s in series],
              'risk at 80%', [s['curve'][79] for s in series])
    with open('coverage.csv', 'w', newline='') as handle:
        w = csv.writer(handle, lineterminator='\n')
        w.writerow(['sigma','score','kept','coverage','errors','risk','aurc'])
        w.writerows(rows)
    Path('digits.js').write_text('const digitRuns = ' + json.dumps(result, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    experiment()
