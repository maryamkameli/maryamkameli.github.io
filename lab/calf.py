"""Recreate Study 7 using Python 3.10+ and NumPy (tested with 2.3.5).

Run python3 calf.py [data_directory] in a new working folder. Missing files
are downloaded from PhysioNet (~427 MB). No authentication is required.
Outputs: calf.json, calf-records.csv and local-only stride measurements.

Contains information from Di Nardo, Morbidoni & Fioretti, PhysioNet sEMG
v1.0.1 (2024), https://physionet.org/content/semg/1.0.1/ (doi:10.13026/grdj-qx06).
The source database is available under the ODC Attribution License v1.0,
https://opendatacommons.org/licenses/by/1-0/ . This analysis is independent.
"""
import csv
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.request import urlopen
import numpy as np

BASE = 'https://physionet.org/files/semg/1.0.1/'
FS = 2000
WIDTHS = [20, 50, 100, 200]
MODES = ['end', 'center']


def read_file(folder, name, checksum=None):
    path = folder / name
    if not path.exists():
        with urlopen(BASE + name, timeout=120) as stream:
            data = stream.read()
        if checksum and hashlib.sha256(data).hexdigest() != checksum:
            raise ValueError(name + ' download failed verification')
        path.write_bytes(data)
    data = path.read_bytes()
    if checksum and hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(name + ' failed verification')
    return data


def physical(raw, rows, label, unit):
    matches = [i for i, row in enumerate(rows) if ' '.join(row[8:]) == label]
    if len(matches) != 1:
        raise ValueError('Ambiguous channel ' + label)
    i = matches[0]
    cal = re.fullmatch(r'([.0-9]+)\((-?\d+)\)/(.+)', rows[i][2])
    if not cal or cal[3] != unit:
        return None
    if unit == 'uV':
        # Twice the centered digital count is always integral, even if the
        # median lies between counts. This preserves exact ties in power.
        digital = raw[:, i].astype(np.int64)
        return digital * 2 - int(2*np.median(digital)), 2*float(cal[1])
    return (raw[:, i].astype(float) - int(cal[2])) / float(cal[1])


def records(folder):
    # Use the file names in the manifest, including S01 rather than S1.
    lines = read_file(folder, 'SHA256SUMS.txt').decode().splitlines()
    checks = {name: sha for sha, name in map(str.split, lines)}
    seen = {}
    files = sorted((s for s in checks if re.fullmatch(r'S\d+\.dat', s)),
                   key=lambda f: int(f[1:-4]))
    if len(files) != 31:
        raise ValueError('Expected the 31 files of release 1.0.1')
    for file in files:
        name = file[:-4]
        header = name + '.hea'
        lines = read_file(folder, header, checks[header]).decode().splitlines()
        data = read_file(folder, file, checks[file])
        h = lines[0].split()
        rows = [row.split() for row in lines[1:] if row and not row.startswith('#')]
        assert int(h[2]) == FS and all(row[1] == '16' for row in rows)
        raw = np.frombuffer(data, '<i2').reshape(int(h[3]), int(h[1]))
        if checks[file] in seen:
            print(name, 'identical data to', seen[checks[file]])
            continue
        seen[checks[file]] = name
        knee = physical(raw, rows, 'gonio RT KNEE', 'deg')
        emg = physical(raw, rows, 'semg RT LAT.G', 'uV')
        if knee is None or emg is None:
            print(name, 'inconsistent units')
            continue
        yield name, knee, *emg


def strides(knee):
    # Centered 40.5 ms moving average for cycle segmentation only.
    sm = np.convolve(knee, np.ones(81) / 81, mode='same')
    # Use the midpoint of each recording's 5th and 95th percentiles
    # to isolate the larger knee flexion peak in each swing.
    p5, p95 = np.percentile(sm, [5, 95])
    high = sm > (p5 + p95) / 2
    edges = np.flatnonzero(high[1:] != high[:-1]) + 1
    peaks = [a + np.argmax(sm[a:b]) for a, b in zip(edges, edges[1:])
             if high[a] and b-a >= 200 and a > 40 and b < len(knee)-40]
    # At least 200 ms of context on either side, also for plotting.
    return [(int(a), int(b)) for a, b in zip(peaks, peaks[1:])
            if 1400 <= b-a <= 3200 and a >= 400 and b+400 <= len(knee)]


def rms(signal, ms, mode):
    # 2 kHz, so a 20 ms interval contains 40 samples. RMS uses the
    # original signal on both sides of a cycle boundary, without padding.
    width = ms * 2
    total = np.r_[np.int64(0), np.cumsum(signal * signal)]
    value = np.sqrt((total[width:] - total[:-width]) / width)
    # For an even length, use the later of the two central samples.
    offset = width - 1 if mode == 'end' else width // 2
    result = np.full(len(signal), np.nan)
    result[offset:offset+len(value)] = value
    return result


def summarize(folder):
    result = dict(rate=FS, widths=WIDTHS, records=[], examples=[])
    raw_rows = []
    summary = []
    for name, knee, emg, scale in records(folder):
        cycles = strides(knee)
        assert cycles, name
        record = dict(id=name, n=len(cycles))
        times = {}
        for mode in MODES:
            for ms in WIDTHS:
                y = rms(emg, ms, mode)
                # First maximum in [a,b), independently for each estimator.
                times[mode, ms] = np.array([np.argmax(y[a:b]) for a,b in cycles]) / 2.
            record[mode] = []
            for ms in WIDTHS[1:]:
                shift = times[mode, ms] - times[mode, 20]
                q1, med, q3 = np.percentile(shift, [25, 50, 75]).tolist()
                record[mode].append([q1, med, q3])
                summary.append([name, len(cycles), mode, ms, q1, med, q3])
        result['records'].append(record)
        for j,(a,b) in enumerate(cycles):
            raw_rows.append([name,a,b]+[v[j] for v in times.values()])
        # Five middle eligible cycles of the first usable file in numeric order.
        # Store the EMG as min/max over 2 ms bins, with the precomputed RMS
        # sampled every 2 ms plus the exact peaks, and knee angle every 2 ms.
        if not result['examples']:
            for j in range(len(cycles)//2-2, len(cycles)//2+3):
                a,b = cycles[j]
                signal = emg[a:b] / scale
                starts = np.arange(0, len(signal), 4)
                example = dict(id=name, index=j+1, start=a, length=b-a,
                    lo=np.minimum.reduceat(signal, starts).round(1).tolist(),
                    hi=np.maximum.reduceat(signal, starts).round(1).tolist(),
                    knee=knee[a:b:4].round(2).tolist())
                for mode in MODES:
                    example[mode] = []
                    for ms in WIDTHS:
                        y = rms(emg,ms,mode)[a:b] / scale
                        pos = int(np.argmax(y))
                        example[mode].append(dict(t=pos/2, peak=round(float(y[pos]),3),
                            trace=y[::4].round(3).tolist()))
                result['examples'].append(example)
    Path('calf.json').write_text(json.dumps(result,separators=(',',':'),allow_nan=False)+'\n')
    with open('calf-records.csv','w',newline='') as fp:
        w = csv.writer(fp,lineterminator='\n')
        w.writerow(['record','cycles','timestamp','window_ms','q25_shift_vs_20_ms',
                    'median_shift_vs_20_ms','q75_shift_vs_20_ms'])
        w.writerows(summary)
    with open('cycle-peaks.csv','w',newline='') as fp:
        w = csv.writer(fp,lineterminator='\n')
        w.writerow(['record','start_sample','stop_sample_exclusive']+
                   [f'{mode}_{ms}_peak_time_ms' for mode,ms in times])
        w.writerows(raw_rows)
    print(len(result['records']), 'recordings,',len(raw_rows),'cycles')
    for mode in MODES:
        for i,ms in enumerate(WIDTHS[1:]):
            med = np.array([r[mode][i][1] for r in result['records']])
            print(mode,ms,'median and quartiles (ms)',np.percentile(med,[50,25,75]),
                  'range',med.min(),med.max())
    return result


if __name__ == '__main__':
    folder = Path(sys.argv[1] if len(sys.argv)>1 else 'semg-1.0.1')
    folder.mkdir(exist_ok=True,parents=True)
    summarize(folder)
