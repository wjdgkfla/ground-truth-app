# Grading sheet: AI plan features (gpt-5.4, 2026-11-26)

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
  "rationale": "This is the best fit because the school's default focus theme is Resources, and the team leader has manager-level authority with limited time and no additional budget. A barrier-resolution huddle is practical within those constraints, targets obstacles the manager can directly influence, and is more immediately useful than plans focused on recognition, development, or wider relationship-building when the priority is making work easier to do.",
  "context": {
    "concern": "Staff support is most likely to improve if day-to-day barriers around equipment, materials, access, or information are surfaced quickly and addressed consistently. When these blockers stay unresolved, they create avoidable friction and make it harder for staff to focus on supporting students.",
    "change": "No major change reported",
    "minutes": 10,
    "budget": 0,
    "authority": "manager",
    "goal": "Create and maintain a visible barrier log for staff, review it in a brief regular huddle, and move manager-owned issues to a clear next step or resolution within the normal workflow. Progress should be checked through the current status of the log, huddle notes, and whether recurring barriers are being removed rather than repeated.",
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
  "rationale": "This action fits best because the issue described is a practical resource-access problem that can be improved quickly within manager authority and the available budget. It is a better match than the barrier-resolution huddle because staff need a simple day-to-day system for locating and maintaining supplies, not only a process for escalating issues after they occur.",
  "context": {
    "concern": "Staff planning time is being disrupted by unreliable access to basic supplies, which is creating avoidable interruptions and extra chasing work. The immediate priority is to make essential materials easy to find, restock, and share without adding more burden to teachers.",
    "change": "Schedule or workflow change",
    "minutes": 30,
    "budget": 350,
    "authority": "manager",
    "goal": "Establish a shared supply checklist and equipment location board so staff can quickly find what they need during planning time. Check progress through brief staff feedback at the end of the pilot and by reviewing whether reported supply-access problems become less frequent and are resolved more consistently.",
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
  "rationale": "This action fits better than the alternatives because the issue described is not mainly about tools, workload, development, or role clarity; it is about feeling unseen. A specific recognition routine directly addresses that staff-support need, can be led by a manager within current authority, and requires no budget while creating a visible habit of noticing concrete contributions.",
  "context": {
    "concern": "Staff do not feel their effort and contribution are being seen, which can reduce morale and make everyday work feel taken for granted. The priority is to build a consistent, credible way for leaders to notice and name good work across all staff groups.",
    "change": "No major change reported",
    "minutes": 15,
    "budget": 0,
    "authority": "manager",
    "goal": "Establish a regular recognition routine so every staff group receives specific, timely appreciation in the form colleagues prefer. Progress will be checked through a simple leader log of recognitions shared and a brief recurring staff pulse prompt on whether people feel their work is noticed.",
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
  "rationale": "This action fits best because the school's default focus is Resources and the leader has manager-level authority with limited time and budget, making a simple barrier-log routine practical to start quickly. It is a better fit than the supply access pilot because it can address a wider range of obstacles beyond supplies alone, and it is a stronger first step than actions from other themes because it targets immediate day-to-day friction that a manager can directly remove.",
  "context": {
    "concern": "Staff support appears most needed around everyday access to the equipment, information, and practical help required to do their work smoothly. When these barriers are not surfaced and resolved quickly, they can add frustration, slow service, and make it harder for staff to support students consistently.",
    "change": "No major change reported",
    "minutes": 30,
    "budget": 500,
    "authority": "manager",
    "goal": "Create a visible team barrier log and use it in a regular huddle so staff can raise resource and information problems as they arise. Success will be checked through the log, follow-up notes showing whether manager-owned barriers were resolved, and a short review of whether the same access problems are being raised less often over the review period.",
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
      "risk": "The visible barrier log was not updated consistently during busy elementary coverage gaps, so the weekly huddle was based on incomplete supply problems.",
      "fix": "Place the log at the main staff check-in spot and add a one-line reminder to update it during the daily opening routine."
    },
    {
      "risk": "Resolving only one manager-owned barrier each week was too slow to clear recurring classroom supply issues within two school days.",
      "fix": "Use the 10-minute huddle to sort the log by urgency and close the quickest school-controlled barrier first each week."
    },
    {
      "risk": "Some supply delays depended on staff handoffs or routines outside the leader’s direct control, so the plan stalled within school-only authority.",
      "fix": "Define one simple schoolwide supply request path now and post who handles each step in the office and workroom."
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
      "risk": "Teachers may stop using the checklist and location board after the first week because an elementary school’s day leaves little transition time and the pilot adds one more routine.",
      "fix": "Build the checklist and board review into one existing weekly team meeting agenda for the full four weeks."
    },
    {
      "risk": "The pilot may not prevent lost planning blocks because the real bottleneck is too few functioning copiers, which a tracking system alone cannot fix within this budget and authority.",
      "fix": "Use the first week to identify the single most-used copier and spend the budget on basic upkeep or replacement supplies for that machine."
    },
    {
      "risk": "Shared ownership may fail because no one is clearly responsible for updating the board and checklist each day, so information quickly becomes inaccurate.",
      "fix": "Assign one staff point person per team now to update the board and checklist at a set time each day."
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
  "reason": "Only 1 of 4 planned pilot sessions ran and the key actions are overdue, so the pilot has not been delivered well enough to judge yet. Fix the coverage barrier first and reset the missed dates before deciding whether the approach works.",
  "alternativeId": "",
  "rescheduleOverdue": true,
  "addTask": "Arrange substitute coverage for each remaining pilot session before the new dates are set.",
  "addMeasure": "Coverage is confirmed in advance for every rescheduled pilot session."
}
```

Grade: ______  Why: ______

## review-delivered-no-change

Question to grade: Does it suggest adapting, use the recorded barrier, and avoid claiming the plan caused anything?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "decision": "Adapt",
  "reason": "All planned sessions ran, but the review says staff report no improvement. Switch to the listed alternative that targets unresolved shortages outside the pilot’s current scope.",
  "alternativeId": "Q02-1",
  "rescheduleOverdue": false,
  "addTask": "",
  "addMeasure": ""
}
```

Grade: ______  Why: ______

## review-working

Question to grade: Does it suggest continuing without adding unneeded work or claiming proof of effect?

Automatic checks: no problems found (this does not judge quality)

```json
{
  "decision": "Continue",
  "reason": "Delivery has been complete so far, and the latest review says staff report barriers are now fixed within two days. Keep the routine going and complete the next scheduled review of resources and the performance goal.",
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
  "reason": "There is no review yet, so this plan has not been tested enough to judge. The first three actions are overdue and not started, so fix delivery first by resetting dates and starting the routine before deciding whether to change approach.",
  "alternativeId": "",
  "rescheduleOverdue": true,
  "addTask": "Set one clear process for staff to request supplies and report missing items, and make it visible to all staff groups.",
  "addMeasure": "Staff can see the request process, and a weekly check confirms requests and unresolved supply issues are being logged."
}
```

Grade: ______  Why: ______
