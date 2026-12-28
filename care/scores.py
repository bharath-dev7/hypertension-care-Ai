"""Paper equations 5–9 for a fictional scenario."""
from math import exp, isfinite
from statistics import pstdev


def calculate(cres, readings, params, consent):
    def number(key, low, high):
        value = float(params[key])
        if not isfinite(value) or not low <= value <= high:
            raise ValueError(key)
        return value
    prescribed = number('prescribed',1,1000)
    taken = number('taken',0,prescribed)
    if not prescribed.is_integer() or not taken.is_integer() or len(readings)<2:
        raise ValueError('At least two readings and whole dose counts required')
    target = number('target',1,400)
    scale = number('variation',.01,400)
    window = number('window',1,1440)
    delay = number('delay',0,window)
    systolic = [r['sys'] for r in readings[:7]]
    trend = .5*systolic[0]/target + .5*pstdev(systolic)/scale
    adherence = (taken/prescribed)*(1-delay/window)
    hes = .4*cres + .35*trend + .25*adherence
    return dict(trend=trend,adherence=adherence,hes=hes,reminder=1/(1+exp(-8*(hes-.65))),
                family=bool(consent and hes>.75))
