# Work completed in this project session

**Repository:** [bharath-dev7/hypertension-care-Ai](https://github.com/bharath-dev7/hypertension-care-Ai)  
**Target branch:** `production`  
**Documentation date:** 29 December 2026

This record covers the changes, checks and local demo work completed during the recent project session. The local checkout available to this chat was a working folder without its `.git` metadata, so confirmed commits and branch updates were made through the connected GitHub integration. The file is written directly to the remote `production` branch.

## Project and running the demo

HypertensionCare AI is a local academic prototype that records blood pressure readings, estimates the dataset's `Risk` label, explains model contributions, tracks medication schedules and provides illustrative research calculations. The app runs in a local Flask server with SQLite, NumPy and a browser interface.

The user's earlier request to run the project locally was handled by starting the Windows launcher and checking its server responses. The first server occupied port 5050. While adding the input features, the port issue was addressed in `care/launch.py`. On Windows the launcher now checks port availability with an exclusive socket and selects a free port if 5050 is busy. It uses a port specific session cookie for a second live instance, preserving both browser sessions. The updated launcher was started and served its checks at `http://127.0.0.1:56700/` at the time of testing. Local server processes may stop when the computer or work session closes.

## Work delivered

### Responsive dashboard and demo workflow

- Updated the desktop and mobile interface with a side navigation and compact mobile navigation.
- Added timestamp spaced blood pressure charts, date range controls, and contribution charts for both model outputs.
- Connected medication logging, adherence summaries and scenario calculations to persisted dose events.
- Added one click fictional demo data, an overview, research panels and logout cleanup for disposable demo profiles.
- Added a readable Windows launcher, startup checks, operating instructions and a college demo guide.
- Kept model outcome and clinical limitations visible in the app and documentation.

### Medication logging and research flow

- Added schedule start dates, taken/skipped/missed status, recorded intake time, editing and stopped schedule history.
- Added seven calendar day totals that include only due doses and explicitly logged completions. Unlogged doses are shown separately.
- Connected a timed logged dose to the illustrative research simulator. Preserved manual scenario input.
- Added checks for outdated data revisions and one time migration of older schedules without a start date.

### Height and weight to BMI

- Added an optional BMI calculator on the assessment form. Users can enter height in centimetres and weight in kilograms to calculate BMI as weight divided by height in metres squared.
- The form shows the calculated value and validates it against the range in the model data before enabling submission.
- Direct BMI entry remains available by switching the calculator off. Height and weight are used in the browser for this calculation and are not added to the model payload.
- Checked the calculation using a sample height of 170 cm and weight of 70 kg, which gives BMI 24.22.

### Medical report OCR

- Added report upload buttons in the assessment and blood pressure forms.
- Added local Windows OCR support for PNG, JPEG and the first page of a PDF. The uploaded bytes go to the local Flask server and a bundled Windows PowerShell 5.1 OCR script. The code does not send the report to an online OCR API or store its raw text.
- Limited the input to 8 MB and checked PNG, JPEG and PDF signatures. The scanner looks for clear labelled English measurements and omits conflicting values. It reports only detected fields such as BP, pulse, age, height, weight and BMI.
- Displayed a preview with explicit **Use values** and **Discard** actions. Uploading or previewing alone does not save a reading or assessment. Dates are not inferred from report text. Review the report and enter the date manually.
- Confirmed OCR on a generated fictional report in all three file formats. This checked local OCR capability in the current Windows environment.
- The host needs Windows PowerShell 5.1 and a usable Windows OCR language. Scanned handwriting, unclear layouts, multi page PDF selection and unlabelled values are outside the tested scope.

### Bluetooth BP monitor and heart rate input

- Added a browser device picker using standard Bluetooth Low Energy services.
- The blood pressure screen listens for the Bluetooth SIG Blood Pressure service and measurement characteristic. The assessment screen listens for the Heart Rate service and measurement characteristic.
- Decodes the cuff's systolic and diastolic values, mmHg or kPa, optional device timestamp, and the heart rate value. Rejects incomplete, reversed, invalid and flagged readings.
- Stops the device session on a reading, explicit disconnect, navigation, page close or timeout. Provides a review screen; the user still chooses **Use values** before saving.
- Requires browser Bluetooth support, localhost or HTTPS, permission from the user, and hardware that exposes the standard service. Manufacturer specific watch apps, vendor cloud APIs and physical device tests were not available here. Bluetooth packet formats and the UI flow were checked with simulated packets and Edge browser automation.

## Structure of the added or updated files

- `care/static/app.js` renders the pages, assessment form, BMI calculation, navigation and interactions.
- `care/static/intake.js` handles report selection, field previews, application and discard.
- `care/static/bluetooth.js` contains browser Bluetooth connection logic, service decoding, and connection cleanup.
- `care/static/charts.js` draws blood pressure and model contribution charts.
- `care/static/style.css` contains responsive styles for dashboard, forms and review panels.
- `care/static/index.html` loads the browser scripts.
- `care/app.py` provides Flask routes and account scoped SQLite persistence. A report scan endpoint requires an active session, limits request size and returns a non cached preview without saving the uploaded file.
- `care/reports.py` validates report type, performs local OCR invocation and extracts unambiguous labelled fields.
- `care/scan.ps1` runs Windows Runtime OCR and renders page one of PDFs for recognition.
- `care/medication.py` handles medication schedules and seven day adherence.
- `care/demo.py` generates short lived fictional sample profiles.
- `care/launch.py` chooses an available local port, checks all required assets and starts Flask.
- `care/test_app.py` and `care/test_reports.py` cover API, account, medication, validation and OCR endpoint behavior.
- `care/test_bluetooth.cjs` covers the Bluetooth packet decoders using synthetic readings.
- `care/README.md` has normal startup, demo walkthrough and use instructions for the new input options.

## Verification completed

- Python unit suite: **12 tests passed**.
- Bluetooth packet suite: **4 tests passed**.
- Edge browser walkthrough: verified start and sign in, demo profile, BMI calculation, report preview and explicit use, Bluetooth heart rate and cuff readings with simulated device events, discard, disconnect and navigation, assessment, charts, research flow, stale session handling and mobile layouts. Existing browser checks were also exercised at several widths.
- OCR smoke test: a fictional report was scanned successfully as PNG, JPEG and PDF on the current Windows host.
- Launcher: updated app assets and API returned HTTP 200 on the free local port 56700.

These checks do not establish clinical accuracy or physical Bluetooth device compatibility. I did not validate the OCR against actual personal medical documents or pair a real cuff/watch.

## Production branch checkpoints

The following production commits were created in this working session:

| Commit | Purpose |
|---|---|
| `71241f38d26454514815517a1facbd7c43fb45f8` | Date based medication schedules and adherence logging |
| `b2ee13671e3d51a2a0d5a545a2efb7dd65cdf5f8` | Disposable demo profiles and sample research workflow |
| `b77afbb249dee1ccaa2f8cc146060bd027c774fc` | Dashboard, charts, demo guide and UI integration |
| `cbc932533eb6b8397daf79758e239e11784f196a` | Legacy schedule start date preservation and stale simulation checks |
| `2fc7342caf1a76ad74abb85cef9b8cde8078bca3` | Optional height and weight BMI calculator |
| `79ed250cbb8d1e1a5b44bcd608cbd070e0c3b8cf` | Local report OCR endpoint, scanner and preview UI |
| `fc4483fce30dffcb3c15b9b37637530cdffc786a` | Bluetooth cuff and heart rate imports and synthetic packet tests |
| `266703b6b607b84b083c61ed87d1079ba9881402` | Windows local port selection and session isolation |

At the time of writing, `production` pointed to `266703b6b607b84b083c61ed87d1079ba9881402`. Commits are remote GitHub checkpoints, and the available workspace folder was not itself a Git checkout.

## Limitations and follow up

- The project predicts the dataset label named `Risk`; its clinical meaning, outcome and prediction period remain unverified.
- Existing model validation is a held out test from the same supplied dataset. It is not a clinical trial or independent external validation.
- This is a local academic demo, not a deployed or clinically validated health product.
- The OCR recognizes English text and selected explicit labels. It does not make a medical record authoritative. Always compare suggestions with the original report.
- Bluetooth hardware verification should be performed on a device that advertises the standard services. Browser support and permissions vary.
- The linked Kaggle notebook's reported accuracy was not incorporated into this application.
- A second independent dataset, verified target definition, external validation and real device trials remain future work.

All sample test inputs created in this work were fictional.