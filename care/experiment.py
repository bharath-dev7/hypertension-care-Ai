"""Research-only, portable model bundle. Train using python experiment.py <csv>."""
import csv
import json
from math import comb
from pathlib import Path
import sys
import numpy as np
from model import FIELDS, ROOT, fit

MASKS = np.array([[bool(i & (1 << j)) for j in range(len(FIELDS))]
                  for i in range(1 << len(FIELDS))])


def probability(member, x):
    linear = 1 / (1 + np.exp(-(x @ member['coef'] + member['bias'])))
    def walk(tree, booster=False):
        if isinstance(tree, (float, int)):
            return tree
        column, cut, left, right = tree
        values = x[:, column].astype(np.float32).astype(float)
        threshold = float(np.float32(cut)) if booster else cut
        return np.where(values < threshold, walk(left,booster), walk(right,booster))
    forest = np.mean([walk(tree) for tree in member['forest']], axis=0)
    boosted = 1 / (1 + np.exp(-sum(walk(tree,True) for tree in member['boost'])))
    return np.column_stack([linear, forest, boosted])


def train(source):
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.metrics import roc_auc_score, brier_score_loss
    from xgboost import XGBClassifier
    with open(source, encoding='utf-8-sig') as stream:
        keys = FIELDS + ['Risk']
        rows = {tuple(float(r[k]) for k in keys) for r in csv.DictReader(stream)
                if all(r[k] not in ('', 'NA') for k in keys)}
    data = np.array(sorted(rows))
    x, y = data[:, :-1], data[:, -1]
    profiles, groups = np.unique(x, axis=0, return_inverse=True)
    partition = np.random.default_rng(42).random(len(profiles))[groups]
    train_mask, val, test = partition < .65, (partition >= .65) & (partition < .8), partition >= .8
    xt, yt = x[train_mask], y[train_mask]
    reference = xt.mean(0)
    def build(a, b, seed):
        center, spread, beta = fit(a, b)
        coef = beta[1:]/spread
        forest = RandomForestClassifier(n_estimators=5, max_depth=2, random_state=seed).fit(a,b)
        boost = XGBClassifier(n_estimators=5,max_depth=2,base_score=.5,learning_rate=.25,n_jobs=1,random_state=seed).fit(a,b)
        def rf(t, i):
            if t.children_left[i] < 0:
                return float(t.value[i,0,1]/t.value[i,0].sum())
            return [int(t.feature[i]),float(np.nextafter(t.threshold[i],np.inf)),
                    rf(t,t.children_left[i]),rf(t,t.children_right[i])]
        def boosted(node):
            if 'leaf' in node:
                return node['leaf']
            left,right = node['children']
            return [int(node['split'][1:]),node['split_condition'],boosted(left),boosted(right)]
        model = dict(coef=coef.tolist(),bias=float(beta[0]-center@coef),
                     forest=[rf(e.tree_,0) for e in forest.estimators_],
                     boost=[boosted(json.loads(t)) for t in boost.get_booster().get_dump(dump_format='json')])
        check = probability(model,x[val])
        assert np.allclose(check[:,1],forest.predict_proba(x[val])[:,1],atol=1e-5)
        assert np.allclose(check[:,2],boost.predict_proba(x[val])[:,1],atol=1e-5)
        return model
    base = build(xt,yt,42)
    reliability = 1/np.maximum(np.mean((probability(base,x[val])-y[val,None])**2,axis=0),1e-8)
    weights = reliability/reliability.sum()
    rng = np.random.default_rng(31)
    replicas = []
    for seed in range(30):
        idx = rng.integers(len(xt), size=len(xt))
        replicas.append(build(xt[idx],yt[idx],seed))
    predictions = probability(base,x[test])
    metrics = {name:{'auc':float(roc_auc_score(y[test],p)), 'brier':float(brier_score_loss(y[test],p))}
               for name,p in zip(['logistic','forest','boost','ensemble'],[*predictions.T,predictions@weights])}
    bundle = dict(base=base,replicas=replicas,reference=reference.tolist(),weights=weights.tolist(),
                  split=[int(m.sum()) for m in (train_mask,val,test)],metrics=metrics)
    (ROOT/'ensemble.json').write_text(json.dumps(bundle,separators=(',',':')))
    print(bundle['split'],metrics)


def explain(bundle, values):
    x = np.array([float(values[k]) for k in FIELDS])
    samples = np.where(MASKS,x,bundle['reference'])
    def contributions(member):
        p = probability(member,samples) @ bundle['weights']
        phi = []
        for j in range(len(x)):
            idx = np.flatnonzero(~MASKS[:,j])
            factors = [1/(len(x)*comb(len(x)-1,int(MASKS[i].sum()))) for i in idx]
            phi.append(float(np.dot(factors,p[idx | (1<<j)]-p[idx])))
        return float(p[-1]),float(p[0]),phi
    score,base,phi = contributions(bundle['base'])
    boot = [contributions(m)[2] for m in bundle['replicas']]
    # Probability differences are bounded in [-1,1], hence variance <= 1.
    consistency = float(1-np.var(boot,axis=0).mean())
    return dict(score=score, reference=base, impacts=dict(zip(FIELDS,phi)), consistency=consistency,
                cres=.6*score+.4*consistency)


if __name__=='__main__':
    train(sys.argv[1])
