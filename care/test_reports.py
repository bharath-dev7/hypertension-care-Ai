import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import app
from reports import extract_fields, LIMIT


class Reports(unittest.TestCase):
    def test_labelled_fields_only(self):
        fields = extract_fields("Sample Person\nAge: 47 years\nBP 128/82 mmHg\nPulse: 72 bpm\n"
                                "BMI: 25.3\nHeight: 170 cm\nWeight: 73 kg\nPhone: 123456789")
        self.assertEqual(fields, dict(age=47, sys=128, dia=82, heartRate=72, BMI=25.3,
                                      heightCm=170, weightKg=73))

    def test_reject_conflicts_and_uncertain_units(self):
        self.assertEqual(extract_fields("Age 33\nAge 48\nHeight 70 in\nWeight 170 lb\n"
                                        "BP 112/72\nBP 120/82\nPulse: 123 mg"), {})
        self.assertEqual(extract_fields("BP: 78/128\nBP: 12/8 kPa"), {})

    def test_scan_requires_session_and_does_not_save(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict(app.config, TESTING=True, DATABASE=Path(tmp)/'db.sqlite'):
                client = app.test_client()
                headers = {'X-Care':'1'}
                def scan(data):
                    return client.post('/api/report', data=data, headers=headers)
                self.assertEqual(scan(b'abc').status_code, 401)
                client.post('/api', headers=headers, json=dict(action='register', name='a', password='abcdefgh'))
                before = client.get('/api').json
                self.assertEqual(scan(b'abc').status_code, 415)
                self.assertEqual(scan(b'a'*(LIMIT+1)).status_code, 413)
                with patch('reports.scan', return_value=dict(sys=122, dia=78)):
                    response = scan(b'a'*20000)
                self.assertEqual(response.json['fields'], dict(sys=122, dia=78))
                self.assertEqual(response.headers['Cache-Control'], 'no-store')
                self.assertEqual(client.get('/api').json, before)
