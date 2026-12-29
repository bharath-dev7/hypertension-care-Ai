import json
import math
import sqlite3
from contextlib import closing
import tempfile
import unittest
from pathlib import Path
from app import app, model
from datetime import datetime
from medication import adherence, record_dose, stop_schedule


class Monitoring(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        app.config.update(TESTING=True, DATABASE=Path(tmp.name)/'test.sqlite')
        self.client = app.test_client()
        self.post('register', name='ava', password='test1234')

    def post(self, action, **data):
        return self.client.post('/api', json=dict(action=action, **data), headers={'X-Care':'1'})

    def test_readings(self):
        row = dict(sys=122, dia=79, when='2026-12-21T09:00', revision=0)
        self.assertEqual(self.post('reading', **row).status_code,200)
        self.assertEqual(self.post('reading', **row).status_code,409)
        self.post('register', name='bob', password='test1234')
        self.assertEqual(self.client.get('/api').json['state']['readings'],[])
        self.post('login', name='ava', password='test1234')
        self.assertEqual(len(self.client.get('/api').json['state']['readings']),1)

    def test_stale_tab_cannot_save_to_another_account(self):
        row = dict(sys=122, dia=78, when='2026-12-22T12:00', revision=0, expectedUser='ava')
        self.post('logout')
        response = self.post('reading', **row)
        self.assertEqual(response.status_code, 401)
        self.assertTrue(response.json['sessionExpired'])
        self.post('register', name='bob', password='test1234')
        self.assertEqual(self.post('reading', **row).status_code, 401)
        self.assertEqual(self.client.get('/api').json['state']['readings'], [])

    def test_unknown_reading_id(self):
        response = self.post('reading', sys=122, dia=78, when='2026-12-22T12:00', id='unknown', revision=0)
        self.assertEqual(response.status_code, 400)

    def test_assessment(self):
        fields = dict(age=45, male=0, diabetes=0, currentSmoker=0, BMI=23, heartRate=73, when='today')
        result = self.post('assess',revision=0,**fields).json['state']['history'][0]
        p = result['score']
        self.assertAlmostEqual(math.log(p/(1-p)),model['intercept']+sum(result['impacts'].values()))
        fields['age']=100
        self.assertEqual(self.post('assess',revision=1,**fields).status_code,400)

    def test_schedule_and_consent(self):
        today = datetime.now().date().isoformat()
        state = self.post('medicine',revision=0,name='Example',time='09:00',start=today).json['state']
        key = state['medicines'][0]['id']
        for i,status in enumerate(['Taken','Skipped']):
            state = self.post('dose',revision=i+1,id=key,day=today,status=status).json['state']
        self.assertEqual(len(state['doses']),1)
        self.post('consent',revision=3,enabled=True,contact='Sam')
        state = self.post('consent',revision=4,enabled=False).json['state']
        self.assertEqual(state['contact'],'')

    def test_research_workflow(self):
        scenario = dict(target=120, variation=20, prescribed=4, taken=3, delay=15, window=60)
        self.assertEqual(self.post('simulate', **scenario).status_code,400)
        for revision, hour in enumerate(['08','10']):
            self.post('reading',revision=revision,sys=200,dia=90,when='2026-12-21T'+hour+':00')
        response = self.post('assess', revision=2, age=60, male=1, currentSmoker=1,
                             diabetes=1, BMI=37, heartRate=90, when='today')
        result = response.json['state']['history'][0]['research']
        self.assertAlmostEqual(result['reference'] + sum(result['impacts'].values()),result['score'])
        self.assertTrue(0 <= result['consistency'] <= 1)
        scenario['target'] = 80
        report = self.post('simulate',**scenario).json
        self.assertAlmostEqual(report['trend'],1.25)
        self.assertAlmostEqual(report['adherence'],.5625)
        self.assertFalse(report['family'])
        self.post('consent',revision=3,enabled=True,contact='Sam')
        self.assertEqual(self.post('simulate', revision=3, **scenario).status_code, 409)
        self.assertTrue(self.post('simulate',**scenario).json['family'])
        self.post('consent',revision=4,enabled=False)
        self.assertFalse(self.post('simulate',**scenario).json['family'])
        scenario['window']=0
        self.assertEqual(self.post('simulate',**scenario).status_code,400)

    def test_schedule_denominator_and_correction(self):
        now = datetime(2026, 12, 20, 9, 30)
        state = dict(medicines=[dict(id='a', name='Sample', time='09:00', start='2026-12-18')], doses={})
        dose = dict(id='a', day='2026-12-20', status='Taken', takenAt='2026-12-20T09:15')
        record_dose(state, dose, now)
        report = adherence(state, now)
        self.assertEqual((report['taken'],report['prescribed'],report['delay'],report['unlogged']), (1,3,15,2))
        record_dose(state, dict(dose,status='Skipped'), now)
        self.assertEqual(adherence(state, now)['taken'],0)
        with self.assertRaises(ValueError):
            record_dose(state, dict(dose,takenAt='2026-12-20T09:31'), now)
        stop_schedule(state, 'a', now)
        self.assertEqual(adherence(state, datetime(2026,12,21,10))['prescribed'],3)

    def test_legacy_schedule_start_saved_once(self):
        account = self.client.get('/api').json
        account['state']['medicines'].append(dict(id='a', name='Sample', time='08:00'))
        with closing(sqlite3.connect(app.config['DATABASE'])) as db, db:
            db.execute("UPDATE users SET state=? WHERE name='ava'", (json.dumps(account['state']),))
        upgraded = self.client.get('/api').json
        self.assertEqual(upgraded['revision'], 1)
        self.assertEqual(upgraded['state']['medicines'][0]['start'], datetime.now().date().isoformat())
        self.assertEqual(self.client.get('/api').json['revision'], 1)

    def test_demo_isolation_and_logged_simulation(self):
        self.assertEqual(self.post('demo').status_code,409)
        self.post('logout')
        demo = self.post('demo').json
        self.assertTrue(demo['demo'])
        self.assertGreater(demo['evaluation']['testSize'], 0)
        self.assertEqual(len(demo['state']['readings']),14)
        log = demo['adherence']
        report = self.post('simulate', source='log', target=120, variation=20, window=60,
                           prescribed=1, taken=0, delay=60).json
        expected = log['taken'] / log['prescribed'] * (1 - log['delay'] / 60)
        self.assertAlmostEqual(report['adherence'], expected)
        self.assertFalse(report['family'])
        self.post('logout')
        account = self.post('login',name='ava',password='test1234').json
        self.assertFalse(account['demo'])
        self.assertEqual(account['state']['history'],[])
