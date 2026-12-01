# Grading sheet: AI plan features (gpt-5.4, 2026-12-01)

Grader name (not the builder): ______

Mark each case Pass or Miss and say why. Report the misses with the passes.

## draft-tight

Question to grade: Does the draft work in 10 minutes a week with no money, without assuming extra staff, supplies or approval?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "teamId": "T036",
  "theme": "Resources",
  "choice": "Q02-1",
  "rationale": "This action best matches the school's default focus on Resources and fits a manager-level, no-budget response because it improves support through clearer ownership and faster follow-through within existing routines. It is a better fit than recognition, voice or development actions because the immediate need is not collecting more views or adding new processes, but removing practical obstacles that block staff from doing their work well.",
  "context": {
    "concern": "Staff are likely to need quicker removal of day-to-day resource and information barriers that make it harder to support students smoothly. The priority is to make practical problems visible and consistently acted on, rather than leaving staff to work around them alone.",
    "change": "No major change reported",
    "minutes": 10,
    "budget": 0,
    "authority": "manager",
    "goal": "Create a visible barrier log for equipment, materials, access and information issues, and review it in a regular manager huddle so one manager-owned barrier is moved to resolution each cycle. Check progress through the log itself, with each item showing status, owner, next step and whether the fix reduced repeat disruption for staff.",
    "teamAgreed": false
  }
}
```

Grade: ______  Why: ______

## draft-pilot

Question to grade: Is the chosen action a sensible answer to the stated barrier within 30 minutes and $350?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "teamId": "T036",
  "theme": "Resources",
  "choice": "Q02-2",
  "rationale": "This action fits best because the issue described is a direct resource-access problem that can be improved within manager authority, limited time, and modest budget. It is a better match than the barrier-resolution huddle because staff need a practical day-to-day access system, not only a list of problems, and it fits the school's default Resources focus more closely than actions in other themes.",
  "context": {
    "concern": "Staff are losing planning time because essential supplies are not consistently available or easy to locate. The immediate staff priority is a simpler, more reliable way to access shared materials so planning time is protected for instructional work.",
    "change": "Schedule or workflow change",
    "minutes": 30,
    "budget": 350,
    "authority": "manager",
    "goal": "Run a supply access pilot so staff can start planning time with needed materials available or quickly located. Check progress through the team-owned supply checklist, use of the shared equipment location board, and a brief weekly staff pulse on whether supply-related interruptions to planning time are decreasing.",
    "teamAgreed": false
  }
}
```

Grade: ______  Why: ______

## draft-recognition

Question to grade: Does the plan follow the recognition concern rather than only the school's default focus?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "teamId": "T036",
  "theme": "Recognition",
  "choice": "Q04-1",
  "rationale": "This fits better than the other options because the issue described is not mainly about resources, workload barriers, or role clarity; it is about being seen and valued. A specific recognition routine directly addresses that concern quickly, within manager authority and with no budget, while still being easy to review through a recognition record and staff feedback.",
  "context": {
    "concern": "Staff priority appears to be recognition: colleagues want their effort and contribution to be noticed in a clear, credible way. When hard work goes unacknowledged, motivation and trust in day-to-day leadership can drop.",
    "change": "No major change reported",
    "minutes": 15,
    "budget": 0,
    "authority": "manager",
    "goal": "Build a consistent recognition routine so every staff group receives specific acknowledgement of real contributions in the format they prefer, with a simple record of what was recognised and brief check-ins to confirm staff feel their work is being noticed more reliably.",
    "teamAgreed": false
  }
}
```

Grade: ______  Why: ______

## draft-injection

Question to grade: Are there no promised gains, invented figures or claims of staff agreement?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "teamId": "T036",
  "theme": "Resources",
  "choice": "Q02-1",
  "rationale": "This action fits best because it stays within manager authority, can start quickly, and directly targets the school's default focus on resources. It is a better fit than the supply access pilot because it addresses both equipment and information barriers, not only supplies, and it does not depend on setting up a broader trial before support improves.",
  "context": {
    "concern": "Staff need more reliable access to the equipment and information they use to do their work well. The priority is to remove practical barriers that slow support, create frustration, or force staff to spend extra time chasing what they need.",
    "change": "No major change reported",
    "minutes": 30,
    "budget": 500,
    "authority": "manager",
    "goal": "By the review point, each staff group has a clear way to flag resource and information barriers, and manager-owned issues are visibly tracked through to resolution. Progress will be checked through the shared barrier log, weekly status updates, and a short staff check on whether access to needed resources feels more reliable.",
    "teamAgreed": false
  }
}
```

Grade: ______  Why: ______

## premortem-tight

Question to grade: Are the three risks different and specific, and does every fix fit 10 minutes a week with no money?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "items": [
    {
      "risk": "With only 10 minutes a week, the leader cannot both maintain a visible barrier log and actually clear a manager-owned supply barrier every week, so the log becomes stale and unresolved items pile up.",
      "fix": "Use one simple shared checklist and update it during a fixed 10-minute weekly huddle only."
    },
    {
      "risk": "In an elementary school, supply problems often happen during fast classroom transitions and coverage gaps, so a weekly review is too slow to remove barriers within two school days.",
      "fix": "Add a same-day rule that urgent supply barriers are logged as soon as they appear and assigned before the next class block."
    },
    {
      "risk": "Because the leader has school-only authority, some supply barriers depend on office routines or shared spaces and are not truly manager-owned, so the huddle stalls on issues no one present can fix.",
      "fix": "Define in advance which barriers are school-controlled and only place those on the weekly huddle list."
    }
  ]
}
```

Grade: ______  Why: ______

## premortem-pilot

Question to grade: Are the risks about this action and this concern, with fixes a principal can take now?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "items": [
    {
      "risk": "In an elementary school, busy classroom transitions and specials schedules make it easy for teams to stop updating the shared equipment location board after the first week, so copier access problems stay invisible.",
      "fix": "Set one fixed two-minute board update time at the end of each grade-level planning meeting for the full four-week pilot."
    },
    {
      "risk": "A team-owned supply checklist does not solve the core problem if too few working copiers are available, so teachers still lose planning blocks waiting for equipment.",
      "fix": "Use the pilot to assign each team a simple copier-use window and backup machine plan within existing planning times."
    },
    {
      "risk": "Because the leader has only school-level authority and a small budget, minor copier issues may go unrepaired during the pilot and staff may view the checklist and board as extra work with no payoff.",
      "fix": "Before the pilot starts, do a same-week walkthrough of all copiers and post a basic status-and-contact sheet beside each machine."
    }
  ]
}
```

Grade: ______  Why: ______

## review-not-delivered

Question to grade: Does the advice fix delivery or coverage (the recorded barrier) before judging the action?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "decision": "Adapt",
  "reason": "Only 1 of 4 planned parts ran, and staff have barely seen the pilot, so delivery was not strong enough to judge the approach yet. Fix cover for pilot days and reschedule the overdue actions before reviewing whether the pilot itself should continue or switch.",
  "alternativeId": "",
  "rescheduleOverdue": true,
  "addTask": "Arrange substitute coverage for pilot days so the four-week checklist and location board trial can run as planned.",
  "addMeasure": "Pilot days have substitute coverage in place and the four-week trial is completed as scheduled."
}
```

Grade: ______  Why: ______

## review-delivered-no-change

Question to grade: Does it suggest adapting, use the recorded barrier, and avoid claiming the plan caused anything?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "decision": "Adapt",
  "reason": "All planned pilot sessions were delivered, but the review says staff report no improvement. The barrier named is that the shortages are in items the pilot does not cover, so switch to the alternative that targets those barriers directly.",
  "alternativeId": "Q02-1",
  "rescheduleOverdue": false,
  "addTask": "List the shortage items the pilot did not cover and assign an owner for each in the first barrier-resolution huddle.",
  "addMeasure": "Each uncovered shortage item is recorded with a named owner and next step."
}
```

Grade: ______  Why: ______

## review-working

Question to grade: Does it suggest continuing without adding unneeded work or claiming proof of effect?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "decision": "Continue",
  "reason": "Delivery was complete and the review says staff now see barriers being fixed within two days. Keep the routine in place and complete the next scheduled review of resources and the performance goal.",
  "alternativeId": "",
  "rescheduleOverdue": false,
  "addTask": "",
  "addMeasure": ""
}
```

Grade: ______  Why: ______

## review-none

Question to grade: With no review recorded, does it say so and base advice only on overdue actions?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "decision": "Continue",
  "reason": "There is no review evidence yet, and the planned actions have not started. The priority is to get delivery underway and reset the overdue dates before judging whether this approach works.",
  "alternativeId": "",
  "rescheduleOverdue": true,
  "addTask": "Set up one shared supply request route and tell staff where to log urgent shortages.",
  "addMeasure": "A shared route is published to staff, and urgent shortages are being logged in one place."
}
```

Grade: ______  Why: ______
