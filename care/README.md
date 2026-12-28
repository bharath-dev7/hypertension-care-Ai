# HypertensionCare AI

Local academic prototype. Use fictional profiles only. The branch name production is a development checkpoint. This app has no clinical validation or production deployment.

## Run on Windows

From the repository root on the production branch, use Python 3.12 or newer.

```powershell
python -m venv care/.venv
care/.venv/Scripts/python.exe -m pip install -r care/requirements.txt
care/.venv/Scripts/python.exe -m unittest discover -s care
care/.venv/Scripts/python.exe care/app.py
```

On macOS/Linux substitute care/.venv/bin/python for the Windows executable. Open http://127.0.0.1:5050 and create a local account with an eight-character or longer password. SQLite persists records in care/care.sqlite. Restarting signs users out unless CARE_SECRET is supplied through the environment. Passwords are hashed. The database itself is unencrypted. Keep it local.

## Walkthrough

1. Log two dated readings and verify the graph updates after editing one. Horizontal spacing follows reading order, not elapsed time.
2. Try a fictional assessment within the displayed dataset ranges. Inspect signed contributions and the saved assessment history.
3. Add a daily schedule. While signed in with the page open, pending reminders refresh every 15 seconds. Log a dose and correct its status. History counts only explicitly logged events.
4. Enable a support preference with a nickname, then withdraw it. The demo stores this preference only. There are no external notifications.
5. Sign in with a different account to check isolation.

## Code map

- app.py handles Flask sessions, validated actions and SQLite persistence. Each account owns one versioned JSON record. Concurrent stale saves are rejected.
- static/ contains the HTML shell, responsive CSS and browser JavaScript. No frontend build required.
- model.py trains a logistic regression with NumPy and computes exact interventional linear SHAP contributions in log odds relative to training feature means. Contributions explain the model only.
- baseline.json contains fitted coefficients, ranges and evaluation metadata. No retraining is needed to start.
- test_app.py exercises account isolation, stale writes, prediction additivity and bounds, dose correction and consent removal.

## Model and continuation notes

The supplied Hypertension-risk-model-main.csv has 4,240 rows. For the six predictors and Risk, 4,220 complete rows remained. Deduplication and grouping identical predictor profiles yielded 3,375 training and 843 test examples (seed 42). Held-out ROC-AUC was 0.7614 and Brier score 0.1765 versus 0.2165 for the training prevalence baseline. No patient IDs were available to verify person-level separation. Input ranges reflect observed data and are not medical limits.

The outcome definition and prediction horizon are unknown. The app estimates the dataset label only. BP and BP medication fields were excluded to reduce potential leakage. The linked [Kaggle notebook](https://www.kaggle.com/code/danishmubashar/diabetes-hypertension-predict-acc-97) was unavailable for code inspection. Its data and advertised accuracy were not used.

To retrain, run the virtual environment's Python with `care/model.py path/to/Hypertension-risk-model-main.csv`. This replaces baseline.json. Review the metrics, bump the model version for a changed fit and restart the app.

Next priorities are to confirm the label definition, inspect the second dataset separately, verify UI workflows in a browser, and compare alternative learners with a separate validation partition. The paper's ensemble, bootstrap stability, composite scores, adaptive escalation and real messaging remain unimplemented. Never substitute simulated paper metrics for observed results.
