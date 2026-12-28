import math
import tempfile
import unittest
from pathlib import Path
from app import app, model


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
        state = self.post('medicine',revision=0,name='Example',time='09:00').json['state']
        key = state['medicines'][0]['id']
        for i,status in enumerate(['Taken','Skipped']):
            state = self.post('dose',revision=i+1,id=key,day='2026-12-21',status=status).json['state']
        self.assertEqual(len(state['doses']),1)
        self.post('consent',revision=3,enabled=True,contact='Sam')
        state = self.post('consent',revision=4,enabled=False).json['state']
        self.assertEqual(state['contact'],'')
