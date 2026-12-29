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

## Two-minute college demo

1. Start the app and select **Explore demo**. Each session gets a separate fictional profile with 14 BP readings, two assessments and two daily medication schedules.
2. On **Overview**, change the chart range. The points are spaced by measurement time. Open **Blood pressure** and edit a reading to see the chart update.
3. Open **Assessment** and explain which inputs raised or lowered the model score. The baseline bars use log odds. The ensemble bars in **Research** use percentage points. Neither score is a diagnosis.
4. In **Medication**, log a dose or correct an existing entry. Use a fictional time on the same date, no later than the laptop clock. Check the seven-day summary.
5. In **Research**, choose **Run scenario** with the dose log. Switch to manual values to compare scenarios. **Family support** lets you save or withdraw a preference. No messages are sent.
6. Select **Exit demo** to delete that session's sample records. Starting another demo also removes abandoned demo accounts older than 24 hours. Use **Create account** for fictional records you want to keep.

## Enter values with less typing

- In **Assessment**, enable **Calculate BMI from height and weight**. Use centimetres and kilograms. Only the resulting BMI goes to the assessment API. Turn the option off to edit BMI directly.
- In **Assessment** or **Blood pressure**, choose **Scan report** and select a fictional PNG, JPEG or unlocked PDF up to 8 MB. Windows OCR reads the first page on the local server. The app does not save the upload or raw text. Use clear English labels on separate lines, such as `BP 128/82 mmHg`, `Pulse 76 bpm`, `Age 46`, `Height 170 cm`, `Weight 70 kg` or `BMI 24.22`. Conflicting values for one label are omitted. The scanner uses height and weight in preference to printed BMI when both measurements are present. Enter the measurement date manually and verify all numbers against the source. This feature needs Windows PowerShell 5.1 and a Windows OCR language installed on the host.
- In **Blood pressure**, choose **Connect BP monitor** and select a cuff advertising the standard Bluetooth LE Blood Pressure service (1810). Start a measurement after connecting. In **Assessment**, choose **Connect heart rate sensor** with a watch or strap broadcasting the Heart Rate service (180D). Use a Web Bluetooth capable browser on localhost or HTTPS and grant access in its device picker. Vendor-only apps and cloud histories are unsupported. Each connection ends after one reading, navigation, cancellation or timeout. Review the cuff time and enter it if missing.
- Choose **Use values** to fill the current form, or **Discard**. Nothing from a scan or Bluetooth reading is saved until you submit the form. Keep using fictional test data. These inputs have no clinical validation.

Run `python -m unittest discover -s care` and `node --test care/test_bluetooth.cjs` from the repository root. The Bluetooth tests use synthetic packets. To check hardware, compare the displayed value with the device screen and verify that discarding the preview leaves the form and history unchanged.

## Medication log

All times are local to the demo laptop. Reminders refresh every 15 seconds while the dashboard is open. The seven-day summary covers today and the previous six calendar days. It counts scheduled doses due so far plus any early entries, once per date and schedule. Only entries marked Taken count as completed. Unlogged means no entry was saved and is distinct from an explicit Missed or Skipped entry. Stopping a schedule preserves its past slots. Schedules from older versions without a start date begin tracking on first load after the upgrade, retaining earlier logged entries.

## Code map

- app.py handles Flask sessions, validated actions and SQLite persistence. Each account owns one versioned JSON record. Concurrent stale saves are rejected.
- static/app.js handles navigation and forms. static/charts.js draws BP trends and signed feature contributions. No frontend build is required.
- demo.py creates sample records. medication.py handles schedules, corrections and seven-day totals.
- launch.py checks the local server, API, styles and scripts before opening the browser.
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

The simulator uses equations 5–9 as printed. BPTS averages the latest systolic-to-target ratio and the population standard deviation of the latest two to seven systolic readings divided by a user-entered scale. MAI uses the seven-day counts and the delay for the most recently scheduled dose marked Taken. Early entries contribute zero delay and the delay is capped at the entered window. With no completed doses, the completion fraction is zero. If the latest completed dose lacks a timestamp or no doses are scheduled in the window, use manual values. Manual delay must be between zero and the entered window. HES combines CRES, BPTS and MAI with weights 0.4, 0.35 and 0.25. BPTS and HES can exceed one. Reminder probability increases with HES using slope 8 and threshold 0.65. This follows the equation despite the opposite direction in the accompanying prose. Family eligibility requires current consent and HES above 0.75. Simulation occurs only when requested and never sends a message. None of these research parameters has clinical validation.

Remaining external dependencies are an independently documented outcome, external evaluation data, and the second dataset when available.
