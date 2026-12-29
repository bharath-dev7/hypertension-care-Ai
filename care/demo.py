"""Fictional records for a separate, disposable walkthrough."""
from datetime import datetime, timedelta

from medication import record_dose


def demo_state(now, assess):
    state = dict(readings=[], medicines=[], doses={}, history=[], consent=False, contact='')
    # One reading per calendar day. Use the actual model for both assessments.
    readings = [(134, 84), (127, 79), (130, 83), (121, 76), (128, 82), (119, 74), (123, 78),
                (128, 81), (132, 83), (124, 78), (129, 82), (117, 73), (126, 80), (122, 78)]
    for index, (sys, dia) in enumerate(readings):
        stamp = now - timedelta(days=len(readings) - index - 1)
        when = min(now, stamp.replace(hour=8, minute=15))
        state['readings'].insert(0, dict(id=f'sample{index}', sys=sys, dia=dia,
                                         when=when.isoformat(timespec='minutes')))
    for days, pulse in [(6, 81), (0, 73)]:
        stamp = now - timedelta(days=days)
        profile = dict(age=49, male=0, currentSmoker=0, diabetes=0, BMI=24.7, heartRate=pulse,
                       when=stamp.isoformat(timespec='minutes'))
        state['history'].insert(0, assess(profile))

    for key, name, clock in [('am', 'Morning sample', '08:00'), ('pm', 'Evening sample', '20:00')]:
        start = (now.date() - timedelta(days=6)).isoformat()
        state['medicines'].append(dict(id=key, name=name, time=clock, start=start))
        for days in range(6, -1, -1):
            day = (now.date() - timedelta(days=days)).isoformat()
            scheduled = datetime.fromisoformat(day + 'T' + clock)
            actual = scheduled + timedelta(minutes=5 + days)
            if actual > now or (days == 0 and key == 'pm'):
                continue
            status = 'Missed' if (days, key) == (3, 'pm') else 'Taken'
            record_dose(state, dict(id=key, status=status, day=day,
                                    takenAt=actual.isoformat(timespec='minutes')), now)
    return state
