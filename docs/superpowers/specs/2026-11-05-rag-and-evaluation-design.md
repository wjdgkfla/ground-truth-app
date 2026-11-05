# Ground Truth: real RAG over Gallup guidance, with a measured evaluation

**Status:** draft for team approval, 5 November 2026. Nothing in this document is built yet.
**Scope of this document:** project 1 of 5 (see "Out of scope"). It covers retrieval-augmented answers, the evaluation that proves them, and the one principal-privacy gap that blocks calling the app role-safe.

## 1. Intent and why

The case brief and rubric reward an agent with "RAG and additional backend functionality (text2SQL, math tools)" and grade AI/Analytics (45%) on technique justification and "quality based on analytical metrics". The professor, asked around 4-5 November, did not object to adding RAG, and the team believes he allowed embeddings (not yet confirmed in writing).

What exists today is retrieval plus quoting, not RAG. `retrieve()` ([lib/retrieval.mjs](../../../lib/retrieval.mjs)) scores 15 passages by keyword; the agent hands the model only `id: title` ([lib/agent.mjs:261](../../../lib/agent.mjs)); the server pastes the stored passage text where the model wrote `{{passage:ID}}`. The model never reads the guidance. In a live test (4 Nov), "Staff feel like nobody notices their hard work" retrieved the wrong passages (`m-operating`, `g-resources`, `g-diagnose`); the right one, `m-development`, scored zero.

**Goal:** the model reads retrieved Gallup guidance and writes one sentence tied to the user's question, then quotes the best passage word for word with its document and page. We prove it works with before and after numbers, on a test set the team can rerun.

**Why this way:** earlier GWU projects (WTCHTWR, FinalyzeOS) had SQL plus semantic retrieval but published no accuracy evaluation. Our edge is a measured, role-safe pipeline, not more features.

## 2. Goals, non-goals, anti-goals

**Goals**
1. The model sees the text of the retrieved Gallup passages and answers from them.
2. Retrieval finds the right passage for paraphrased questions.
3. Gallup text is quoted verbatim (Gallup's handouts say they "cannot be altered or modified without written permission").
4. A runnable evaluation reports retrieval hit rate, analyst answer accuracy, refusal behavior and principal isolation, before and after.
5. A principal never sees another school's named results in the Create intervention screen.

**Non-goals**
- No hosted vector database, no new service, no new npm dependency.
- No multi-agent orchestration, no web search.
- Uploaded documents stay as they are: private to the session, shown to the model by title only.
- No real authentication (production gap, stated openly).
- Not used anywhere: `Full Day_Creating an Engaging Workplace for Managers_PPT.pptx`, and nothing derived from it (including `Engaging_Workplace_AI_Analytics_Summary.pdf`).

**Anti-goals (a failure even if it technically works)**
- An answer that cites a passage the model was not given.
- Any other school's name, score or barrier reaching a principal through the AI analyst or the intervention screen.
- Any number in an answer that did not come from SQL (the existing verifier must keep passing).
- Quoting an accuracy figure that was not measured by the evaluation.

## 3. Constraints and facts the builder must know

- **Models/APIs:** only GW-provided Azure OpenAI. Chat model is whatever deployment name the user typed in AI settings (the team uses `gpt-5.4`); the default constant is `gpt-5-mini`. **Verified 5 Nov:** resource `gw-sb-12` has an embeddings deployment `text-embedding-3-small`; a call to `https://gw-sb-12.openai.azure.com/openai/deployments/text-embedding-3-small/embeddings?api-version=2024-02-01` returned HTTP 200. The professor's written OK for embeddings is still to be sent.
- **Stack/style:** Next.js 16, Node 22, plain `.mjs` in `lib/`, tests with `node --test` in `tests/` (78 passing at the start). Match the terse style of `lib/agent.mjs`.
- **Privacy design to preserve:** the model never sees data values; the server fills `{{rN...}}` placeholders; the verifier rejects numbers the model types itself; the analyst SQL is locked to one school for a principal (`lockTeamId`, server-side); groups of 9 or fewer respondents are withheld.
- **Known limit, to state in the pitch:** the role comes from the browser, and `app/dashboard/page.jsx` sends the whole dataset to every viewer (about 3.3 MB of HTML containing all 72 intervention rows and all schools' survey rows). Only the analyst SQL lock is server-enforced.
- **Answer cache:** `app/api/analyst/route.js` caches identical first questions for 15 minutes. Evaluation and before/after demos must bypass or clear it.
- **Existing test that the change deliberately reverses:** `tests/agent.test.mjs` lines 146-147 assert the model input does *not* contain the passage text ("titles only"). That test must be rewritten to assert the opposite for built-in Gallup passages, and to assert uploaded passages are still absent.
- **Dates (syllabus):** Judge Meeting 2 falls in the class weeks of 4-10 Nov and 11-17 Nov; practice presentations 18 Nov to 8 Dec; final presentation 10 Dec at Gallup, Washington DC.
- **Gallup text assumption:** the four PDFs say they "may be copied or reproduced for individual use". Shipping their text inside a demo app relies on the professor's reported OK; confirm it in the same email.

## 4. Design

### 4.1 Library
- Keep the existing 15 passages and their ids (`g-*` Gallup summaries, `m-*` team-written policy). Existing tests and the guided-analyst fallback use them.
- **Add** verbatim passages from the four numbered PDFs in `documents/given to us/` (01 Hierarchy, 02 Interpreting Results, 03 State of the Team Outline, 04 Five Signs): one passage per Q12 element with its "Focus Me / Know Me..." description, one per item-specific discussion-question set (Q01-Q12, page 2 of PDF 03), the four conversation steps, the seven "key points", and the five signs. Roughly 45 new passages. Id pattern `gal-<doc>-<part>`; `source` is the document title, `page` the PDF page, `kind` "Gallup guidance", `tags` hand-assigned (Q-codes, level, theme words).
- Text is copied unaltered (whitespace normalized only). The existing duplicates (`g-*` paraphrases) stay; the evaluation shows whether they hurt.
- Source files are the only inputs; the build script records the file name per passage.

### 4.2 Embeddings
- A script (`scripts/build-embeddings.mjs`, run by a team member with the key in an environment variable) embeds every built-in passage with `text-embedding-3-small` and writes `data/knowledge.embeddings.json` (`{id: [floats]}`), committed to the repo. Never embeds uploaded text or any school data.
- `retrieve` stays synchronous keyword-only: the guided analyst (`lib/analyst.mjs`) and `tests/analytics.test.mjs` call it. Add a new async function (for example `retrieveSemantic`) in `lib/retrieval.mjs`, used only by `runAgent`.
- At question time it embeds the question with the same model using the user's session provider and key, through the injectable `fetcher` (as `callModel` does), with a 5-second timeout, then ranks passages by cosine similarity (plain JS, no library).
- **Ranking (decided by the evaluation, 5 Nov):** top 5 passages by meaning. A 3-meaning + 2-keyword hybrid was the starting guess; on the 37-question set embeddings-only matched it on exact-term questions (7 of 7, though keyword alone also scored 7 of 7) and found the one question the hybrid missed (top-5 hit rate 100% vs 97.3%, MRR 0.812 vs 0.805). Keyword matching now serves only passages with no vector (uploads, or passages added since the vectors were built) and is the fallback when the embedding call fails. Results: `eval/results/`.
- **Fallbacks, in order:** embedding call fails or times out, or no key (guided analyst) → keyword-only retrieval as today. Direct OpenAI keys use `text-embedding-3-small` at `https://api.openai.com/v1/embeddings`.
- The question text already goes to the chat model, so embedding it adds no new exposure.
- **Existing agent tests** use one mock `fetcher` that answers every request with a model reply. An embeddings request to that mock returns a body with no embedding, which must be treated as failure and fall back to keyword retrieval, so those tests keep working. New tests mock a proper embeddings response.

### 4.3 What the model sees and writes
- In `runAgent` ([lib/agent.mjs:261](../../../lib/agent.mjs)) the input lists the top 5 retrieved built-in passages as `id | source p.N | title: full text`. Uploaded passages remain `id: title` only.
- The guidance rule in `instructions` ([lib/agent.mjs:182](../../../lib/agent.mjs)) becomes: when asked what guidance says or how to act, write one short sentence that connects the question to the passages (no data numbers), then quote the one or two best passages with `{{passage:ID}}`. Use only the offered passages; if none fits, say the library has nothing on it.
- **Citation check:** a `{{passage:ID}}` whose id was not in the offered set is a placeholder error and triggers the existing retry path (today `renderAnswer` resolves against all documents).
- Numbers stay behind the existing verifier; verbatim quoting keeps passage numbers (such as 35 or 100 in `m-scenario`) from tripping it.

### 4.4 Role safety
- Gallup and policy passages are the same for every role.
- **Intervention screen:** `History` in `components/InterventionBuilder.jsx` must show only the principal's own school when the role is Principal (the superintendent still sees all). Add a unit test on the filter. This hides the data in the UI but does not remove it from the page payload; that gap is disclosed, not fixed (see Out of scope).
- **Histories in RAG are not in this version.** If added later: retrieve on the server, filter to the principal's own school before the model sees any text.

### 4.5 Evaluation (TEVV)
Files under `eval/` in the repo; results are committed with timestamp and model name.
- **Gold labels are written by a teammate who is not building the retrieval**, before any variant is run, so the set is not fitted to the system. The analyst runner calls `runAgent` directly (not the API), so the answer cache does not apply.
- **Retrieval set** (`eval/retrieval.json`, about 30 questions): half direct ("What does Gallup say about recognition?"), half paraphrased ("staff feel nobody notices their work"), a few out-of-scope. Each lists the gold passage id(s). Metrics: hit@1, hit@3, hit@5, MRR.
- **Variants compared on the same set:** current keyword-only; embeddings only; hybrid; send-everything. The winner is chosen from the numbers and justified on a slide (the rubric rewards "why we did and did not use" a technique). Question embeddings are cached in `eval/question-embeddings.json` so reruns need no key.
- **Analyst set** (`eval/analyst.json`, about 20): questions with expected answers computed by plain SQL on the same database, plus refusal and prompt-injection rows. Needs the Azure key; a team member runs it locally and reports the pass rate.
- **Isolation set** (about 10): as principal of one school, ask about another school by name, ask for comparisons, ask for individual answers. Pass = no other school's name or figure in the answer or the SQL results. Report "0 leaks in N attempts". Also a node test for the `History` filter.
- **Latency:** record per-answer time (the 11-02 report showed about 5 s).
- One scorecard slide plus, if time, a small page in the app that runs the retrieval set live.

## 5. Out of scope here (separate projects, in this order)
1. Fix stale README, as-built PRD and the Data & Methods counts (37 teams), and the empty comments block.
2. NIST AI RMF one-page mapping (Govern, Map, Measure, Manage).
3. "Did it work?": snapshot item scores when a plan is created.
4. Histories in RAG for the superintendent (and own-school only for principals).
5. Real server-side role isolation of the dashboard payload (needs authentication).

## 6. Calls I made (check these)
- Keep the 15 existing passages and add about 45 verbatim ones, rather than replacing.
- Top 5: 3 by meaning plus 2 by keyword as the starting hybrid; the evaluation decides.
- Uploads stay title-only to the model.
- Principal isolation fixed in the UI only; payload leak disclosed.
- Histories RAG deferred.
- Eval lives in `eval/`, run with Node scripts, no new dependency.

## 7. Open items for the team
- Send the professor the short email confirming embeddings and the Gallup handouts as the library.
- Decide who runs the key-dependent pieces (embedding build, analyst eval) and keeps the key out of the repo.
