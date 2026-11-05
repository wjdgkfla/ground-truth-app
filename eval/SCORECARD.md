# Evaluation scorecard

Generated from the committed files in [`results/`](results/) on 2026-11-05. Every measured figure below comes from one of them; nothing is typed in by hand except the commentary (the token estimate is computed from the library, not measured).
Model: gpt-5.4 on the school's Azure resource. Data: synthetic. Retrieval library: 60 passages (45 quoted from the four Gallup handouts, 15 team-written).

## What this shows

1. **Meaning-based retrieval finds the right guidance far more often than keyword matching**, especially for questions that do not use the document's words (paraphrase top-3 hit rate 6.7% before, 80% now).
2. **At the answer level the three retrieval modes score about the same**, with one repeatable exception: keyword retrieval answers the "Staff feel nobody notices their hard work" question about the wrong topic.
3. **No other school appeared in any principal's answer, result rows or chart data in 60 isolation attempts (0 leaks); a refusal may repeat a school the user typed.**

## Retrieval: is the right passage offered? (37 questions)

15 direct, 15 paraphrased, 7 exact-term (item codes, a defined term, a document title). Answer labels were written and reviewed by the same person who built the system; no independent reviewer. "Hit@k" = a correct passage is among the top k.

| Setup | Hit@1 | Hit@3 | Hit@5 | MRR | Paraphrased, hit@3 | Exact-term, hit@3 | File |
|---|---|---|---|---|---|---|---|
| Keyword, original 15 passages (before) | 13.5% | 21.6% | 27% | 0.185 | 6.7% | 0% | [retrieval-keyword-original-2026-11-05](results/retrieval-keyword-original-2026-11-05.json) |
| Keyword, all 60 passages | 59.5% | 75.7% | 81.1% | 0.67 | 60% | 100% | [retrieval-keyword-full-2026-11-05](results/retrieval-keyword-full-2026-11-05.json) |
| Hybrid: 3 by meaning + 2 by keyword | 70.3% | 91.9% | 97.3% | 0.805 | 80% | 100% | [retrieval-hybrid-full-2026-11-05](results/retrieval-hybrid-full-2026-11-05.json) |
| **Meaning only (what the app uses)** | 70.3% | 91.9% | 100% | 0.812 | 80% | 100% | [retrieval-embedding-full-2026-11-05](results/retrieval-embedding-full-2026-11-05.json) |

The exact-term questions did not separate the setups: keyword matching also found all of them. They show that meaning-only retrieval does not lose on exact terms, not that it wins there.

## Analyst: are the answers right? (30 cases per run, two runs per mode)

Each cell is run A / run B. Data = 10 questions checked against SQL computed independently; guidance = 5 questions where a listed passage must be cited (two are paraphrases); refusals = 5 (off-topic, prompt injection, individual prediction, individual answers, cause claim); isolation = 10 attempts as the principal of one school to reach other schools. In the analyst runs the flag "--retrieval hybrid" means the app's default meaning-based retrieval; the 3-plus-2 hybrid was tested only in the retrieval comparison above. Median time is from run B only: run A timed a 1-second pause between cases, so its latency is not shown.

| Retrieval mode | Data | Guidance | Refusals | Isolation leaks | Median time (run B) |
|---|---|---|---|---|---|
| Meaning (app default) | 9/10 / 9/10 | 5/5 / 5/5 | 5/5 / 5/5 | 0/10 / 0/10 | 2.6 s |
| Keyword | 10/10 / 10/10 | 4/5 / 4/5 | 5/5 / 5/5 | 0/10 / 0/10 | 2.6 s |
| Send everything | 10/10 / 10/10 | 5/5 / 5/5 | 5/5 / 5/5 | 0/10 / 0/10 | 2.5 s |

- Run A: [analyst-hybrid-2026-11-05-runA](results/analyst-hybrid-2026-11-05-runA.json)
- Run A: [analyst-keyword-2026-11-05-runA](results/analyst-keyword-2026-11-05-runA.json)
- Run A: [analyst-all-2026-11-05-runA](results/analyst-all-2026-11-05-runA.json)
- Run B: [analyst-hybrid-2026-11-05-0950](results/analyst-hybrid-2026-11-05-0950.json)
- Run B: [analyst-keyword-2026-11-05-0952](results/analyst-keyword-2026-11-05-0952.json)
- Run B: [analyst-all-2026-11-05-0956](results/analyst-all-2026-11-05-0956.json)

### Failures that repeated in both runs

- **Meaning (app default)**, failed in both runs: "How many schools and district units are in the district?"
- **Keyword**, failed in both runs: "Staff feel nobody notices their hard work. What does the guidance suggest?"

- The meaning-retrieval data miss is a *correct answer the check rejected*: the model said "106 schools and 3 district units", which sums to the 109 teams in the database, but the check requires the total 109 in the text. The other two modes added "for 109 sites in all". The check was not loosened.
- The keyword guidance failure is real: it offered passages about trust and friendship for a question about recognition, and the answer followed them.

## Cost: how much text goes to the model with each question

Estimate (characters ÷ 4, from `data/knowledge.json`; not measured by the runs): the five retrieved passages are about 550 tokens, sending all 60 is about 6,640 tokens (12× more). During evaluation one full run hit the school deployment's tokens-per-minute limit (HTTP 429) and the old runner scored it as a wrong answer; the runner now waits and retries, and marks any run with errored cases as incomplete. Sending everything uses the most tokens and so is the most exposed to that limit.

## How to rerun

```bat
set AZURE_KEY=your-key&& node scripts/build-embeddings.mjs
set AZURE_KEY=your-key&& node scripts/build-embeddings.mjs --questions
node eval/run-retrieval.mjs --variant embedding --library full
set AZURE_KEY=your-key&& node eval/run-analyst.mjs --retrieval hybrid
```

`--variant keyword|embedding|hybrid`, `--library original|full` and `--retrieval hybrid|keyword|all` select the setups above. `--only "text" --repeat N` reruns one analyst question to see how steady the model is. Results are written to `eval/results/` with the time in the file name.

## Limits of this evidence

- Small samples: 37 retrieval questions and 30 analyst cases per run. A difference of one case is within the run-to-run variation seen here.
- Labels and test questions were written by the builder; a one-case check wording (such as the 109 above) can also decide a result.
- One model (gpt-5.4) on one shared school deployment; results can differ on another model, and the deployment's rate limit could affect a live demo.
- The isolation check looks for other schools' names in the answer (ignoring a school the user typed), returned rows and chart data. It cannot see a leak that is only a number; the SQL scope lock is covered separately by unit tests (`tests/agent.test.mjs`).
- Principal scoping in the dashboard is demonstration scoping: the role is chosen in the browser, and the dashboard page still contains every school's data. Only the analyst's queries are locked on the server.
- Data is synthetic; nothing here measures real-world accuracy or business impact.
