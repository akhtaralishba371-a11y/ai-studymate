# AI StudyMate - Flask edition

A single-student academic planner with Jinja templates, vanilla JavaScript,
server-side validation, atomic JSON storage, and optional local AI.
The accepted chat-style layout and custom logo are preserved. This is a separate
copy; the original static project is not required to run it.

## Run on this Windows computer

Double-click **START_STUDYMATE.bat**. The included Windows x64 portable Python
runtime starts Waitress and opens **http://127.0.0.1:5000**.
Keep the terminal open; stop the server with Ctrl+C. No npm, Node.js, build step,
system Python installation, AI account, or API key is needed for demo mode.

Keep the entire folder together, including the `.runtime` directory. The runtime
contains Python and the Flask dependencies; it is not a machine-specific virtual
environment. To move the app, copy this complete folder while the server is stopped.

The first launch creates `data/workspace.json`, a session secret, and a lock file.
The data file is seeded once with four courses, eight assignments, ten study
sessions in the current week, and eight results. Dates use Asia/Karachi by default.
Later launches reuse saved records and never re-seed valid existing data.

## Run from source on another platform

Install Python 3.11 or newer, then:

```text
python -m venv .venv
```

Activate `.venv\Scripts\activate` on Windows or `source .venv/bin/activate` on
macOS/Linux, then:

```text
python -m pip install -r requirements.txt
python app.py
```

The source application is platform independent; the included `.runtime` is only
for Windows x64. `PORT` can be changed in `.env` when port 5000 is already in use.

## AI modes

**Demo is the default**, matching the supplied client brief. Responses are
labelled as demo responses. Binary trees, calculus, and photosynthesis have
curated examples; other notes get an illustrative passage-based response.
Demo mode is not a general-purpose language model.

For genuine local AI with no per-request API bill:

1. Install [Ollama](https://ollama.com/) and download a model suitable for your hardware.
2. Run `ollama list` to find its exact installed model name.
3. Copy `.env.example` to `.env` and set:

```dotenv
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=the-exact-name-from-ollama-list
AI_TIMEOUT=90
```

4. Keep Ollama running and restart StudyMate.

The Python backend sends course context, the selected mode, and bounded recent
conversation context to Ollama's `/api/chat` endpoint. It requests structured
JSON and validates the returned text, question count, four-option answers,
correct-answer indexes, and explanations before displaying anything.
Provider failures are shown as errors; the application never silently substitutes
demo answers for a failed live request. Model downloads and installation are not
performed automatically. Hardware, model availability, and answer quality vary.

The included integration was tested with a controlled Ollama-compatible response.
A real model must be installed to verify live output on your computer.
ChatGPT Free is not used as a backend and no ChatGPT login is requested.

## Features

- Home: greeting, editable student name, compact course/task/average statistics,
  seven-day deadlines and overdue flags, weekly hours, completion ring, next-deadline
  countdown, quick-add forms, and prompt handoff to the assistant.
- Courses: add, edit, delete, search, six color tags, notes, assignment counts,
  and course averages. Course deletion confirms and removes linked records.
- Assignments: list/board views, course/priority/status filters, date sorting,
  completion toggles, notes, validation, and non-blocking past-date warnings.
- Planner: weekly calendar, duration-scaled blocks, overlap handling, previous/next
  week and Today controls, editable sessions, weekly totals, and course breakdown.
- Performance: assessment CRUD, valid mark ranges, one grade configuration,
  overall and per-course averages, strongest/weakest course, SVG trend and sorting.
- Assistant: explain, summarize, 3-10 interactive MCQs, course context, loading,
  input/offline/provider errors, retries, multiple turns, and five recent prompts.
- Shared: light/dark/system appearance, sidebar collapse/mobile drawer, responsive
  layouts, accessible labels and dialogs, reduced motion, JSON import/export/reset,
  server-confirmed toasts, and readable source without a frontend build system.

All data writes are validated by Python even when client-side validation is bypassed.
The browser keeps a read cache for rendering; localStorage is not the source of truth.
The backend supplies the grade thresholds and also exposes calculated summaries.

## Folder structure

```text
app.py                   Flask factory, routes, security, Waitress startup
requirements.txt         Python dependencies
.env.example             Non-secret configuration examples
START_STUDYMATE.bat       Windows launcher
START_HERE.txt           Quick instructions in Roman Urdu
templates/base.html      Shared navigation, header, bootstrap JSON and scripts
templates/*.html         Six Jinja child pages and an error page
static/css/              Shared and page-specific styles
static/js/               Server adapter and page controllers
static/assets/           Original custom SVG logo, icons/illustrations, texture
studymate/               Validation, seeds, JSON persistence, summaries, AI service
tests/test_backend.py    Backend and provider-contract tests
data/                    Created workspace, previous-version backup and session key
.runtime/                Portable Windows x64 Python and installed dependencies
CLIENT_BRIEF.txt         Supplied front-end brief for reference
```

The original front-end-only delivery constraints such as `file://` opening and
HTML-only output were superseded by this requested Python conversion. The later
accepted chat-style design and logo take precedence over the brief's original
editorial bento design. No additional login, user accounts, or cloud deployment
have been introduced.

## HTTP routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/`, `/courses`, `/assignments`, `/planner`, `/performance`, `/ai-assistant` | Pages |
| GET | `/api/state` | Data, revision, CSRF token, grade/color config, AI status and summary |
| GET | `/api/{collection}` and `/api/{collection}/{id}` | Read records |
| POST | `/api/{collection}` | Create course, assignment, session or result |
| PATCH | `/api/{collection}/{id}` | Update a record, including the one settings record |
| DELETE | `/api/{collection}/{id}` | Delete a record; courses cascade |
| GET | `/api/summary?week=YYYY-MM-DD` | Calculated dashboard and weekly summaries |
| GET | `/api/export` | Download a complete portable JSON backup |
| POST | `/api/import` | Confirm and replace a complete workspace |
| POST | `/api/reset` | Confirm and reset demo data |
| POST | `/api/ai` | Demo/local AI response and server-saved recent prompts |
| GET | `/api/health` | Server and configured AI mode |

Collections are `courses`, `assignments`, `sessions`, `results`, and `settings`.
Settings cannot be created or deleted. Legacy `*.html` page links redirect to the
corresponding Flask routes.

Mutation requests use same-origin cookies, `Content-Type: application/json`,
`X-CSRF-Token` from `/api/state`, and `If-Match` with its numeric revision.
AI requests require the CSRF header but no revision because their prompt-history
write merges with the latest state after generation. Import expects
`{"confirm": true, "data": { ...all five collections... }}` and reset expects
`{"confirm": true}`. Errors return a message and optional field errors.
A stale revision returns HTTP 409 plus the latest state; the form stays open so
the user can review and retry without overwriting another tab's changes.

## Data safety and backups

Writes use a thread lock, an OS process lock, validation of the whole candidate
workspace, fsync, and atomic file replacement. `workspace.backup.json` contains
the previous successful version. Invalid imports leave saved data unchanged.
Unreadable existing data is reported as an error instead of resetting it.

Use Settings > Export JSON for independent backups. To restore a disk backup,
stop the server, preserve the existing data folder, and replace `workspace.json`
with a valid `workspace.backup.json` copy. Those disk files include a version and
revision wrapper; browser exports contain just the five collections. Use Settings
> Import JSON for exported backups, not for the wrapped disk file.

An export from the original static front end can be imported into this version.
It is not automatically read from another browser or origin. Reset/import/delete
are explicit confirmed actions in the UI. API keys are not needed for Ollama.
Keep `data/.secret` private; it signs sessions and is generated on first launch.

## Testing

With the included Windows runtime:

```text
.runtime\python.exe -m unittest discover -s tests -v
```

From a normal activated Python environment:

```text
python -m unittest discover -s tests -v
```

Tests use temporary data directories and do not change the live workspace. They
cover pages/assets, CRUD and restart persistence, cascade deletion, validation and
grade boundaries, CSRF/origin/revision checks, import/export rollback, settings and
reset, all AI modes, history limits, rate limits, provider failure/response handling,
corrupt files, and simultaneous writes. Browser QA additionally covers the actual
forms, calendar, chat handoff, JSON import, and all six pages at 360px.

## Scope and deployment

This is a local, single-student application. Waitress binds to **127.0.0.1**;
there is deliberately no account/login system. Do not expose this personal data
server publicly as a multi-user service. A public deployment needs authentication,
per-user storage, HTTPS, deployment-specific trusted hosts/cookies, and operational
backups. Those are separate from the supplied single-student brief.

The default app only makes optional Google Fonts requests from the browser.
Real local AI requests go from Python to the configured Ollama server.

## References and redistribution

- [Flask documentation](https://flask.palletsprojects.com/en/stable/)
- [Ollama chat API](https://docs.ollama.com/api/chat)
- [Python 3.13.11 release](https://www.python.org/downloads/release/python-31311/)

The included Python runtime is from Python.org's Windows embeddable distribution.
Its license is retained as `.runtime/LICENSE.txt`. Python package metadata and
license files remain in `.runtime/Lib/site-packages/`. Application SVG assets and
source were prepared for this StudyMate project.
