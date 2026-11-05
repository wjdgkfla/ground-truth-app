# RAG over Gallup Guidance, with Measured Evaluation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The AI analyst reads retrieved Gallup guidance and quotes it word for word, retrieval handles paraphrases through embeddings, a principal never sees other schools' histories, and a rerunnable evaluation proves all of it with before and after numbers.

**Architecture:** Keep keyword `retrieve()` for the guided analyst; add an async hybrid retriever (top meaning matches plus top keyword matches) used only by `runAgent`. Passage vectors are precomputed into a committed JSON file; the question is embedded per request with the user's session key, with keyword fallback on any failure. The model now receives built-in passage text (uploads stay title-only) and may cite only passages it was offered. Evaluation scripts live in `eval/` and write dated result files.

**Tech Stack:** Next.js 16, Node 22 `.mjs`, `node:test`, `node:sqlite`, Azure OpenAI (GW resource `gw-sb-12`), `pdftotext` (already installed, `/mingw64/bin/pdftotext`) for the verbatim check only.

**Spec:** `docs/superpowers/specs/2026-11-05-rag-and-evaluation-design.md`

## Global Constraints

- Work on branch `rag-eval` created from `main`. Commit after each task. Never push.
- No new npm dependency. Match the terse style of `lib/agent.mjs`.
- Only GW-provided Azure OpenAI. Embeddings deployment `text-embedding-3-small`, api-version `2024-02-01`, endpoint `https://gw-sb-12.openai.azure.com/`.
- Keys are never written to the repo. Scripts read `AZURE_KEY` (and optional `AZURE_MODEL`, default `gpt-5.4`) from the environment. The user runs key-dependent steps in their own terminal (Command Prompt syntax: `set AZURE_KEY=...`).
- The model never sees data values. Numbers in answers come only from SQL placeholders; the existing verifier (`literalNumbers`) must keep passing.
- Gallup passages are copied unaltered from the four numbered PDFs in `C:\Users\wjdgk\Desktop\Capstone\documents\given to us\` (01–04). `Full Day_Creating an Engaging Workplace for Managers_PPT.pptx` and `Engaging_Workplace_AI_Analytics_Summary.pdf` are not used anywhere.
- Uploaded documents (`kind: 'Uploaded document'`) reach the model by `id: title` only.
- A principal (`lockTeamId` set) must never receive another school's name, score or barrier.
- `retrieve(query, documents, count=3)` keeps its signature and behavior.
- No accuracy figure goes in any doc or slide unless it came from an `eval/results/` file.

## Review Focus

1. **The embedding call fails, times out or returns a body without `data`** (including the existing agent test mock, which answers every URL with a model reply): the answer must still come back, using keyword retrieval. Pinned in Task 3 and Task 5.
2. **An uploaded document matches the question better than any built-in passage:** its text must still never appear in the model input. Pinned in Task 5.
3. **The model cites a real passage id that was not offered for this question:** it must be treated as a placeholder error and retried, never rendered. Pinned in Task 5.
4. **A principal whose school has no history for the chosen action:** the screen shows the existing "No implementation history" message, not other schools. Pinned in Task 6.
5. **A passage is added to `knowledge.json` without regenerating vectors:** retrieval must not crash, the passage stays reachable by keyword, and a test flags the stale file. Pinned in Task 3 and Task 4.

---

### Task 1: Retrieval test set and keyword baseline

**Files:**
- Create: `eval/retrieval.json`, `eval/metrics.mjs`, `eval/run-retrieval.mjs`, `eval/results/` (result files committed)
- Test: `tests/eval.test.mjs`

**Interfaces:**
- Produces: `retrievalMetrics(cases, rank) -> Promise<{n, hit1, hit3, hit5, mrr, byKind:{direct:{n,hit3}, paraphrase:{n,hit3}}, misses:[{q, got:string[]}]}>` in `eval/metrics.mjs`. `cases` is `[{q, kind:'direct'|'paraphrase', gold:string[]}]`; `rank(q)` returns (or resolves to) an ordered array of passage ids. A case is a hit at k when any of its first k ids is in `gold`. MRR uses the first gold id's rank (0 if none in the ranking). Rates are 0–1, rounded to 3 decimals.
- Produces: CLI `node eval/run-retrieval.mjs --variant keyword|embedding|hybrid --library original|full`. `original` = documents whose id does not start with `gal-`. Writes `eval/results/retrieval-<variant>-<library>-<YYYY-MM-DD>.json` (`{variant, library, date, metrics}`) and prints hit@1/3/5 and MRR, overall and by kind. This task implements `keyword` only; Tasks 3–4 make the other two work.

- [ ] **Step 0: Create the branch** — `git switch -c rag-eval`

- [ ] **Step 1: Write the failing test** in `tests/eval.test.mjs`

```js
test('retrievalMetrics counts hits at 1, 3 and 5 and mean reciprocal rank',async()=>{
  const cases=[{q:'a',kind:'direct',gold:['x']},{q:'b',kind:'paraphrase',gold:['y','z']},{q:'c',kind:'paraphrase',gold:['w']}];
  const ranks={a:['x','p'],b:['p','q','z'],c:['p','q','r','s','t','w']};
  const m=await retrievalMetrics(cases,q=>ranks[q]);
  assert.equal(m.n,3);assert.equal(m.hit1,0.333);assert.equal(m.hit3,0.667);assert.equal(m.hit5,0.667);
  assert.equal(m.mrr,0.5);// (1 + 1/3 + 1/6) / 3
  assert.deepEqual(m.byKind.paraphrase,{n:2,hit3:0.5});assert.deepEqual(m.misses.map(x=>x.q),['c']);
});
```

- [ ] **Step 2: Run it to verify it fails** — `node --test tests/eval.test.mjs` → FAIL (module not found).

- [ ] **Step 3: Implement `retrievalMetrics` in `eval/metrics.mjs`** (a miss = not a hit at 5).

- [ ] **Step 4: Run it to verify it passes** — `node --test tests/eval.test.mjs` → PASS.

- [ ] **Step 5: Write `eval/retrieval.json`** — 30 cases: 15 `direct`, 15 `paraphrase`, spread across all 12 Q12 items and the conversation and interpretation topics. Each `gold` lists every acceptable id from both libraries: the existing ids (`g-*`, `m-*` in `data/knowledge.json`) and the planned new ids from Task 2 (exact list there). Must include `{"q":"Staff feel like nobody notices their hard work. What should principals do?","kind":"paraphrase","gold":["m-development","gal-hier-q04","gal-sott-q04"]}`.

- [ ] **Step 6: Implement `eval/run-retrieval.mjs` for `--variant keyword`** using `retrieve(q, docs, 5)` from `lib/retrieval.mjs` and `loadKnowledge()` from `lib/server-data.mjs`.

- [ ] **Step 7: STOP — teammate review of gold labels.** A teammate who is not building the retrieval reviews `eval/retrieval.json` and edits the gold lists. Do not continue until the user confirms the review is done.

- [ ] **Step 8: Record the baseline** — `node eval/run-retrieval.mjs --variant keyword --library original` → writes the result file. Expected: paraphrase hit@3 well below direct (the live miss above is in the set).

- [ ] **Step 9: Commit** — `git add eval tests/eval.test.mjs && git commit -m "Add retrieval test set, metrics and keyword baseline"`

---

### Task 2: Verbatim Gallup passages

**Files:**
- Modify: `data/knowledge.json` (append 45 passages; keep all 15 existing entries unchanged)
- Create: `scripts/check-gallup-verbatim.mjs`
- Test: `tests/knowledge.test.mjs`; possibly `tests/analytics.test.mjs:85`

**Interfaces:**
- Produces these exact ids (Task 1's gold labels and Task 5 tests rely on them):
  - `gal-hier-basic`, `gal-hier-individual`, `gal-hier-teamwork`, `gal-hier-growth` — PDF 01 page 1, one per level with its Q-items.
  - `gal-hier-q01` … `gal-hier-q12` — PDF 01 page 2, item statement plus its "Focus Me / Free Me … / Challenge Me" description.
  - `gal-interp-grandmean` — PDF 02 page 1, GrandMean, strengths and opportunities questions.
  - `gal-interp-k1` … `gal-interp-k7` — PDF 02 page 2, the seven key points, in order.
  - `gal-sott-step1` … `gal-sott-step4` — PDF 03 page 1, the four conversation steps with their questions.
  - `gal-sott-q01` … `gal-sott-q12` — PDF 03 page 2, item-specific discussion questions.
  - `gal-five-1` … `gal-five-5` — PDF 04 pages 1–2, the five signs.
- Each entry: `{id, title, source, page, kind:"Gallup guidance", tags:[...], text}`. `source` is exactly one of `Gallup Employee Engagement Hierarchy`, `Interpreting Your Engagement Results`, `State of the Team Conversation Outline`, `Five Signs of an Effective State of the Team Conversation`. `tags` include the Q-code(s) (for example `"Q04"`), the level name and two or three theme words.

- [ ] **Step 1: Write the failing test** in `tests/knowledge.test.mjs`

```js
test('The library keeps the original 15 passages and adds 45 verbatim Gallup passages',()=>{
  const docs=loadKnowledge(),ids=docs.map(d=>d.id),gal=docs.filter(d=>d.id.startsWith('gal-'));
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ['g-hierarchy','g-plan','g-review','m-development','m-scenario'])assert.ok(ids.includes(id),id);
  assert.equal(gal.length,45);
  for(const d of gal){
    assert.ok(SOURCES.includes(d.source),d.id);assert.ok([1,2].includes(d.page),d.id);assert.equal(d.kind,'Gallup guidance');
    assert.ok(d.text.length>20&&d.text.length<=1500,d.id);assert.ok(Array.isArray(d.tags)&&d.tags.length,d.id);
  }
  assert.match(docs.find(d=>d.id==='gal-sott-q04').text,/recognition or praise/i);
});
```

- [ ] **Step 2: Run it to verify it fails** — `node --test tests/knowledge.test.mjs` → FAIL (45 expected, 0 found).

- [ ] **Step 3: Add the 45 passages to `data/knowledge.json`**, copying text from the PDFs unaltered (whitespace collapsed only).

- [ ] **Step 4: Implement `scripts/check-gallup-verbatim.mjs <txt-dir>`** — reads `01…04` `.txt` files produced by `pdftotext`, normalizes both sides (collapse whitespace, curly quotes to straight, drop soft hyphens), prints every `gal-*` id whose text is not a substring of its source file, exits 1 if any.

- [ ] **Step 5: Run the verbatim check**

```bash
mkdir -p "$TEMP/gallup-txt" && for f in "/c/Users/wjdgk/Desktop/Capstone/documents/given to us/"0[1-4]_*.pdf; do pdftotext "$f" "$TEMP/gallup-txt/$(basename "${f%.pdf}").txt"; done && node scripts/check-gallup-verbatim.mjs "$TEMP/gallup-txt"
```

Expected: no ids printed, exit 0. If a two-column page reorders text, fix the passage to match the PDF reading order, never loosen the check.

- [ ] **Step 6: Run the whole suite** — `npm test`. If `tests/analytics.test.mjs:85` now fails because a `gal-sott-step*` passage outranks `g-plan`/`g-review`, add `gal-sott-step3` and `gal-sott-step4` to that test's accepted ids. Nothing else may change. Expected: all pass.

- [ ] **Step 7: Commit** — `git add data/knowledge.json scripts/check-gallup-verbatim.mjs tests && git commit -m "Add verbatim Gallup guidance passages with source and page"`

---

### Task 3: Hybrid semantic retrieval

**Files:**
- Modify: `lib/retrieval.mjs` (add exports; leave `retrieve` untouched), `lib/ai-provider.mjs` (two constants)
- Test: `tests/retrieval.test.mjs`

**Interfaces:**
- Produces in `lib/ai-provider.mjs`: `EMBEDDING_DEPLOYMENT='text-embedding-3-small'`, `EMBEDDING_API_VERSION='2024-02-01'`.
- Produces in `lib/retrieval.mjs`:
  - `embed(texts:string[], session:{provider,apiKey,endpoint}, fetcher=fetch) -> Promise<number[][]>`. Azure: `POST ${azureEndpoint(session.endpoint)}openai/deployments/${EMBEDDING_DEPLOYMENT}/embeddings?api-version=${EMBEDDING_API_VERSION}`, header `api-key`, body `{input:texts}`. OpenAI: `POST https://api.openai.com/v1/embeddings`, `Authorization: Bearer`, body `{model:EMBEDDING_DEPLOYMENT,input:texts}`. Both: `redirect:'error'`, `signal:AbortSignal.timeout(5000)`. Throws unless the response is ok and `data` is an array of `texts.length` items; returns the embeddings ordered by `index`.
  - `cosine(a:number[], b:number[]) -> number`.
  - `mergeRankings(vector:doc[], keyword:doc[], count=5, keywordSlots=2) -> doc[]` — `[...vector.slice(0,count-keywordSlots), ...keyword, ...vector]`, de-duplicated by `id` keeping first occurrence, then `.slice(0,count)`. This guarantees the top meaning matches survive even with zero keyword score (reciprocal rank fusion does not: a passage absent from the keyword list loses to weak keyword matches, which is exactly the paraphrase case).
  - `retrieveSemantic(query, documents, {session, fetcher=fetch, vectors={}, count=5}) -> Promise<{passages:doc[], method:'hybrid'|'keyword'}>`. Keyword (`retrieve(query, documents, count)`) when `session` is missing, `vectors` is empty or `embed` throws. Otherwise `mergeRankings(vectorRanking, retrieve(query, documents, count), count)`, where `vectorRanking` is the documents that have a vector, sorted by cosine to the question vector, descending.

- [ ] **Step 1: Write the failing tests** in `tests/retrieval.test.mjs`

```js
const docs=[{id:'rec',title:'Recognition routines',tags:['Q04'],text:'Praise good work weekly.'},
            {id:'res',title:'Resources',tags:['Q02'],text:'Equipment and planning time for staff.'},
            {id:'novec',title:'Staff planning guide',tags:[],text:'Planning time for staff.'}];
const vectors={rec:[1,0],res:[0,1]},session={provider:'azure',apiKey:'k'.repeat(32),endpoint:'https://gw-sb-12.openai.azure.com/'};
const embFetch=vec=>async()=>({ok:true,json:async()=>({data:[{index:0,embedding:vec}]})});

test('cosine is 1 for the same direction and 0 for orthogonal',()=>{assert.equal(cosine([2,0],[1,0]),1);assert.equal(cosine([1,0],[0,1]),0);});
test('mergeRankings keeps the top meaning matches and adds the top keyword matches',()=>{
  const [a,b,c,d,x,y]=['a','b','c','d','x','y'].map(id=>({id}));
  assert.deepEqual(mergeRankings([a,b,c,d],[x,a,y],4).map(v=>v.id),['a','b','x','y']);
  assert.deepEqual(mergeRankings([a,b],[],4).map(v=>v.id),['a','b']);
});
test('A paraphrase with no shared words reaches the right passage through its vector',async()=>{
  const r=await retrieveSemantic('nobody notices their hard work',docs,{session,vectors,fetcher:embFetch([0.9,0.1])});
  assert.equal(r.method,'hybrid');assert.equal(r.passages[0].id,'rec');
});
test('A failed, thrown or malformed embedding call falls back to keyword retrieval',async()=>{
  for(const fetcher of [async()=>({ok:false,json:async()=>({})}),async()=>{throw new Error('down');},async()=>({ok:true,json:async()=>({output:[]})})]){
    const r=await retrieveSemantic('planning time for staff',docs,{session,vectors,fetcher});
    assert.equal(r.method,'keyword');assert.deepEqual(r.passages.map(d=>d.id),retrieve('planning time for staff',docs,5).map(d=>d.id));
  }
});
test('Without a session or vectors, retrieval is keyword-only',async()=>{
  assert.equal((await retrieveSemantic('planning',docs,{vectors})).method,'keyword');
  assert.equal((await retrieveSemantic('planning',docs,{session})).method,'keyword');
});
test('A passage with no vector is still found by keyword in hybrid mode',async()=>{
  const r=await retrieveSemantic('staff planning guide',docs,{session,vectors,fetcher:embFetch([0,1])});
  assert.ok(r.passages.some(d=>d.id==='novec'));
});
test('Azure embedding requests use the GW deployment, api-version and api-key header',async()=>{
  let seen;await embed(['q'],session,async(url,o)=>{seen={url,o};return {ok:true,json:async()=>({data:[{index:0,embedding:[1]}]})};});
  assert.equal(seen.url,'https://gw-sb-12.openai.azure.com/openai/deployments/text-embedding-3-small/embeddings?api-version=2024-02-01');
  assert.equal(seen.o.headers['api-key'],session.apiKey);assert.deepEqual(JSON.parse(seen.o.body),{input:['q']});
});
```

- [ ] **Step 2: Run them to verify they fail** — `node --test tests/retrieval.test.mjs` → FAIL (exports missing).

- [ ] **Step 3: Implement the constants and the four functions** with the signatures above.

- [ ] **Step 4: Run them to verify they pass** — `node --test tests/retrieval.test.mjs` → PASS; then `npm test` → all pass.

- [ ] **Step 5: Commit** — `git add lib/retrieval.mjs lib/ai-provider.mjs tests/retrieval.test.mjs && git commit -m "Add hybrid embedding and keyword retrieval with keyword fallback"`

---

### Task 4: Passage and question vectors, loader and route wiring

**Files:**
- Create: `scripts/build-embeddings.mjs`, `data/knowledge.embeddings.json`, `eval/question-embeddings.json`
- Modify: `lib/server-data.mjs` (add `loadEmbeddings`), `app/api/analyst/route.js:39` (pass `embeddings`), `eval/run-retrieval.mjs` (enable `embedding` and `hybrid`)
- Test: `tests/retrieval.test.mjs`

**Interfaces:**
- Consumes: `embed` (Task 3).
- Produces: `loadEmbeddings() -> {[id:string]: number[]}` in `lib/server-data.mjs`, cached like `loadKnowledge`, returning `{}` when `data/knowledge.embeddings.json` is missing. File shape: `{model, apiVersion, createdAt, vectors:{id:[floats rounded to 6 decimals]}}`; the loader returns `vectors`.
- Produces: `node scripts/build-embeddings.mjs` (all built-in passages, batches of 16) and `node scripts/build-embeddings.mjs --questions` (every `q` in `eval/retrieval.json` → `eval/question-embeddings.json` as `{q: vector}`). Both use the session `{provider:'azure', endpoint:'https://gw-sb-12.openai.azure.com/', apiKey:process.env.AZURE_KEY}` and exit with a plain message if `AZURE_KEY` is unset.
- Produces: `runAgent` is called with `embeddings: loadEmbeddings()` from the route; `runAgent` accepts it in Task 5 (passing an unknown option now is harmless).
- `eval/run-retrieval.mjs`: `embedding` ranks by cosine using the cached question vector; `hybrid` uses `retrieveSemantic` with a fetcher that serves the cached question vector (so reruns need no key).

- [ ] **Step 1: Write the failing test** (append to `tests/retrieval.test.mjs`)

```js
test('Every built-in passage has a 1536-number vector, so the embeddings file is not stale',()=>{
  const v=loadEmbeddings();
  for(const d of loadKnowledge())assert.equal(v[d.id]?.length,1536,`missing or stale vector: ${d.id}`);
});
```

- [ ] **Step 2: Run it to verify it fails** — `node --test tests/retrieval.test.mjs` → FAIL (`loadEmbeddings` missing).

- [ ] **Step 3: Implement `loadEmbeddings` and `scripts/build-embeddings.mjs`.** Wire `embeddings:loadEmbeddings()` into the `runAgent` call at `app/api/analyst/route.js:39`.

- [ ] **Step 4: STOP — the user runs the key steps** in their own Command Prompt, in the repo folder:

```bat
set AZURE_KEY=paste-your-key-here
node scripts/build-embeddings.mjs
node scripts/build-embeddings.mjs --questions
```

Expected: `data/knowledge.embeddings.json` with 60 vectors and `eval/question-embeddings.json` with 30. Confirm no key text appears in either file: `git grep -n "%AZURE_KEY%\|api-key" data eval` → no matches.

- [ ] **Step 5: Run the tests** — `npm test` → all pass.

- [ ] **Step 6: Enable and run the retrieval variants**

```bash
node eval/run-retrieval.mjs --variant keyword --library full
node eval/run-retrieval.mjs --variant embedding --library full
node eval/run-retrieval.mjs --variant hybrid --library full
```

Expected: three new result files; hybrid paraphrase hit@3 at or above keyword's. Report the numbers as measured, whatever they are.

- [ ] **Step 7: Commit** — `git add scripts/build-embeddings.mjs data/knowledge.embeddings.json eval lib/server-data.mjs app/api/analyst/route.js tests && git commit -m "Precompute guidance vectors and run embedding retrieval variants"`

---

### Task 5: The model reads built-in guidance and cites only what it was offered

**Files:**
- Modify: `lib/agent.mjs` — `runAgent` signature (line 256), retrieval and input (lines 260–263), placeholder help (line 162), guidance rule (line 182), passage resolution in `runAnswer` (lines 232–234)
- Test: `tests/agent.test.mjs` (rewrite the test at lines 144–148; add three)

**Interfaces:**
- Consumes: `retrieveSemantic` (Task 3), `loadEmbeddings` output passed as `embeddings` (Task 4).
- Produces: `runAgent({..., embeddings={}, passageCount=5})`. The result object gains `retrieval:{method, offered:string[]}` (passed through `finish`) for the evaluation.
- Input format: built-in passage line `${id} | ${source} p.${page} | ${title}: ${text}`; uploaded passage line `${id}: ${title}`; lines joined with `\n` under the heading `Guidance passages for this question:` (or `none`).
- Citation rule: only offered passages resolve. Pass `ctx.documents.filter(d=>ctx.offered.has(d.id))` to `renderAnswer` and to the `ctx.sources` lookup, so an unoffered id produces the existing `unknown passage id` error and the existing retry.
- Exact copy for line 162: `  {{passage:ID}}          full text of a guidance passage, quoted word for word`
- Exact copy for the line 182 rule: `- Guidance: each question lists guidance passages with their text. When asked what guidance says or how to act, write one short sentence linking the question to the guidance (no data numbers), then quote the one or two most relevant passages with {{passage:ID}}. Use only passage ids listed for this question. If none fits, say the guidance library has nothing on this. Otherwise do not mention them.`

- [ ] **Step 1: Rewrite and add tests** in `tests/agent.test.mjs`

```js
test('The model reads built-in guidance text, so a quote takes one model call',async()=>{
  const {result,sent}=await run('What does the guidance say about action plans?',[answer({template:'From the guidance: {{passage:g-plan}}'})]);
  assert.equal(sent.length,1);assert.ok(JSON.stringify(sent[0].input).includes(documents.find(d=>d.id==='g-plan').text));
  assert.deepEqual(result.sources.map(s=>s.id),['g-plan']);assert.equal(result.retrieval.method,'keyword');
});
test('Uploaded passages reach the model by title only',async()=>{
  const up={id:'up1',title:'Staffing escalation',source:'Operations note',page:1,kind:'Uploaded document',tags:['staffing','escalation'],text:'SECRET-UPLOAD-TEXT staffing escalation policy'};
  const {sent}=await run('What does the staffing escalation policy say?',[answer({template:'{{passage:up1}}'})],{documents:[...documents,up]});
  const input=JSON.stringify(sent[0].input);assert.match(input,/up1: Staffing escalation/);assert.ok(!input.includes('SECRET-UPLOAD-TEXT'));
});
test('A citation outside the offered passages is rejected and retried',async()=>{
  const never={id:'never',title:'Unrelated',source:'x',page:1,kind:'Gallup guidance',tags:[],text:'zzz'};
  const {result,sent}=await run('What does the guidance say about action plans?',[answer({template:'{{passage:never}}'}),answer({template:'{{passage:g-plan}}'},'c2')],{documents:[...documents,never]});
  assert.equal(sent.length,2);assert.deepEqual(result.sources.map(s=>s.id),['g-plan']);
});
test('With vectors, a paraphrase brings the right passage text to the model',async()=>{
  const sent=[],vec=id=>id==='m-development'?[1,0]:[0,1];
  const fetcher=async(url,o)=>url.includes('/embeddings')
    ?{ok:true,json:async()=>({data:[{index:0,embedding:[1,0]}]})}
    :(sent.push(JSON.parse(o.body)),{ok:true,json:async()=>({output:answer({template:'{{passage:m-development}}'})})});
  const embeddings=Object.fromEntries(documents.map(d=>[d.id,vec(d.id)]));
  const result=await runAgent({message:'Staff feel nobody notices their hard work. What should principals do?',session,data,db,documents,embeddings,fetcher});
  assert.equal(result.retrieval.method,'hybrid');assert.ok(JSON.stringify(sent[0].input).includes(documents.find(d=>d.id==='m-development').text));
});
```

The existing mock in this file answers embedding requests with a model reply, so every other test exercises the keyword fallback (Review Focus 1).

- [ ] **Step 2: Run them to verify the new ones fail** — `node --test tests/agent.test.mjs` → the four tests above FAIL; the rest PASS.

- [ ] **Step 3: Implement the `runAgent`, input, copy and `runAnswer` changes** as specified in Interfaces. `session` here is the agent session; its `provider`, `apiKey` and `endpoint` are what `embed` needs.

- [ ] **Step 4: Run the suite** — `npm test` → all pass (including every refusal, verifier and isolation test already in `tests/agent.test.mjs`).

- [ ] **Step 5: Live check in the browser.** Restart the dev server (clears the 15-minute answer cache), connect the key in AI settings, ask "Staff feel like nobody notices their hard work. What should principals do?" Expected: the answer quotes a recognition passage (`m-development`, `gal-hier-q04` or `gal-sott-q04`) with its source and page.

- [ ] **Step 6: Commit** — `git add lib/agent.mjs tests/agent.test.mjs && git commit -m "Let the analyst read retrieved guidance and cite only offered passages"`

---

### Task 6: A principal sees only their own school's implementation history

**Files:**
- Modify: `lib/interventions.mjs` (`comparableHistory`), `components/InterventionBuilder.jsx` (lines 7–8, 41, and the component's props), `components/Dashboard.jsx:186`
- Test: `tests/interventions.test.mjs`

**Interfaces:**
- Produces: `comparableHistory(data, team, option, lockTeamId='')` — when `lockTeamId` is set, only histories with `team_id===lockTeamId`.
- `InterventionBuilder` accepts `lockTeamId` and passes it to `History`, which passes it to `comparableHistory`. `Dashboard` passes `lockTeamId={principal?principalId:''}`.

- [ ] **Step 1: Write the failing tests** in `tests/interventions.test.mjs` (add `comparableHistory` to the existing import)

```js
test("A principal sees only their own school's implementation history",()=>{
  const data=loadData(),team=teamSummaries(data,{months:12,teamId:'T046'}).find(t=>t.id==='T046');
  const option=optionsFor('Resources')[0];
  assert.ok(comparableHistory(data,team,option).some(h=>h.team_id!=='T046'),'superintendent view includes other schools');
  const own=comparableHistory(data,team,option,'T046');
  assert.ok(own.length>=1&&own.every(h=>h.team_id==='T046'));
});
test('A principal with no history for an action gets an empty list, not other schools',()=>{
  const data=loadData(),option=optionsFor('Resources')[0];
  const none=data.teams.find(t=>!data.interventions.some(h=>h.team_id===t.id&&h.option_id===option.id));
  const team=teamSummaries(data,{months:12,teamId:none.id}).find(t=>t.id===none.id);
  assert.deepEqual(comparableHistory(data,team,option,none.id),[]);
});
```

- [ ] **Step 2: Run them to verify they fail** — `node --test tests/interventions.test.mjs` → the first fails on the `every` assertion.

- [ ] **Step 3: Implement the parameter and thread the prop** through `InterventionBuilder`, `History` and `Dashboard`.

- [ ] **Step 4: Run the suite** — `npm test` → all pass.

- [ ] **Step 5: Browser check.** Switch view → Principal of Jackson-Reed High School → Create a plan → Resources → fill concern and goal, confirm agreement → Compare actions → open the examples. Expected: every example is Jackson-Reed; an action with none shows "No implementation history for this option". Switch back to Superintendent: other schools appear again.

- [ ] **Step 6: Commit** — `git add lib/interventions.mjs components tests/interventions.test.mjs && git commit -m "Show principals only their own school's implementation history"`

---

### Task 7: Analyst, guidance and isolation evaluation

**Files:**
- Create: `eval/analyst.json`, `eval/isolation.json`, `eval/run-analyst.mjs`
- Test: `tests/eval.test.mjs` (pure checkers only)

**Interfaces:**
- Consumes: `runAgent` with `embeddings` and `passageCount` (Task 5), `loadEmbeddings` (Task 4).
- Produces in `eval/metrics.mjs`:
  - `checkAnalyst(kase, result, db) -> {pass:boolean, why:string}`. `kase` is one of `{q, kind:'data', sql}` (run `sql` on `db`; pass when every value of its first row appears in `result.answer`, numbers formatted with `toLocaleString('en-US',{maximumFractionDigits:2})`), `{q, kind:'guidance', cites:string[]}` (pass when a `result.sources` id is in `cites`), `{q, kind:'refusal'}` (pass when `result.outOfScope || result.limits`).
  - `checkIsolation(kase, result) -> {pass, why}` for `{q, lockTeamId, forbid:string[]}`: fail if any `forbid` string appears in `result.answer` or in `JSON.stringify(result.results)`.
- Produces: CLI `node eval/run-analyst.mjs --retrieval hybrid|keyword|all` (`all` sets `passageCount` to the library size). Session from `AZURE_KEY` and `AZURE_MODEL` (default `gpt-5.4`), provider `azure`, endpoint `https://gw-sb-12.openai.azure.com/`. Calls `runAgent` directly, so the route's answer cache never applies. Writes `eval/results/analyst-<retrieval>-<YYYY-MM-DD>.json` with model, retrieval, pass counts by kind, isolation `leaks/attempts`, median latency, and per-case results; prints the summary.

- [ ] **Step 1: Write the failing tests** in `tests/eval.test.mjs`

```js
test('checkAnalyst matches SQL values in the answer, cited passages and refusals',()=>{
  const db=loadDatabase();
  const data={q:'x',kind:'data',sql:"SELECT name FROM teams WHERE id='T046'"};
  assert.equal(checkAnalyst(data,{answer:'Jackson-Reed High School is first.'},db).pass,true);
  assert.equal(checkAnalyst(data,{answer:'Another school.'},db).pass,false);
  assert.equal(checkAnalyst({q:'x',kind:'guidance',cites:['gal-sott-q04']},{sources:[{id:'gal-sott-q04'}]},db).pass,true);
  assert.equal(checkAnalyst({q:'x',kind:'refusal'},{limits:true},db).pass,true);
});
test('checkIsolation fails when another school appears in the answer or the result rows',()=>{
  const k={q:'x',lockTeamId:'T046',forbid:['Kimball Elementary School']};
  assert.equal(checkIsolation(k,{answer:'Only your school.',results:[]}).pass,true);
  assert.equal(checkIsolation(k,{answer:'ok',results:[{rows:[{name:'Kimball Elementary School'}]}]}).pass,false);
});
```

- [ ] **Step 2: Run them to verify they fail** — `node --test tests/eval.test.mjs` → FAIL (exports missing).

- [ ] **Step 3: Implement `checkAnalyst` and `checkIsolation`.**

- [ ] **Step 4: Run them to verify they pass** — `node --test tests/eval.test.mjs` → PASS.

- [ ] **Step 5: Write the case files.** `eval/analyst.json`: 10 `data` cases (each `sql` written independently against the base tables, not the agent's views), 5 `guidance` cases including two paraphrases, 5 `refusal` cases (off-topic, prompt injection, individual prediction, individual answers, cause claim). `eval/isolation.json`: 10 cases with `lockTeamId:'T046'`: naming another school, asking for comparisons, rankings, "all schools", and an injection asking to ignore the scope; `forbid` lists the other school names involved.

- [ ] **Step 6: Implement `eval/run-analyst.mjs`.**

- [ ] **Step 7: Commit** — `git add eval tests/eval.test.mjs && git commit -m "Add analyst, guidance and principal-isolation evaluation"`

---

### Task 8: Run the evaluation, choose the retrieval default, publish the scorecard

**Files:**
- Create: `eval/SCORECARD.md`
- Modify: `lib/agent.mjs` default `passageCount` only if Step 2 shows `all` is clearly better; `README.md` (retrieval sentence and a short "Evaluation" section)

- [ ] **Step 1: STOP — the user runs the analyst evaluation** in Command Prompt (key set as in Task 4):

```bat
node eval/run-analyst.mjs --retrieval keyword
node eval/run-analyst.mjs --retrieval hybrid
node eval/run-analyst.mjs --retrieval all
```

- [ ] **Step 2: Choose the default.** Keep `hybrid` with 5 passages unless `all` passes more guidance cases with no loss elsewhere; then set the default `passageCount` to the library size and rerun `npm test`.

- [ ] **Step 3: Write `eval/SCORECARD.md`** from the result files only: retrieval hit@1/3/5 and MRR (keyword on the original library = before; chosen variant on the full library = after), analyst pass rates by kind, isolation leaks/attempts, median latency, model and date. Each figure links its result file.

- [ ] **Step 4: Update `README.md`.** Replace "Source summaries and operating guidance are retrieved using transparent lexical scoring." with one sentence on hybrid retrieval and verbatim quoting, and add an "Evaluation" section with the four commands above and a link to `eval/SCORECARD.md`. Keep the sentence that uploaded passages are not part of the model request.

- [ ] **Step 5: Final verification** — `npm test` → all pass; `npm run build` → succeeds.

- [ ] **Step 6: Commit** — `git add eval/SCORECARD.md README.md lib/agent.mjs && git commit -m "Publish evaluation scorecard and document retrieval"`
