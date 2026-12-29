import json
import os
import secrets
import sqlite3
from datetime import datetime
from flask import Flask, request, session, abort, g, send_from_directory
from werkzeug.security import generate_password_hash, check_password_hash
from model import ROOT, predict
from experiment import explain
from scores import calculate
from demo import demo_state
import reports
from medication import add_schedule, record_dose, stop_schedule, adherence

app = Flask(__name__)
app.config.update(SECRET_KEY=os.getenv('CARE_SECRET') or secrets.token_hex(32),
                  DATABASE=ROOT/'care.sqlite', SESSION_COOKIE_SAMESITE='Strict',
                  MAX_CONTENT_LENGTH=16384)
model = json.loads((ROOT/'baseline.json').read_text())
ensemble = json.loads((ROOT/"ensemble.json").read_text())
initial = dict(readings=[], medicines=[], doses={}, history=[], consent=False, contact='')


def database():
    if 'db' not in g:
        g.db = sqlite3.connect(app.config['DATABASE'])
        g.db.execute('CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY, password TEXT, state TEXT, revision INTEGER)')
    return g.db


@app.teardown_appcontext
def close(error):
    if 'db' in g:
        g.db.close()


@app.get('/')
def index():
    return send_from_directory(app.static_folder, 'index.html')


def clean(value, limit=60):
    if not isinstance(value, str) or not 0 < len(value.strip()) <= limit:
        raise ValueError()
    return value.strip()


def assess(data):
    baseline = predict(model, data)
    profile = {field: float(data[field]) for field in model['fields']}
    return dict(**baseline, research=explain(ensemble, data), when=clean(data['when'], 40), inputs=profile)


def start_demo(db):
    # Demo identifiers exceed the login name limit. Only the session cookie can open them.
    now = datetime.now()
    stamp = int(now.timestamp())
    identity = f"demo/{stamp}/{secrets.token_hex(16)}"
    with db:
        db.execute("DELETE FROM users WHERE password='' AND name LIKE 'demo/%' AND name < ?",
                   (f'demo/{stamp - 86400}/',))
        db.execute('INSERT INTO users VALUES (?,?,?,0)', (identity, '', json.dumps(demo_state(now, assess))))
    session.clear()
    session.update(name=identity, demo=True)


def update(state, action, data, now):
    if action == 'reading':
        s, d = int(data['sys']), int(data['dia'])
        when = datetime.strptime(data['when'], '%Y-%m-%dT%H:%M')
        if not 0 < d < s <= 400:
            raise ValueError()
        key = data.get('id')
        if key is not None and key not in {r['id'] for r in state['readings']}:
            raise ValueError()
        key = key or secrets.token_hex(8)
        rows = [r for r in state['readings'] if r['id'] != key]
        rows.append(dict(id=key, sys=s, dia=d, when=when.isoformat(timespec='minutes')))
        state['readings'] = sorted(rows, key=lambda r:r['when'], reverse=True)
    elif action == 'delete':
        state['readings'] = [r for r in state['readings'] if r['id'] != data['id']]
    elif action == 'medicine':
        add_schedule(state, clean(data['name']), data, now)
    elif action == 'stop':
        stop_schedule(state, data['id'], now)
    elif action == 'dose':
        record_dose(state, data, now)
    elif action == 'assess':
        state['history'].insert(0, assess(data))
    elif action == 'consent':
        state['consent'] = data.get('enabled') is True
        state['contact'] = clean(data['contact']) if state['consent'] else ''
    else:
        raise ValueError()


@app.post('/api/report')
def scan_report():
    if request.headers.get('X-Care') != '1' or not session.get('name'):
        return {'error': 'Sign in before scanning a report.'}, 401
    if not database().execute('SELECT 1 FROM users WHERE name=?', (session['name'],)).fetchone():
        return {'error': 'Sign in again before scanning.'}, 401
    if not request.content_length or request.content_length > reports.LIMIT:
        return {'error': 'Choose a report up to 8 MB.'}, 413
    request.max_content_length = reports.LIMIT
    try:
        response = app.json.response(fields=reports.scan(request.get_data(cache=False)))
    except reports.ScanError as error:
        return {'error': str(error)}, error.status
    response.headers['Cache-Control'] = 'no-store'
    return response


@app.route('/api', methods=['GET','POST'])
def api():
    db = database()
    data = request.get_json() if request.method=='POST' else {}
    if not isinstance(data, dict) or (request.method=='POST' and request.headers.get('X-Care')!='1'):
        abort(400)
    action = data.get('action')
    if action is not None and not isinstance(action, str):
        return {'error':'Invalid action.'},400
    try:
        if action == 'demo':
            if session.get('name'):
                return {'error':'Sign out before starting a new demo.'},409
            start_demo(db)
        if action=='logout':
            if session.get('demo'):
                with db:
                    db.execute("DELETE FROM users WHERE name=? AND password=''", (session['name'],))
            session.clear()
        if action in ('login','register'):
            name = clean(data['name'],32).lower()
            password = clean(data['password'],128)
            if len(password)<8:
                return {'error':'Use at least eight characters.'},400
            if action=='register':
                with db:
                    db.execute('INSERT INTO users VALUES (?,?,?,0)',(name,generate_password_hash(password),json.dumps(initial)))
            else:
                row = db.execute('SELECT password FROM users WHERE name=?',(name,)).fetchone()
                if not row or not check_password_hash(row[0], password):
                    return {'error':'Check your username and password.'},401
            session.clear()
            session['name'] = name
        name = session.get('name')
        if action and action not in ('login','register','logout','demo'):
            if not name or data.get('expectedUser', name) != name:
                return {'sessionExpired':True, 'error':'Your session changed. Reload or sign in again before saving.'},401
        if not name:
            return {'name':None}
        account = db.execute('SELECT state,revision FROM users WHERE name=?',(name,)).fetchone()
        if account is None:
            session.clear()
            return {'name':None, 'sessionExpired':True, 'error':'Please sign in again.'},401
        raw, revision = account
        state = json.loads(raw)
        now = datetime.now()
        # Older schedules have no start date. Anchor them once without inferring past doses.
        if any('start' not in m for m in state['medicines']):
            for medicine in state['medicines']:
                medicine.setdefault('start', now.date().isoformat())
            with db:
                saved = db.execute('UPDATE users SET state=?, revision=revision+1 WHERE name=? AND revision=?',
                                   (json.dumps(state), name, revision))
                if not saved.rowcount:
                    raise RuntimeError()
            revision += 1
        if action == 'simulate':
            if data.get('revision', revision) != revision:
                raise RuntimeError()
            latest = next((r['research'] for r in state['history'] if 'research' in r), None)
            if not latest or len(state['readings']) < 2:
                return {'error':'Save a new assessment and two BP readings first.'},400
            if data.get('source') == 'log':
                summary = adherence(state, now)
                if not summary['prescribed'] or summary['delay'] is None:
                    return {'error':'Log a timed dose or use a manual scenario.'},400
                data.update(prescribed=summary['prescribed'], taken=summary['taken'],
                            delay=min(summary['delay'], float(data['window'])))
            return calculate(latest['cres'],state['readings'],data,state['consent'])
        if action and action not in ('login','register','demo'):
            update(state, action, data, now)
            with db:
                result = db.execute('UPDATE users SET state=?, revision=revision+1 WHERE name=? AND revision=?',
                                    (json.dumps(state), name, revision))
                if data['revision']!=revision or not result.rowcount:
                    raise RuntimeError()
            revision += 1
        return dict(name=name, demo=session.get('demo', False), revision=revision,
                    state=state, model=model, adherence=adherence(state, now),
                    evaluation=dict(auc=ensemble['metrics']['ensemble']['auc'],
                                    testSize=ensemble['split'][2], replicas=len(ensemble['replicas'])))
    except RuntimeError:
        return {'error':'Data changed in another tab. Reload before saving.'},409
    except sqlite3.IntegrityError:
        return {'error':'Choose a different username.'},409
    except (ValueError, KeyError, TypeError, OverflowError):
        messages = {
            'reading': 'Enter a valid date and whole numbers. Systolic must exceed diastolic.',
            'dose': 'Choose an existing schedule and a time on the selected day, up to the current minute.',
            'medicine': 'Enter a name and time. Start on or before today.',
            'simulate': 'Check dose totals and the delay window. Completed doses cannot exceed scheduled doses.',
            'assess': 'Check each value against the ranges shown on the form.',
        }
        return {'error': messages.get(action, 'Check that all required fields are filled in correctly.')},400


if __name__=='__main__':
    from launch import serve
    serve(app, open_browser=False)
