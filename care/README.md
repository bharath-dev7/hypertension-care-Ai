# HypertensionCare AI

Local academic prototype. Use fictional profiles only. The branch name production is a development checkpoint. This app has no clinical validation or production deployment.

## Run on Windows

Extract the project ZIP or check out the production branch. With Python 3.12 or newer installed, double-click **Start-Care.cmd** at the repository root. Leave the console open during the demo. The launcher opens your browser once the page, scripts, CSS and SQLite-backed API respond. If 5050 is busy, use the address printed in the console. Press Ctrl+C to stop. For a startup test that exits immediately, run `.\Start-Care.cmd --check` from PowerShell.

The launcher uses the project's virtual environment when available. If Python cannot import Flask or NumPy, it sets up the project environment and installs the runtime requirements there. Start it once while online before an offline demo. For a manual setup from the repository root, run the following commands.

```powershell
python -m venv care/.venv
care/.venv/Scripts/python.exe -m pip install -r care/requirements.txt
care/.venv/Scripts/python.exe -m unittest discover -s care
care/.venv/Scripts/python.exe care/app.py
```

On macOS/Linux substitute care/.venv/bin/python for the Windows executable. Open the printed URL (normally http://127.0.0.1:5050) and create a local account with an eight-character or longer password. SQLite persists records in care/care.sqlite. Restarting signs users out unless CARE_SECRET is supplied through the environment. Passwords are hashed. The database itself is unencrypted. Keep it local.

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

## Research tab

Save an assessment and at least two BP readings. Research shows the ensemble probability, a reference probability, six signed feature contributions, bootstrap consistency and CRES. Earlier baseline-only assessments remain readable. Save a fresh assessment to generate research results.

The frozen ensemble uses logistic regression, a five-tree random forest and five boosted trees. Weights are proportional to inverse validation Brier score. Identical predictor profiles share one partition. Training, validation and test contain 2,758, 617 and 843 examples. The holdout is shared with the previously reported baseline and has already been inspected. The ensemble measured ROC-AUC 0.7494 and Brier 0.1832. The original baseline remains the primary displayed model.

To repeat training, install research-requirements.txt and run `python care/experiment.py path/to/source.csv` from the repository root. The web server loads the exported parameters with NumPy. The export is checked on validation examples against the fitted tree classifiers.

The ensemble explanations enumerate all 64 feature coalitions using the training mean vector as a fixed reference. This is a reference-based Shapley explanation in probability units. Binary feature means may represent values outside the observed population. Consistency is one minus the mean per-feature population variance across 30 bootstrapped fits, normalized by the theoretical upper bound of 1. This choice can produce values close to one. CRES uses the paper's illustrative weights 0.6 and 0.4.

The simulator uses equations 5–9 as printed. BPTS averages the latest systolic-to-target ratio and the population standard deviation of the latest two to seven systolic readings divided by a user-entered scale. MAI uses scenario dose counts and delay because the original log lacks actual ingestion timestamps. The simulator accepts delays from zero through the entered window. HES combines CRES, BPTS and MAI with weights 0.4, 0.35 and 0.25. BPTS and HES can exceed one. Reminder probability increases with HES using slope 8 and threshold 0.65. This follows the equation despite the opposite direction in the accompanying prose. Family eligibility requires current consent and HES above 0.75. Simulation occurs only when requested and never sends a message. None of these research parameters has clinical validation.

Remaining external dependencies are an independently documented outcome, external evaluation data, and the second dataset when available.
