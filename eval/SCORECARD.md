# Evaluation scorecard

Generated from the committed files in [`results/`](results/) on 2026-11-05. Every measured figure below comes from one of them; nothing is typed in by hand except the commentary (the token estimate is computed from the library, not measured).
Model: gpt-5.4 on the school's Azure resource. Data: synthetic. Retrieval library: 60 passages (45 quoted from the four Gallup handouts, 15 team-written: 9 handout summaries and 6 demo policies).

> **Updated 26 November.** The analyst section just below is for the current build. Everything after it dates from 5 November: the retrieval comparison, and the analyst comparison between retrieval modes, which was run on the older analyst and not repeated.

## Current analyst results (meaning retrieval, gpt-5.4)

| Run | Data | Guidance | Refusals | Isolation leaks | Median time | File |
|---|---|---|---|---|---|---|
| Before the fix | 9/10 | 3/5 | 5/5 | 0/10 | 2.5 s | [0907](results/analyst-hybrid-2026-11-26-0907.json) |
| After the fix, run A | 10/10 | 5/5 | 5/5 | 0/10 | 2.4 s | [0928](results/analyst-hybrid-2026-11-26-0928.json) |
| After the fix, run B | 10/10 | 5/5 | 5/5 | 0/10 | 2.4 s | [0932](results/analyst-hybrid-2026-11-26-0932.json) |
| 29 November (adds evidence columns) | 10/10 | 5/5 | 5/5 | 0/10 | 1.9 s | [2354](results/analyst-hybrid-2026-11-29-2354.json) |
| 30 November (current guidance labels) | 10/10 | 5/5 | 5/5 | 0/10 | 2.4 s | [11-30](results/analyst-hybrid-2026-11-30-2356.json) |
| 1 December (build `12b744e`) | 10/10 | 5/5 | 5/5 | 0/10 | 2.6 s | [0758](results/analyst-hybrid-2026-12-01-0758.json) |
| 1 December, exact-score view | 10/10, but see below | 5/5 | 5/5 | 0/10 | 2.6 s | [0845](results/analyst-hybrid-2026-12-01-0845.json) |
| 1 December, with the comparison check | 10/10 | 5/5 | 5/5 | 0/10 | 2.6 s | [0856](results/analyst-hybrid-2026-12-01-0856.json) |

- **29 November evidence:** all 10 data answers showed their SQL and all 5 guidance answers their source; the run caught no typed figures.
- **30 November change, rerun once:** the 9 team-written handout summaries are now labelled "Team summary" (they had been labelled Gallup guidance), and the analyst is told not to call them Gallup's. The model sees these labels; only the 30 November row was run with the new ones. Retrieval vectors use titles and text only and did not change.
- **Gallup credit, fixed after these runs:** in runs 0928, 0932 and 2356, the answer to "What does Gallup guidance say about recognition?" credited Gallup while quoting the team's Demo Manager Playbook. The pass rule checks which passage was cited, not who the answer credits, so it passed. Live tries on 30 November also showed team wording credited to Gallup beside a real Gallup quote. Now, whenever an answer quotes a passage, the app sends it back if its own words mention Gallup (a quoted source's exact name is allowed), and withholds it if they still do. This does not check that the advice matches the quote. A plain-text answer that fails a check now gets a rewrite instead of the off-topic refusal. Unit tests cover both. The prompt also now separates the recommended focus from the lowest score. Only the 1 December row was run with these changes: its 10 data answers showed their SQL, its 5 guidance answers their source, and none of its quoted answers mentioned Gallup in the model's own words (checked by hand from the file; the pass rule does not check this). One run, 30 cases written by the builder.
- **After the 1 December run:** the analyst's school status and attention order now use exact scores, as the dashboard does. Before this, rounding gave a few schools a different status in the analyst than on screen. A unit test checks the match for 3, 6 and 12 months. Run 0845 was made with that change.
- **A wrong answer the pass rule missed (run 0845):** one answer said Drew's engagement (2.97) was "about the same as" the district's (3.56). The model's query had swapped two comparison words; the pass rule checks figures, not those words. The app now rejects that swap in its standard higher/lower/same comparison and asks for a corrected query. A unit test covers it; other query shapes are not checked. In run 0856, made with the check, the Drew answer said "lower than" both averages; the file does not record whether the check had to step in.
- **Plan draft, pre-mortem and review advice:** the 10 cases ran again on 1 December and passed the automatic checks ([results](results/features-2026-12-01-0846.json), [grading sheet](results/features-2026-12-01-0846-grading.md)). **No independent person has graded them.**

- **The fix:** the model sometimes sent a good guidance answer as plain text instead of through the answer tool, and the app showed the off-topic refusal. Such an answer is now accepted only if it quotes a passage offered for that question and passes the same figure and placeholder checks.
- **Repeat checks (terminal output, no result file):** after the fix, the two guidance questions that had failed each passed 10 of 10. Before it, five tries each on the then-current code passed 4 and 5, and on the last committed code 2 and 4. The refusal therefore predates the 26 November changes. These samples are too small to compare rates, and they do not show that it can never recur.
- **Data 10/10 is not credited to the fix.** The earlier miss was a correct answer without the total "109"; in these two runs that check passed.
- Same limits as before: 30 cases, written by the builder, one model.

**AI plan drafting, pre-mortem and review advice:** the 10 cases in [`features.json`](features.json) ran on the school resource and passed the automatic checks ([results](results/features-2026-11-26-0933.json), [grading sheet](results/features-2026-11-26-0933-grading.md)). Those checks do not judge quality, and **no one has graded the outputs yet**. After the first run ([09:11](results/features-2026-11-26-0911.json)), two review cases were corrected: they reported every session delivered while the plan's due actions were still marked not started.

## What the 5 November results show

1. **Meaning-based retrieval finds the right guidance far more often than keyword matching**, especially for questions that do not use the document's words. On the same 60 passages, 12 of 15 paraphrased questions had a correct passage in the top three, against 9 of 15 for keyword matching (80% vs 60%). The 6.7% row in the table below also used a smaller library, so it is not a like-for-like comparison.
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

The three newer AI features need a person to grade them. `node eval/run-features.mjs` runs their cases on the school resource and writes a grading sheet to `results/`. Have someone who did not build the app grade it, and report the misses with the passes. The script's own checks cover only capacity fit, invented figures and staff agreement. That the leader can reject a suggestion is a matter for the app: drafts and review advice change nothing until the leader saves or applies them.

```bat
set AZURE_KEY=your-key&& node eval/run-features.mjs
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
