# NIST AI RMF mapping (one page)

How Ground Truth's AI features line up with the four functions of the NIST AI Risk Management Framework (AI RMF 1.0). This is a self-assessment by the project team for a class prototype, not a compliance claim. "Evidence" points to code or committed results you can open.

**AI in scope:** the analyst (a language model writes a SQL query and an answer template; the server runs the query and fills in the numbers) and the intervention builder / handbook draft (the model picks an action only when a passage permits it). Data is synthetic.

| Function | What we do | Evidence |
|---|---|---|
| **GOVERN**: roles, policy, accountability | Use only school-provided AI (Azure `gpt-5.4`, `text-embedding-3-small`). A person reviews every recommendation: the principal reads the source passage before choosing an action. The README states the demo's limits openly. | `lib/ai-session.mjs`, README "Optional language model", "Demo scoping" |
| **MAP**: context, intended use, risks | The tool is a decision aid for school and district leaders, not a prediction or a personnel decision. Main risks we identified: wrong or made-up numbers, one school seeing another's data, quotes attributed to the wrong source, small groups becoming identifiable. | README "Demo capabilities", "Data provenance and realism" |
| **MEASURE**: test and track the risks | Fixed test sets with a scorecard: 37 retrieval questions (meaning-based hit@3 91.9% vs 75.7% for keyword matching on the same 60 passages) and 30 analyst cases, run four times after the 26 November fix, on 26 (twice), 29 and 30 November (data 10/10, guidance 5/5, refusals 5/5, 0 leaks in 10 isolation attempts in each run); only the 30 November run uses the passage labels changed that day. The 10 cases for AI plan drafting, pre-mortem and review advice (`eval/features.json`) ran and passed automatic checks; no one has graded their quality yet. | `eval/SCORECARD.md`, `eval/results/` |
| **MANAGE**: reduce and respond to risks | **Wrong numbers:** the model never sees data values; it writes placeholders and the server fills them in, and any number typed directly is rejected. **Isolation:** SELECT-only SQL validator, tables shadowed so a principal's queries only see their school. **Small groups:** survey groups of 9 or fewer respondents are withheld. **Sourcing:** quotes are pasted verbatim by the server from passages the model was actually given; the 9 team summaries of handouts are labelled "Team summary" and the 6 demo policies "Operating policy" or "Planning methodology". **Credit:** an answer that quotes a passage may not mention Gallup in its own words (a quoted source's exact name is allowed); it is sent back, then withheld. Whether the advice matches the quote is not checked. **Failures:** model errors and rate limits show a safe message, and the app answers nothing without a key rather than guessing. | `lib/agent.mjs` (`validateSql`, `check`), `lib/retrieval.mjs`, `tests/` (140 passing) |

## Stated limits

- **Role isolation is real only for the analyst.** The dashboard page still sends all schools' data to every viewer, and the principal/superintendent role is chosen in the browser. A real deployment needs server-side login and authorization.
- **Test labels were written and reviewed by one person** (the builder), the sets are small, and results come from one model, so treat the figures as indicative, not general.
- **The 10-respondent rule is a demo choice.** Gallup's own guidance uses tiers (4, 10, 100 depending on what is shown); we use a single threshold.
- **Data is synthetic** (real district names, invented staff and survey results), so no result describes a real school.
- **Not covered here:** no bias or fairness testing across staff groups, no long-term monitoring after deployment, no independent red-team. The "did it work?" follow-up (score snapshot when a plan is created) is not built.
