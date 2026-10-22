"""Validate generated public data contracts against employment and survey records."""
import json
import sqlite3
from pathlib import Path

root=Path(__file__).resolve().parents[1]
d=json.loads((root/'data/demo.json').read_text())
employees=json.loads((root/'data/employees.json').read_text())
responses=json.loads((root/'data/responses.json').read_text())
team_ids={t['id'] for t in d['teams']}
assert len(team_ids)==len(d['teams'])
assert len({r['response_id'] for r in responses})==len(responses)
assert len({e['employee_id'] for e in employees})==len(employees)
waves={s['survey_id']:s for s in d['surveys']}
for r in responses:
    assert r['team_id'] in team_ids and r['survey_id'] in waves
    assert all(r[f'Q{i:02}'] is None or 1<=r[f'Q{i:02}']<=5 for i in range(13))
for e in employees:
    assert e['team_id'] in team_ids
    assert e['exit_date'] is None or e['hire_date']<=e['exit_date']
    assert e['annual_salary']>0
    assert .0<e['fte']<=1
for t in d['teams']:
    previous=None
    team_employees=[e for e in employees if e['team_id']==t['id']]
    for r in sorted([r for r in d['monthly'] if r['team_id']==t['id']],key=lambda x:x['month']):
        month=r['month']
        assert r['headcount_start']+r['hires']-r['voluntary_exits']-r['involuntary_exits']==r['headcount_end']
        assert r['average_headcount']==(r['headcount_start']+r['headcount_end'])/2
        assert previous is None or previous==r['headcount_start']
        current_hires=sum(e['hire_date'][:7]==month for e in team_employees)
        exits=[e for e in team_employees if e['exit_date'] and e['exit_date'][:7]==month]
        active=sum(e['hire_date'][:7]<=month and (e['exit_date'] is None or e['exit_date'][:7]>month) for e in team_employees)
        assert current_hires==r['hires']
        assert sum(e['exit_type']=='Voluntary' for e in exits)==r['voluntary_exits']
        assert sum(e['exit_type']=='Involuntary' for e in exits)==r['involuntary_exits']
        assert active==r['headcount_end']
        expected_cost=round(sum(e['annual_salary']*.35 for e in exits if e['exit_type']=='Voluntary'))
        assert expected_cost==r['estimated_replacement_cost']
        assert 0<=r['absence_hours']<r['scheduled_hours']
        assert r['scheduled_hours']-r['absence_hours']+r['overtime_hours']==r['worked_hours']
        assert 0<=r['family_favorable']<=r['family_responses']
        previous=r['headcount_end']
for sid,wave in waves.items():
    raw=[r for r in responses if r['survey_id']==sid]
    assert len(raw)==wave['respondents']<=wave['eligible']
    values=[r[f'Q{i:02}'] for r in raw for i in range(1,13) if r[f'Q{i:02}'] is not None]
    assert sum(values)==wave['q12_sum']
    assert len(values)==wave['valid_item_responses']
    assert round(sum(values)/len(values),4)==wave['engagement_mean']
    for i in range(1,13):
        values=[r[f'Q{i:02}'] for r in raw if r[f'Q{i:02}'] is not None]
        assert wave[f'Q{i:02}']==(round(sum(values)/len(values),4) if values else None)
history=d['interventions']
assert len(history)==72 and len({h['id'] for h in history})==72
assert {h['item_code'] for h in history}=={f'Q{i:02}' for i in range(1,13)}
assert len({h['option_id'] for h in history})==36
assert {'Completed','Adapted','Stalled','Stopped'}=={h['status'] for h in history}
for h in history:
    assert h['team_id'] in team_ids
    assert h['baseline_month']<h['start_date'][:7]<=h['followup_month']
    assert 0<=h['delivered_sessions']<=h['planned_sessions']
    for month in [h['baseline_month'],h['followup_month']]:
        wave=next(w for w in d['surveys'] if w['team_id']==h['team_id'] and w['month']==month)
        assert wave['respondents']>d['organization']['minimum_respondents']
    if h['option_id'].endswith('-3'):
        assert h['authority']=='District sponsor' and h['approved_budget']>=1800
for team_id in team_ids:
    episodes=sorted([h for h in history if h['team_id']==team_id],key=lambda h:h['start_date'])
    assert all(a['followup_month']<b['start_date'][:7] for a,b in zip(episodes,episodes[1:]))
connection=sqlite3.connect(root/'public/data/meridian.db')
assert connection.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
for name,rows in [('teams',d['teams']),('workforce_monthly',d['monthly']),('survey_waves',d['surveys']),('survey_responses',responses),('employment_history',employees),('employee_comments',d['comments']),('interventions',history)]:
    assert connection.execute(f'SELECT COUNT(*) FROM {name}').fetchone()[0]==len(rows)
print('PASS: workforce, employment, salaries/costs, survey reconciliation, hours, outcomes, implementation dates/coverage/delivery, non-overlapping episodes and SQLite integrity.')
