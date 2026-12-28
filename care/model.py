"""Train a repeatable baseline. No patient rows are stored in the artifact."""
import csv
import json
import sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent
FIELDS = ['age', 'male', 'currentSmoker', 'diabetes', 'BMI', 'heartRate']


def fit(x, y):
    center, spread = x.mean(0), x.std(0)
    design = np.column_stack([np.ones(len(x)), (x-center)/spread])
    beta = np.zeros(design.shape[1])
    for _ in range(15):
        p = 1/(1+np.exp(-design@beta))
        hessian = design.T @ (design*(p*(1-p))[:, None])
        beta += np.linalg.solve(hessian, design.T@(y-p))
    return center, spread, beta


def train(path):
    with open(path, encoding='utf-8-sig') as source:
        rows = list(csv.DictReader(source))
    keys = FIELDS + ['Risk']
    complete = [tuple(float(r[k]) for k in keys) for r in rows
                if all(r[k] not in ('', 'NA') for k in keys)]
    data = np.array(sorted(set(complete)))
    x, y = data[:, :-1], data[:, -1]
    assert np.isfinite(data).all() and set(y) == {0, 1}
    # Keep identical predictor profiles together across partitions.
    profiles, groups = np.unique(x, axis=0, return_inverse=True)
    mask = np.random.default_rng(42).random(len(profiles))[groups] < .8
    center, spread, beta = fit(x[mask], y[mask])
    scores = (x[~mask]-center) @ (beta[1:]/spread) + beta[0]
    p = 1/(1+np.exp(-scores))
    actual = y[~mask]
    pairs = scores[actual==1, None] - scores[actual==0]
    metrics = dict(rows=len(rows), complete=len(complete), train=int(mask.sum()),
                   test=len(actual), auc=round(float((pairs>0).mean()+.5*(pairs==0).mean()), 4),
                   brier=round(float(((p-actual)**2).mean()), 4),
                   baseline_brier=round(float(((y[mask].mean()-actual)**2).mean()), 4))
    print(metrics)
    artifact = dict(fields=FIELDS, center=center.tolist(), weights=(beta[1:]/spread).tolist(),
                    intercept=float(beta[0]), bounds=np.stack([x.min(0),x.max(0)],1).tolist(),
                    metrics=metrics, version='linear-v1')
    (ROOT/'baseline.json').write_text(json.dumps(artifact, indent=2), encoding='utf8')


def predict(model, values):
    # Exact interventional SHAP for linear log odds with training means as reference.
    impacts = {}
    for key, mean, weight, bounds in zip(model['fields'], model['center'], model['weights'], model['bounds']):
        value = float(values[key])
        if not bounds[0] <= value <= bounds[1] or (key in FIELDS[1:4] and value not in (0, 1)):
            raise ValueError(key)
        impacts[key] = (value-mean)*weight
    logit = model['intercept'] + sum(impacts.values())
    return dict(score=float(1/(1+np.exp(-logit))), impacts=impacts, version=model['version'])


if __name__ == '__main__':
    train(sys.argv[1] if len(sys.argv)>1 else ROOT.parent/'dataset'/'Hypertension-risk-model-main.csv')
