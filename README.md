# Ground Truth — District School Workforce

A capstone decision tool that connects workforce analysis to a manager's next action.
The primary workflow is review a team → investigate evidence → agree
a feasible intervention → record the decision → assign owners/dates → review delivery and outcomes.

**Stack:** Next.js (App Router) · React · Recharts · read-only SQLite · Azure OpenAI analyst.
**All data is synthetic.**

**Contents:** [Run](#run) · [Capabilities](#demo-capabilities) · [Language model](#optional-language-model) · [Data](#data-provenance-and-realism) · [Architecture](#architecture-and-persistence) · [Validation](#validation) · [Repository layout](#repository-layout) · [Documentation](#documentation)

## Run

Node 22.13+ is required for native read-only SQLite. Vercel uses Node 22.

```sh
npm install
npm run dev
npm test
npm run build
npm run start
```

Open `/login` and pick a demo account (Superintendent or Principal). The two
accounts are checked in the browser; this is a demo sign-in, not real authentication.

To rebuild and validate the dataset from `data/Staff_with_scores.csv` and
`data/turnover_5yr.csv`:

```sh
python3 scripts/merge_csv_data.py
python3 scripts/validate_data.py
```

Python uses only the standard library. The rebuild uses seed `20261029` (stop the
dev server first on Windows). Regeneration replaces the data assets; it does not
change browser-saved plans.

## Demo capabilities

- Site and period comparisons, weighted engagement, operating trends, team
  drilldowns, anonymous feedback, and descriptive item-level correlations.
- An AI analyst (needs a connected key) answers free-form engagement questions:
  it writes read-only SQL over ready-made views, forecasts and charts, and the
  server fills in and checks the numbers. Without a connected key it answers
  nothing and points to AI settings. Answers expose the SQL, scope and source
  references.
- Managers assess employee concerns, operating changes, time, budget and
  authority before comparing three concrete options for any of the 12 needs.
  The 36 school-workforce playbooks expose estimated requirements and fit constraints;
  they do not predict a score increase. Each decision retains the team agreement,
  goal, rationale and alternatives considered.
- 72 implementation histories cover every playbook, with context, delivery,
  barriers and continue/adapt/stop decisions. Baseline and follow-up item means
  and annualized quarterly turnover are joined from the existing survey and
  workforce tables. Both favorable and unfavorable changes are present.
- Plans retain four editable tasks, owners, dates and measures. Implementation
  reviews separately record delivered/planned sessions, task completion at review,
  employee feedback, barriers and the next review date. Overdue work is visible;
  a champion support request downloads as a draft for the manager to review.
  Nothing is sent automatically. See [persistence and import behavior](#architecture-and-persistence).
- Plans download as a PDF and can be imported from a plan JSON file (the app has no JSON export button). Pending action and implementation review dates export to ICS.
- A retention calculator uses editable assumptions and reports gross/net
  benefit, break-even reduction and a sensitivity chart.
- The Board Report, the principal's school brief and Retention Planning save to PDF from the print window; the superintendent's leadership brief and action plans download as PDF files.
- A reference library accepts searchable PDF and DOCX files up to 10 MB and text/Markdown files up to 50 KB for session-only
  retrieval. Uploaded files have no precomputed vectors, so the browser selects up to five excerpts from them by word overlap, for handbook drafts and as extra analyst passages; the built-in guidance library is searched by meaning (see Architecture and persistence). In the intervention builder, a connected model can propose a feasible action and quote a selected excerpt. The model proposes an action only when a passage explicitly permits it (for example "School leaders may trial a supply checklist without district approval"); a cost or time limit in the passage is checked against the action ("under $350" rules out a $350 action); otherwise the builder says the passages do not establish permission. The principal reviews the source passage before choosing the action.
- The full dataset downloads as CSV tables and SQLite in one ZIP package.

## Optional language model

The analyst needs a connected key (the school Azure OpenAI key, entered in AI
settings). Without one, asking returns "The AI analyst is not connected. Connect your
AI key in AI settings" with a link to AI settings, and no data is shown.

Open **AI settings** from the dashboard (or the `/settings` page)
to enter the school key. The provider is Azure OpenAI:

- **Azure OpenAI** is selected for new connections. The school resource endpoint
  is pre-filled as `https://gw-sb-12.openai.azure.com/` and **Deployment name** as
  `gpt-5.4`, the deployment used in the evaluation. The endpoint follows the
  [course Responses example](https://github.com/jphall663/GWU_LLM_examples/blob/main/basic_config_connect.ipynb)
  with only the sample resource replaced by the assigned `gw-sb-12`.
  Enter your Azure key and use **Test & connect** to confirm access on this
  resource; portal access is not required. The deployment remains editable if
  your school assigned a different name. Deployment names can differ from model
  names; ask the key supplier for the exact name when needed.
- **Direct OpenAI is off.** The course requires GW-provided AI APIs. For
  development only, `ALLOW_DIRECT_OPENAI=1` on the server adds the option.
  Leave it unset for the judged demo.

Use a deployment/model supporting the Responses API and structured outputs,
then **Test & connect**. This makes one small classification
request; only a completed response with valid classification output creates a
connection. Empty or incomplete responses, invalid keys,
model-access errors, quota/rate limits and unavailable services show a safe
error without exposing the key or upstream response body.
To change the key or model, enter a key and select **Test & replace key**;
a failed replacement preserves the current connection.

The key is cleared from the password field on submission and encrypted with
AES-256-GCM in an HttpOnly, SameSite=Strict cookie scoped to `/api` (Secure on
production HTTPS). The session lasts eight hours, survives refresh, and applies
only to that browser. Page scripts cannot read the cookie. Keys are not stored
in localStorage, plans, exports, logs or a shared user database. **Disconnect**
clears the browser cookie; it does not revoke the provider key. A copied session
cookie remains usable until expiry, so revoke or rotate a compromised key through
its provider or school resource owner.
API requests consume the connected account's allowance.

Azure requests go to `<validated-resource-root>openai/responses?api-version=2025-03-01-preview`
with an `api-key` header and the exact deployment name as `model`, matching the
course's `AzureOpenAI` Responses client. The **Test & connect** request uses `max_output_tokens: 1600` on Azure
and sends `reasoning: {effort: 'minimal'}` only for the `gpt-5-mini` deployment;
other deployment names receive no reasoning setting. Direct OpenAI keeps
`https://api.openai.com/v1/responses`, Bearer authentication, a 250-token output
budget and no reasoning setting. Only HTTPS resource roots
under `*.openai.azure.com` are accepted; arbitrary hosts, credentials, custom
ports, query strings and unrelated paths are rejected. Redirects are not followed.
Only the resource-root pathname `/` is accepted.
Changing provider clears the key-entry field and requires a new verified connection;
editing the form does not switch an active connection by itself.

For deployment, set `AI_SESSION_SECRET` to a cryptographically random 32-byte
value encoded as 64 hexadecimal characters, independently for Preview and
Production, then redeploy. Generate it with Node's
`crypto.randomBytes(32).toString('hex')`; never commit the value. Set it in
`.env.local` for local development. Rotating it invalidates existing sessions.
Without it, personal connections fail closed and the analyst asks you to connect a key.

Developer only: with `ALLOW_DIRECT_OPENAI=1`, a project-wide `OPENAI_API_KEY`
also works, and `OPENAI_MODEL` sets its model. A valid personal session takes
precedence. Without that flag the server ignores the project key and the stored
direct-OpenAI sessions.
The health endpoint's `ai-enabled` flag only indicates a usable project key is present;
it does not test OpenAI or describe a browser's personal connection.

With a connected key, the AI analyst usually runs in one model call (up to three
if a query or the number check fails; each allows 12,000 output tokens, with low
reasoning effort on gpt-5 models). The model reads the
question, up to six earlier turns and the five closest guidance passages, then
writes read-only SQL over ready-made views, optional charts and an answer template
with placeholders. The server runs the SQL and fills in the values, so the model
never sees data values; if a query fails it gets only metadata (column names, row
counts, SQL errors) to retry. Individual-level tables are blocked, survey groups of
9 or fewer respondents are withheld and a principal's session is locked to one
school. The analyst also receives what is on screen (reporting window, site
filter and, on School insights, the open school). The ready-made turnover columns
are calculated over that window; the site filter and open school are
instructions to the model, and a period or school named in the question wins.
Each data answer shows the exits, average headcount, rate, survey replies and
score for the schools it names, plus the query result rows. Off-topic questions, and answers that used no data or guidance, are
refused. If the model is unavailable, the analyst returns an error pointing to AI
settings instead of answering. The question, earlier turns and guidance passages go
to the connected provider (the school Azure OpenAI resource), and the question is also embedded
there (`text-embedding-3-small`). Built-in passages are sent as text. Uploaded
passages reach the analyst model by title only; the server pastes their text into
the answer. The handbook draft in the intervention builder is the exception: it
sends up to five matching excerpts as text to the model. Three other buttons send
plan text: drafting a plan (after the leader enters weekly minutes, budget and
approval authority), the pre-mortem, and review advice (which includes review
notes). None of them sends survey scores or turnover figures.
Tests exercise both providers, endpoint validation, legacy-session compatibility,
connection isolation, expiry, errors and API behavior with
controlled provider responses. The 5 November evaluation ran live on the school
resource (`eval/SCORECARD.md`). Before a demo, verify the key with **Test &
connect**, then ask an analyst question and open its evidence.

Documentation: https://developers.openai.com/api/docs/guides/structured-outputs

Azure SDK endpoint and API-version routing:
https://github.com/openai/openai-python/blob/main/src/openai/lib/azure.py

Finding existing deployments:
https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/deploy-foundry-models#manage-models

## Data provenance and realism

All data is synthetic. It is built by `scripts/merge_csv_data.py` from two supplied synthetic files, `data/Staff_with_scores.csv` (8,592 staff, Q00-Q12 answers) and `data/turnover_5yr.csv`. Each of the 109 schools and district units is one "team", grouped into 7 site groups (district-level units, early learning, elementary, middle, high, education campus, alternative program). School names come from the supplied files and may match real schools; all staff, survey answers, exits, managers and operating policies are synthetic, not official district data or Gallup client data. The interface retains a discreet synthetic-data footer note.

The data covers September 2021 to August 2026, with planning dated October 31,
2026. Only the August 2026 survey wave comes from `Staff_with_scores.csv`; the
seven earlier quarterly waves are illustrative, generated from it. Exits come from
`turnover_5yr.csv` and are spread evenly over each period; turnover was generated to move
with engagement and is not measured. There are no hours, absence or family-feedback
data (those fields are zero). The 789 employee comments are synthetic, written from
templates for schools in the latest three survey waves, with concerns following each
school's lowest items. Generated associations are not causal evidence. The 72 implementation histories
(covering every playbook) are re-pointed at
schools. Implementation was not assigned experimentally; descriptive before/after
differences cannot establish effectiveness. Similarity flags use matching unit type and headcount
within the larger of 10 staff or 30% of the selected team; examples from other
contexts remain visible and are explicitly identified.

Survey responses use anonymous response IDs that cannot be linked to employment IDs.
Item responses can be incomplete. Survey groups of 9 or fewer respondents are
withheld, so a group needs 10 or more to be reported (`minimum_respondents` in
`data/demo.json`; small-sample suppression is also exercised with dedicated test
fixtures). The source's satisfaction item Q00 is separate from Q01-Q12.

The replacement cost of 35% of salary, the respondent minimum, attention thresholds
and scenario assumptions are demo conventions, not external benchmarks. No Gallup
percentile norms or engagement-index categories are invented. See `data/manifest.json`
and `data/dictionary.json`.

## Architecture and persistence

Next.js App Router serves a React/Recharts UI and a Node API. Structured
analytical records are read from `public/data/meridian.db` using native SQLite
in read-only mode. Query templates bind filters as parameters. Guidance is
retrieved by meaning: the 60 built-in passages (45 quoted word for word from the
supplied Gallup handouts, 15 team-written) have precomputed vectors in
`data/knowledge.embeddings.json`, the question is embedded per request, and the
five closest passages are given to the model, which quotes them with source and
page. Keyword scoring serves only passages without a vector (uploads) and is the
fallback when the embedding call fails or no key is connected. Retrieval and
answer quality are measured in [eval/SCORECARD.md](eval/SCORECARD.md).

API endpoints:

- `GET /api/health`: runtime/database check and
  [project-key availability](#optional-language-model).
- `POST /api/analyst`: message, site/team scope, time window, optional uploaded
  text passages; computed answer, result table, sources and query evidence.
- `GET`, `POST`, `DELETE /api/ai-settings`:
  [browser AI connection](#optional-language-model).

Plans are browser-local. Existing saved notes, action titles, owners and measures
retain their full text. If saved data cannot be parsed or validated, browser
saving pauses and the original stored data stays untouched; export session
plans before leaving.

The PDF export is for sharing; JSON import reads a plan file. Imports merge with the latest session state;
imported plans replace matching IDs and leave other plans intact. Rejected
imports leave the current plans intact. The browser supports up to 200 plans,
each with up to 200 reviews; imported JSON files must be no larger than 2 MB.

The plan view shows reviews newest first. The latest review date determines the
next review and the barrier in the champion support draft; the last saved entry
wins for reviews on the same date. Backdated reviews remain in the history.
When recording a review, its date must fall between plan creation and the demo
planning date, with a later next-review date. Imports also use the latest dated
review to restore the next-review date.

**Demo scoping.** The role (principal or superintendent) is chosen in the browser, and the dashboard page
ships all schools' data so the role can be switched live. The `/login` page checks two fixed demo accounts in the browser. Dashboard role views are therefore
presentation only. Only the model-driven analyst (a connected key) is isolated on the server: its SQL is locked to the selected school. Without a key the analyst answers nothing. A real
deployment would authenticate users, authorize by role and load only that role's data on the server.

Reference uploads are session-only and do not modify server files.
Company data is bundled for the demo; real production data would require
authentication, authorization, managed storage and durable audit records.

## Supplied-source grounding

Forty-five reference passages are copied unaltered from the four numbered Gallup
PDFs supplied with the assignment, with document title and page (those handouts
state they may be copied for individual use and may not be altered, so they are
quoted, never rewritten; `scripts/check-gallup-verbatim.mjs` verifies this
against the PDF text). The other fifteen passages are team-written: 9 summaries of
those handouts, labelled "Team summary" with the handout and page they
summarize, and 6 demo policies. The PDFs themselves are not
included. The full case brief and rubric guided feature scope;
the narrower consulting exercise informed the engagement-to-outcome workflow.
Paraphrased judge Q&A informed concern assessment, option comparison, decision
capture and implementation follow-through.

## Validation

- `npm test`: independent worked examples for metric formulas and scenarios,
  missing/zero boundaries, survey suppression, SQL/aggregation reconciliation,
  parameter binding and read-only execution, question routing, retrieval, plan
  dates, fit constraints, decision capture, review validation and ordering,
  legacy browser-storage preservation, delayed imports, historical result
  windows, calendar output and export escaping.
- `scripts/validate_data.py`: workforce roll-forwards, employment-event counts,
  replacement-cost reconciliation, survey/raw-response reconciliation, unique
  keys, dates, hours, outcome bounds and SQLite integrity.
- `npm run build`: production compilation.
- Browser verification covers live UI workflows and responsive layouts.

## Deploy

```sh
vercel deploy --prod
```

GitHub Actions validates data, runs behavioral tests and builds the application
on pushes to `main` and pull requests.

Environment variables belong in Vercel or ignored local `.env` files. Commit
only `.env.example`. Vercel credentials and checkout-local project identity in
`.vercel/` are excluded from Git.

## Repository layout

| Path | Contents |
|---|---|
| `app/` | Next.js routes: dashboard, AI settings and the API endpoints |
| `components/` | React UI (dashboard, intervention builder, plan follow-through, board report) |
| `lib/` | Analytics, analyst agent, retrieval, AI provider/session and export logic |
| `data/` | Source CSVs, generated datasets, guidance library and embeddings |
| `public/` | Landing and login pages, brand assets, SQLite database and CSV downloads |
| `scripts/` | Data build and validation, embedding build, Gallup quote check |
| `tests/` | `npm test` suite (Node test runner) |
| `eval/` | AI evaluation sets, runners, results and [scorecard](eval/SCORECARD.md) |
| `docs/` | [NIST AI RMF mapping](docs/nist-ai-rmf-mapping.md) |

## Documentation

- [Presentation walkthrough](DEMO_GUIDE.md)
- [Evaluation scorecard](eval/SCORECARD.md)
- [NIST AI RMF mapping](docs/nist-ai-rmf-mapping.md)

## Acknowledgments

- **Meredith** — UI suggestions behind the December 2026 interface update (after
  26 November): the headline banner on the District and School Overview pages,
  plainer subtitles and ranked-table wording, the next-conversation card, evenly
  split Retention Planning boxes, and matching download buttons.
