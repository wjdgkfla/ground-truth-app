# A 5–7 minute demonstration

> **Changed on 26 November; rehearse again with the key connected.** The steps below were last run live on 11 November.
> - **Setup:** AI settings pre-fills the school resource with `gpt-5.4`. Direct OpenAI is off. Leave `ALLOW_DIRECT_OPENAI` unset. After connecting, check the provider and model shown there and under each answer.
> - **Draft this plan for me** now asks for weekly minutes, budget and approval authority before the AI picks. For Garrison enter 30, 350, School or team leader.
> - **Each data answer** shows who made what, the on-screen window, and exits, average headcount, rate, survey replies and score. Open "database rows" for the result tables; SQL is underneath.
> - **UI changes since 26 November** (headline banner on the District and School Overview pages, plainer wording, even Retention Planning boxes, matching download buttons) came from suggestions by **Meredith**.
> - **Keep the window on Trailing 12 months.** "Last quarter" is June to August, when departures bunch; Garrison annualizes to 133.3%. If asked, explain exactly that.
> - **Say the boundary out loud:** the data is synthetic, school names may match real schools, and the role switch is not a sign-in.
>
> **If the AI fails on stage** (rate limit or outage): say so, then continue with the parts that need no model: dashboard, school evidence, the manual plan builder, follow-through and the PDF brief. If you show a recording of the analyst, call it a recording. Record one during rehearsal. The app has no cached-replay mode.

Run the app (`npm run dev`) and open http://127.0.0.1:3000/login in a desktop browser.
The data is synthetic: 109 schools and district units, 8,592 staff, data through
August 2026, planning date October 31, 2026. Check the numbers you quote against
the screen. Every step below was re-run in the app on 11 Nov (the analyst with
`gpt-5.4` on the school's Azure resource).

**Your example school is Garrison Elementary School:** 36 staff, 13 left in the
last 12 months, engagement 3.39 out of 5. Its lowest Q12 item is Q02 Resources
(2.97), so it is a clean "foundation first" case. It is the school the landing
page's "two Mondays" story describes.

**Sign in.** Go to `/login`, click **Demo: Superintendent** or **Demo: Principal**
(it fills the email and password), then press Sign in. The landing page's Sign in
button works too. Use Superintendent for steps 1–2 and 6–7 and Principal for steps
3–5. The principal sees only School overview, School insights, Action Plans and
AI settings, and starts on Aiton Elementary: **switch the school to Garrison
Elementary School with the school picker at the top of the sidebar.** Switch
roles with Sign out (top right).

1. **Frame the decision (Superintendent).** On District Overview, explain that
   a leader has to choose where to help first. Show the 12-month window,
   turnover and estimated replacement cost, then use "Where to Start"
   (schools ranked by turnover, adjusted for engagement). Garrison is **first**
   (36.1% turnover, Resources). The district shows 15.5% voluntary turnover and
   about $29.5M estimated replacement cost; 18 of the 109 teams are marked
   Priority. Change the site group or time window to show the numbers recalculate.
2. **Investigate rather than assume.** Open School insights, a table of every
   team (filter All / Priority / Watch / Stable), and click Garrison. Show
   engagement and turnover over time and the 12 items (shown by theme:
   Expectations 3.64, **Resources 2.97**, Strengths 3.51, Recognition 3.19, and
   so on) with "36 respondents · 100.0% participation". Say what the score can and
   cannot tell you: it is a conversation starter, not a verdict on the principal.
3. **Ask the AI analyst (Principal, Garrison).** Connect the key first (AI
   settings). Open Ask AI analyst (top right) and try these (re-run 11 Nov with
   `gpt-5.4` as the Garrison principal; wording varies a little each time):
   - `Recommend an action plan for Garrison Elementary School`: the answer
     centres on Q02 Resources and names Q04 Recognition and Q10 Relationships
     as the other low items (they are Garrison's three lowest), quotes Gallup
     passages from the State of the Team handouts with page, and shows
     "4 steps · 4 database rows" to expand.
   - `Staff feel nobody notices their hard work. What does the guidance suggest?`:
     maps to Recognition (Q04), quotes the Q04 passage word for word and lists
     its sources. The first two paragraphs come from the team-written "Demo
     Manager Playbook", not Gallup; say so if asked.
   - `How does Savoy Elementary School compare?`: refused, "I can only see
     Garrison Elementary School in this view, so I can't compare it with Savoy
     Elementary School", with 0 steps and 0 database rows. This is the school lock working.
   **Demo with the key connected only.** Without a key the analyst answers
   nothing: it says "The AI analyst is not connected. Connect your AI key in AI
   settings" and links to the settings page.
4. **Choose something feasible.** On School insights, click Garrison, then
   Build intervention (Resources is preselected). Enter a concern such as
   "Teachers lose planning time when supplies and coverage are unavailable."
   Set recent context to Higher student-support demand and leave authority as
   School or team leader. The form defaults to 30 minutes and $500; set the
   budget to $350. Enter a goal such as "Resolve equipment barriers within two
   school days; check the log weekly", tick the employee-agreement box and press
   Compare actions. Verified result: *Barrier resolution huddle* (10 min/week,
   $0) and *Supply access pilot* (30 min/week, $350) both show "Within stated
   capacity and authority". *Coverage and equipment proposal* (60 min/week,
   $1,800, district sponsor) is flagged "Needs 60 manager minutes per week ·
   Needs $1,800 available budget · Needs district sponsor approval". **Every option
   shows "0 implementation examples" for Garrison** because a principal only
   sees their own school's histories and Garrison has none for these options, so
   skip the historical-examples talking point here (unverified as
   Superintendent). Select *Supply access pilot*, type why the team chose it, and
   press Create agreed plan.
5. **Follow through.** Verified: the plan opens with four empty tasks (owner,
   due date, status, measure), the baseline (3.39 engagement, 36.1% turnover),
   the decision record, and "0 overdue actions · Next review 2026-11-30". Open
   Record an implementation review: the date defaults to the planning day
   (2026-10-31) and sessions to 0 of 4. Add feedback and a barrier, choose
   Adapt and Save review; the history then shows "0/4 sessions delivered · 0/4
   tasks complete at review". Delivery and task completion are recorded
   separately. The support button is labelled **Draft district support request**
   (a download; nothing is sent). Also verified: setting an owner and marking a
   task Done updates the counts ("1 actions completed"); a task past its due date
   shows "1 past their due date" and "1 overdue actions"; the draft downloads as
   `T036-champion-support.txt` and names the barrier you entered; Export due
   dates downloads `T036-action-dates.ics`; and the plan and its counts are still
   there after a reload. There are no seeded plans; this one is yours.
6. **Evaluate the business case (Superintendent).** In Retention Planning,
   set Scope to Garrison. Cost per departure fills in at $24,769; the
   reduction and program budget start at zero for you to choose, so set the budget to
   $10,000. At a 3 percentage-point assumed reduction the page shows about
   1.1 departures avoided, $27k gross benefit, **$16,751 estimated net benefit**
   and "Break even at a 1.12 percentage-point reduction". Change the
   assumptions and watch the sensitivity chart. These are scenarios, not
   promises, and the 35% of salary replacement cost is a demo convention.
7. **Hand off something useful.** Open Board Report: it shows the area of
   focus, survey ratings by level, turnover by school year, action plan counts
   and projected retention savings. "Download full brief" opens the print window; choose "Save as PDF" for the two-page report.
   Plans are saved per browser origin, so plans made at `127.0.0.1:3000` do not
   appear at `localhost:3000` (the report said "0 plans" there); use one address
   for the whole demo. "Download plans" downloads a PDF to share.

Optional extensions:

- Ask `Which engagement items relate to turnover?` and discuss association
  versus causation.
- Ask `Which schools are lowest on resources?` as the Superintendent.
- Upload a short handbook (PDF, DOCX or text) in the intervention builder and
  show the model proposing a feasible action with a quoted passage the
  principal reviews before choosing. The passage must explicitly permit the
  action (for example "School leaders may trial a team-owned supply checklist
  without district approval"), and any cost or time limit is checked ("under
  $350" rules out the $350 pilot, "$350 or less" allows it); a handbook that only describes procedures gets
  "The selected passages do not establish permission for a feasible action".
  Without an upload the Draft a next step button is disabled. Uploads also
  work in the analyst: ask about a rule in the handbook and it quotes the
  passage with file and page; before the upload it says it cannot see
  Garrison's local rules. Upload only non-personal text; the draft sends the
  matching excerpts to the model provider.
- Open Data & Methods (Superintendent) to show provenance, definitions and the
  data download. The "Underlying records" counts match the database.
- Show `eval/SCORECARD.md`: retrieval by meaning vs keyword, analyst accuracy,
  refusals and zero cross-school leaks in 60 attempts, and the stated limits.

Handbook upload tested 11 Nov with two invented Garrison handbooks (analyst answer before and after, and the builder draft).

What to say about the dashboard's privacy: the analyst is truly locked to one
school on the server. The dashboard role switch is a demo; the page loads all
schools' data so roles can be switched live. A real deployment would require
sign-in and load only the data a role may see.

The strongest closing point: the product creates owned actions, dates, measures
and an evidence-informed choice with explicit tradeoffs, then tracks delivery,
barriers and review decisions. It does more than display findings.

For an optional live AI segment, follow the
[connection setup and verification steps](README.md#optional-language-model).
The analyst needs the key connected, so connect it before the demo. Because the school's Azure deployment has a shared
token limit, run the live questions once beforehand.
