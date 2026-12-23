"""Run after chb_data.py. Save only the across-child quartiles plotted on the EEG page."""
import csv
import numpy as np
from chb_models import DATA, LEADS, BANDS, cohort, plan, features

def contrasts():
    pairs = []
    for case in cohort():
        if plan(case):
            with np.load(DATA / (case + '.npz')) as z:
                x = features(z['eeg']).astype('float64')
            # Equal weight for every two-second epoch and channel within a clip.
            d = (x[:, 1] - x[:, 0]).reshape(len(LEADS), -1, len(BANDS))
            pairs.append(d.mean(axis=1) * (10 / np.log(10)))
    q = np.percentile(pairs, [25, 50, 75], axis=0)
    with open('eeg-bands.csv', 'w', newline='') as out:
        w = csv.writer(out, lineterminator='\n')
        w.writerow(['minutes','low_Hz','high_Hz_exclusive','pairs','Q1_dB','median_dB','Q3_dB'])
        for i, minutes in enumerate(LEADS):
            for j, band in enumerate(BANDS):
                w.writerow([minutes, *band, len(pairs), *np.round(q[:, i, j], 3)])

if __name__ == '__main__':
    contrasts()
