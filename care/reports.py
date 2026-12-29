"""Read one report locally. Only unambiguous labelled numbers leave this module."""
import os
from pathlib import Path
import re
import subprocess
import threading

LIMIT = 8 * 1024 * 1024
scanner = threading.BoundedSemaphore(1)


class ScanError(Exception):
    def __init__(self, message, status=422):
        super().__init__(message)
        self.status = status


def extract_fields(text):
    matches = {}
    patterns = {
        'age': r'age\s*[:=-]?\s*(\d{1,3})(?:\s*(?:years?|yrs?|y))?',
        'heartRate': r'(?:pulse(?: rate)?|heart rate|hr)\s*[:=-]?\s*(\d{2,3})(?:\s*(?:bpm|beats/min|/min))?',
        'BMI': r'bmi\s*[:=-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?:\s*kg\s*/\s*m[²2])?',
        'heightCm': r'height\s*[:=-]?\s*(\d{2,3}(?:\.\d+)?)\s*cm',
        'weightKg': r'weight\s*[:=-]?\s*(\d{1,3}(?:\.\d+)?)\s*kg',
    }
    for line in text.splitlines():
        line = ' '.join(line.lower().split())
        bp = re.fullmatch(r'(?:blood pressure|b\.?p\.?)\s*[:=-]?\s*(\d{2,3})\s*/\s*(\d{2,3})(?:\s*mm\s*hg)?', line)
        if bp:
            matches.setdefault('bp', set()).add(tuple(map(int, bp.groups())))
        for key, pattern in patterns.items():
            match = re.fullmatch(pattern, line)
            if match:
                matches.setdefault(key, set()).add(float(match[1]))
    result = {k: next(iter(values)) for k, values in matches.items() if len(values) == 1}
    if 'bp' in result:
        sys, dia = result.pop('bp')
        if 0 < dia < sys <= 400:
            result.update(sys=sys, dia=dia)
    return result


def scan(data):
    pdf = data.startswith(b'%PDF-')
    if not pdf and not data.startswith((b'\x89PNG\r\n\x1a\n', b'\xff\xd8\xff')):
        raise ScanError('Choose a PNG, JPEG or PDF report.', 415)
    if os.name != 'nt':
        raise ScanError('Report scanning needs a Windows host with OCR installed.', 503)
    if not scanner.acquire(blocking=False):
        raise ScanError('Another scan is in progress. Try again shortly.', 429)
    try:
        # Only fixed local code is executed. Report bytes travel separately via stdin.
        script = Path(__file__).with_name('scan.ps1').read_text(encoding='utf8')
        command = '& { ' + script + '\n}' + (' -Pdf' if pdf else '')
        executable = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        process = subprocess.run([str(executable), '-NoProfile', '-NonInteractive', '-Command', command],
                                 input=data, capture_output=True, timeout=25,
                                 creationflags=subprocess.CREATE_NO_WINDOW)
    except (OSError, subprocess.TimeoutExpired):
        raise ScanError('Local OCR is unavailable or timed out. Try a smaller image or enter values manually.', 503)
    finally:
        scanner.release()
    if process.returncode == 3:
        raise ScanError('Install a Windows OCR language to scan reports.', 503)
    if process.returncode:
        raise ScanError('Cannot read this report. Try a clear photo or an unlocked PDF.')
    fields = extract_fields(process.stdout.decode('utf8', errors='replace'))
    if not fields:
        raise ScanError('No clear labelled measurements found. Try a closer crop or enter them manually.')
    return fields
