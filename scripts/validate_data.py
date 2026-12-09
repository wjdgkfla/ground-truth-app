"""Validate the generated demo data against the source CSVs and its own contracts (see scripts/merge_csv_data.py)."""
import csv
import json
import sqlite3
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[1]
d = json.loads((root / 'data/demo.json').read_text())
employees = json.loads((root / 'data/employees.json').read_text())
responses = json.loads((root / 'data/responses.json').read_text())

def rows(name):
    with open(root / 'data' / name, newline='', encoding='utf8') as f:
        return list(csv.DictReader(f))

staff, turnover = rows('Staff_with_scores.csv'), rows('turnover_5yr.csv')
Q = [f'Q{i:02}' for i in range(13)]
org = d['organization']
teams = {t['id']: t for t in d['teams']}
names = {t['name']: t['id'] for t in d['teams']}
assert len(teams) == len(d['teams']) == len(names) == 109
assert all(t['site_id'] in {s['id'] for s in d['sites']} for t in d['teams'])

# Staff roster and survey responses: one row per person, all in a known school.
assert len(staff) == len(employees) == len(responses) == 8592
assert len({e['employee_id'] for e in employees}) == len(employees)
assert len({r['response_id'] for r in responses}) == len(responses)
by_team = defaultdict(list)
for s in staff:
    by_team[names[s['School_Name']]].append(s)
for e in employees:
    assert e['team_id'] in teams
latest = max(s['month'] for s in d['surveys'])
waves = {s['survey_id']: s for s in d['surveys']}
for r in responses:
    assert r['team_id'] in teams and r['survey_id'] in waves and r['month'] == latest
    assert all(r[q] is None or 1 <= r[q] <= 5 for q in Q)

# Latest survey wave reconciles exactly to the CSV answers.
for t in d['teams']:
    people = by_team[t['id']]
    assert t['budgeted_headcount'] == len(people)
    wave = waves[f"{t['id']}-{latest}"]
    answered = [p for p in people if any(p[q] != '' for q in Q[1:])]
    values = [int(p[q]) for p in answered for q in Q[1:] if p[q] != '']
    assert wave['eligible'] == len(people) and wave['respondents'] == len(answered)
    assert wave['q12_sum'] == sum(values) and wave['valid_item_responses'] == len(values)
    assert wave['engagement_mean'] == round(sum(values) / len(values), 4)
    for q in Q[1:]:
        v = [int(p[q]) for p in answered if p[q] != '']
        assert wave[q] == (round(sum(v) / len(v), 4) if v else None)
assert sum(w['respondents'] for w in d['surveys'] if w['month'] == latest) == sum(
    any(p[q] != '' for q in Q[1:]) for p in staff)

# Earlier waves are illustrative: only check that they are well formed and reportable.
for w in d['surveys']:
    assert w['team_id'] in teams and w['survey_id'] == f"{w['team_id']}-{w['month']}"
    assert org['minimum_respondents'] < w['respondents'] <= w['eligible']
    assert w['valid_item_responses'] <= w['respondents'] * 12
    assert 1 <= w['engagement_mean'] <= 5 and round(w['q12_sum'] / w['valid_item_responses'], 4) == w['engagement_mean']
    assert all(w[q] is None or 1 <= w[q] <= 5 for q in Q[1:])
assert len({w['month'] for w in d['surveys']}) == 8

# Monthly workforce: constant headcount, exits and cost reconcile to turnover_5yr.csv.
months = sorted({r['month'] for r in d['monthly']})
assert months[0] == org['start_month'] and months[-1] == org['end_month'] and len(months) == 60
monthly = defaultdict(dict)
for r in d['monthly']:
    t = teams[r['team_id']]
    assert r['headcount_start'] == r['headcount_end'] == t['budgeted_headcount'] == r['average_headcount']
    assert r['hires'] == r['voluntary_exits'] and r['voluntary_exits'] >= 0 and r['involuntary_exits'] >= 0
    # No source for these fields in the CSVs, so they must stay empty rather than look like data.
    assert all(r[k] == 0 for k in ('scheduled_hours', 'absence_hours', 'overtime_hours', 'worked_hours', 'service_tasks',
                                    'family_responses', 'family_favorable', 'safety_incidents'))
    monthly[r['team_id']][r['month']] = r
assert all(len(m) == 60 for m in monthly.values()) and len(monthly) == 109
def window(start, end):
    out, y, m = [], int(start[:4]), int(start[5:7])
    while f'{y:04}-{m:02}' <= end[:7]:
        out.append(f'{y:04}-{m:02}')
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out
# Each school's exits and cost per period, summed over its job titles, must equal the monthly rows over that period.
expected = defaultdict(lambda: [0, 0, 0.0])
for row in turnover:
    key = (names[row['school_name']], row['period_start'], row['period_end'])
    expected[key][0] += int(row['voluntary_exits'])
    expected[key][1] += int(row['involuntary_exits'])
    expected[key][2] += float(row['est_replacement_cost'] or 0)
for (team_id, start, end), (vol, invol, cost) in expected.items():
    span = window(start, end)
    assert sum(monthly[team_id][m]['voluntary_exits'] for m in span) == vol
    assert sum(monthly[team_id][m]['involuntary_exits'] for m in span) == invol
    assert abs(sum(monthly[team_id][m]['estimated_replacement_cost'] for m in span) - cost) <= len(span)
total_exits = sum(int(r['voluntary_exits']) for r in turnover)
assert sum(r['voluntary_exits'] for r in d['monthly']) == total_exits
latest_year = [r for r in turnover if r['school_year'] == '2025-26']
assert sum(int(r['voluntary_exits']) for r in latest_year) == 1315

# Implementation histories point at real schools and at survey waves that exist and are reportable.
history = d['interventions']
assert len(history) == 72 and len({h['id'] for h in history}) == 72
assert {h['item_code'] for h in history} == {f'Q{i:02}' for i in range(1, 13)}
assert len({h['option_id'] for h in history}) == 36
assert {'Completed', 'Adapted', 'Stalled', 'Stopped'} == {h['status'] for h in history}
for h in history:
    t = teams[h['team_id']]
    assert h['team_name'] == t['name'] and h['unit'] == t['unit'] and h['headcount'] == t['budgeted_headcount']
    assert h['baseline_month'] < h['start_date'][:7] <= h['followup_month']
    assert 0 <= h['delivered_sessions'] <= h['planned_sessions']
    for month in [h['baseline_month'], h['followup_month']]:
        assert waves[f"{h['team_id']}-{month}"]['respondents'] > org['minimum_respondents']
    if h['option_id'].endswith('-3'):
        assert h['authority'] == 'District sponsor' and h['approved_budget'] >= 1800
for team_id in teams:
    episodes = sorted([h for h in history if h['team_id'] == team_id], key=lambda h: h['start_date'])
    assert all(a['followup_month'] < b['start_date'][:7] for a, b in zip(episodes, episodes[1:]))

# SQLite matches the JSON.
connection = sqlite3.connect(root / 'public/data/meridian.db')
assert connection.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
for name, table in [('sites', d['sites']), ('teams', d['teams']), ('workforce_monthly', d['monthly']), ('survey_waves', d['surveys']),
                    ('survey_responses', responses), ('employment_history', employees), ('employee_comments', d['comments']),
                    ('actions', d['actions']), ('interventions', history)]:
    assert connection.execute(f'SELECT COUNT(*) FROM {name}').fetchone()[0] == len(table), name
connection.close()
print('PASS: staff and survey reconciliation to the CSVs, monthly exits and cost to turnover_5yr.csv, '
      'earlier waves well formed, implementation histories and SQLite integrity.')
