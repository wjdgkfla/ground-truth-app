"""Rebuild the app's data tables from Staff_with_scores.csv and turnover_5yr.csv (synthetic).

Each school or district unit becomes one 'team'; sites are school-level groups. Survey scores are the
CSV answers. Exits come from turnover_5yr.csv, spread evenly over the months of each period.
Operating fields the CSVs do not contain (hours, absence, family feedback) are left at zero.
Run: python scripts/merge_csv_data.py   (stop the dev server first on Windows)
"""
import csv, json, random, re, sqlite3, zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT, PUBLIC = ROOT / 'data', ROOT / 'public' / 'data'
PUBLIC.mkdir(parents=True, exist_ok=True)
SURVEY_MONTH, FIRST_MONTH, LAST_MONTH = '2026-08', '2021-09', '2026-08'
# Earlier quarterly waves are illustrative: generated from each school's Fall 2026 scores (drifting a little lower
# the further back they sit). Only the SURVEY_MONTH wave comes from Staff_with_scores.csv.
WAVES = ['2024-12', '2025-03', '2025-06', '2025-09', '2025-12', '2026-03', '2026-06']
rng = random.Random(20261029)
UNITS = ['Central Administration & Management', 'Centrally Dispatched School Support', 'Pooled, Roving & Auxiliary Operations']
OVERRIDES = {'Duke Ellington School of the Arts': 'High', 'Oyster-Adams Bilingual School': 'Education campus',
             'CHOICE Academy': 'Alternative program', 'Inspiring Youth Program (Youth Services Center)': 'Alternative program'}
GROUPS = ['District-level units', 'Early learning', 'Elementary', 'Middle', 'High', 'Education campus', 'Alternative program']

def level(name):
    if name in UNITS: return 'District-level units'
    if name in OVERRIDES: return OVERRIDES[name]
    if re.search(r'Education Campus|CHEC', name): return 'Education campus'
    if 'Early Learning Center' in name: return 'Early learning'
    if 'Elementary' in name: return 'Elementary'
    if 'Middle' in name: return 'Middle'
    if re.search(r'High School|\bHS\b', name): return 'High'
    return 'Alternative program'

def rows(path):
    with open(path, newline='', encoding='utf8') as f: return list(csv.DictReader(f))

def months(start, end):
    y, m = map(int, start.split('-')); out = []
    while f'{y:04}-{m:02}' <= end:
        out.append(f'{y:04}-{m:02}'); y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out

def spread(total, keys):  # whole numbers, remainder to the earliest months
    base, extra = divmod(int(total), len(keys))
    return {k: base + (i < extra) for i, k in enumerate(keys)}

staff, turnover = rows(OUT / 'Staff_with_scores.csv'), rows(OUT / 'turnover_5yr.csv')
Q = [f'Q{i:02d}' for i in range(13)]
ITEMS = [('Q01', 'Expectations', 'Basic needs'), ('Q02', 'Resources', 'Basic needs'), ('Q03', 'Strengths', 'Individual'),
         ('Q04', 'Recognition', 'Individual'), ('Q05', 'Care', 'Individual'), ('Q06', 'Development support', 'Individual'),
         ('Q07', 'Voice', 'Teamwork'), ('Q08', 'Purpose', 'Teamwork'), ('Q09', 'Quality commitment', 'Teamwork'),
         ('Q10', 'Relationships', 'Teamwork'), ('Q11', 'Progress conversations', 'Growth'), ('Q12', 'Learning', 'Growth')]
names = sorted({r['School_Name'] for r in staff}, key=lambda n: (n not in UNITS, UNITS.index(n) if n in UNITS else 0, n))
sites = [{'id': f'S{i + 1:02}', 'name': g, 'abbreviation': g, 'region': 'District'} for i, g in enumerate(GROUPS)]
site_id = {g: s['id'] for g, s in zip(GROUPS, sites)}
people = defaultdict(list)
for r in staff: people[r['School_Name']].append(r)
teams = [{'id': f'T{i + 1:03}', 'site_id': site_id[level(n)], 'name': n, 'unit': level(n), 'shift': 'School day',
          'manager': 'Unit director' if n in UNITS else 'Principal', 'budgeted_headcount': len(people[n]), 'start_month': FIRST_MONTH}
         for i, n in enumerate(names)]
tid = {t['name']: t['id'] for t in teams}

# exits per team x month
vol, invol, cost = (defaultdict(int) for _ in range(3))
for r in turnover:
    y0 = int(r['period_start'][:4]); end = r['period_end'][:7]; start = r['period_start'][:7]
    ms = months(start, end); t = tid[r['school_name']]
    for store, field in ((vol, 'voluntary_exits'), (invol, 'involuntary_exits')):
        for m, v in spread(r[field], ms).items(): store[(t, m)] += v
    for m, v in spread(float(r['est_replacement_cost'] or 0), ms).items(): cost[(t, m)] += v
monthly = []
for t in teams:
    n = t['budgeted_headcount']
    for m in months(FIRST_MONTH, LAST_MONTH):
        v = vol[(t['id'], m)]
        monthly.append({'team_id': t['id'], 'month': m, 'headcount_start': n, 'hires': v, 'voluntary_exits': v,
                        'involuntary_exits': invol[(t['id'], m)], 'headcount_end': n, 'average_headcount': float(n),
                        'budgeted_headcount': n, 'scheduled_hours': 0, 'absence_hours': 0, 'overtime_hours': 0,
                        'worked_hours': 0, 'service_tasks': 0, 'target_service_tasks_per_hour': 1.0, 'family_responses': 0,
                        'family_favorable': 0, 'estimated_replacement_cost': round(cost[(t['id'], m)]), 'safety_incidents': 0})

surveys, responses = [], []
for t in teams:
    sid, ppl = f"{t['id']}-{SURVEY_MONTH}", people[t['name']]
    got = [[int(p[q]) if p[q] != '' else None for q in Q] for p in ppl]
    for i, g in enumerate(got):
        responses.append({'response_id': f'{sid}-R{i + 1:04}', 'survey_id': sid, 'team_id': t['id'], 'month': SURVEY_MONTH, **dict(zip(Q, g))})
    answered = [g for g in got if any(v is not None for v in g[1:])]
    vals = [v for g in answered for v in g[1:] if v is not None]
    means = {c: (round(sum(g[k + 1] for g in answered if g[k + 1] is not None) / sum(g[k + 1] is not None for g in answered), 4)
                 if any(g[k + 1] is not None for g in answered) else None) for k, (c, _, _) in enumerate(ITEMS)}
    surveys.append({'survey_id': sid, 'team_id': t['id'], 'month': SURVEY_MONTH, 'eligible': len(ppl), 'respondents': len(answered),
                    'valid_item_responses': len(vals), 'q12_sum': sum(vals), 'engagement_mean': round(sum(vals) / len(vals), 4), **means})
    for k, wm in enumerate(WAVES):
        steps = len(WAVES) - k
        item = {c: min(4.9, max(1.5, means[c] - .035 * steps + rng.gauss(0, .05))) for c, _, _ in ITEMS}
        resp = min(len(ppl), max(10, round(len(ppl) * rng.uniform(.80, .95))))
        valid = round(resp * 12 * .985)
        q12 = round(sum(item.values()) / 12 * valid)
        surveys.append({'survey_id': f"{t['id']}-{wm}", 'team_id': t['id'], 'month': wm, 'eligible': len(ppl), 'respondents': resp,
                        'valid_item_responses': valid, 'q12_sum': q12, 'engagement_mean': round(q12 / valid, 4),
                        **{c: round(v, 4) for c, v in item.items()}})

# Synthetic comments for the latest three waves (the dashboard shows the last six months), written from templates.
# Concerns follow each school's three lowest items. Its own generator keeps every other table unchanged.
crng = random.Random(20261030)
NEG = {
    'Expectations': ['Priorities change from week to week without much explanation.', 'Different leaders give different answers about what comes first.'],
    'Resources': ['Finding the supplies or equipment we need takes too much time.', 'When someone calls out there is little cover and the rest of us absorb the load.'],
    'Strengths': ['My role rarely uses what I am best at.', 'I would like more chances to do the work I am strongest at.'],
    'Recognition': ['Hard days pass without much acknowledgement.', 'I hear when something goes wrong more often than when it goes well.'],
    'Care': ['I am not sure anyone notices when a colleague is struggling.', 'Wellbeing comes up in meetings but little changes afterwards.'],
    'Development support': ['I would like a clearer path to the next role.', 'Training gets cancelled when we are short staffed.'],
    'Voice': ['We raise ideas but rarely hear what happened to them.', 'I would speak up more if I knew the feedback would be acted on.'],
    'Purpose': ['It is hard to see how our daily work connects to the school goals.', 'The goals feel set above us and rarely explained.'],
    'Quality commitment': ['Colleagues are not always held to the same standard.', 'Quick fixes win out over doing the job properly.'],
    'Relationships': ['Across teams we rarely get time to build working relationships.', 'It is hard to make friends at work when schedules rarely overlap.'],
    'Progress conversations': ['My last progress conversation was months ago.', 'Feedback conversations happen only when something goes wrong.'],
    'Learning': ['Protected learning time is the first thing cut when demand rises.', 'There is no time in the schedule to learn from experienced colleagues.'],
}
POS = ['My colleagues step in when a school day gets difficult.', 'Our leader follows up on concerns now.', 'I know who to ask when something needs fixing.',
       'People here care about doing good work.', 'The team meeting gave us a practical way to raise small problems.', 'The recent training was useful and immediately applicable.',
       'New staff are made to feel welcome.', 'I am proud of what our school does for students.']
CONTEXT = ['', '', ' It is more noticeable at busy times.', ' It affects new starters most.', ' We have discussed this in a staff meeting.', ' A small change would make a difference.']
by_id = {t['id']: t for t in teams}
comments = []
for sv in surveys:
    if sv['month'] < '2026-03' or by_id[sv['team_id']]['name'] in UNITS: continue
    weakest = [c for c, _, _ in sorted(ITEMS, key=lambda it: sv[it[0]] if sv[it[0]] is not None else 9)[:3]]
    label = {c: l for c, l, _ in ITEMS}
    for _ in range(min(sv['respondents'], crng.randint(2, 3))):
        if crng.random() < .6:
            theme = label[crng.choice(weakest)]; text, sentiment = crng.choice(NEG[theme]), 'Concern'
        else:
            theme = crng.choice(['Relationships', 'Care', 'Quality commitment']); text, sentiment = crng.choice(POS), 'Positive'
        comments.append({'comment_id': f'C{len(comments) + 1:05}', 'team_id': sv['team_id'], 'month': sv['month'], 'theme': theme,
                         'sentiment': sentiment, 'text': text + crng.choice(CONTEXT)})

# 72 playbook-history episodes, re-pointed at schools
old = json.loads((OUT / 'demo.json').read_text())
schools = [t for t in teams if t['name'] not in UNITS]
interventions = []
for i, h in enumerate(old['interventions']):
    t = schools[(i * 7) % len(schools)]
    interventions.append({**h, 'team_id': t['id'], 'team_name': t['name'], 'unit': t['unit'], 'headcount': t['budgeted_headcount']})
employees = [{'employee_id': p['Employee_ID'], 'team_id': tid[p['School_Name']], 'role': p['Job_Title'], 'department': p['Department'],
              'tenure': p['Tenure'], 'hire_date': None, 'exit_date': None, 'exit_type': None, 'exit_reason': None, 'annual_salary': None, 'fte': None} for p in staff]

dataset = {'organization': {'name': 'Columbia District School Workforce', 'description': 'Synthetic Columbia district school workforce demonstration',
           'disclaimer': 'Demonstration only: synthetic data; not official district statistics.', 'as_of': '2026-08-31',
           'planning_date': '2026-10-31', 'start_month': FIRST_MONTH, 'end_month': LAST_MONTH,
           'minimum_respondents': 9, 'replacement_cost_salary_fraction': 0.35, 'record_counts': {'employment_history': len(employees), 'survey_responses': len(responses)}},
           'sites': sites, 'items': [{'code': c, 'label': l, 'level': v} for c, l, v in ITEMS], 'teams': teams, 'monthly': monthly,
           'surveys': surveys, 'comments': comments, 'actions': [], 'interventions': interventions}
(OUT / 'demo.json').write_text(json.dumps(dataset, separators=(',', ':')))
(OUT / 'employees.json').write_text(json.dumps(employees, separators=(',', ':')))
(OUT / 'responses.json').write_text(json.dumps(responses, separators=(',', ':')))

COLS = {'employee_comments': ['comment_id', 'team_id', 'month', 'theme', 'sentiment', 'text'],
        'actions': ['id', 'plan_id', 'team_id', 'plan_title', 'theme', 'task', 'owner', 'created_date', 'due_date', 'status', 'budget', 'measure']}
tables = {'sites': sites, 'teams': teams, 'workforce_monthly': monthly, 'survey_waves': surveys, 'survey_responses': responses,
          'employment_history': employees, 'employee_comments': comments, 'actions': [], 'interventions': interventions}
db_path, build = PUBLIC / 'meridian.db', OUT / '.meridian.build.db'
build.unlink(missing_ok=True)
con = sqlite3.connect(build)


def kind(data, k):
    v = [r[k] for r in data if r[k] is not None]
    if not v:
        return 'TEXT'
    if all(isinstance(x, int) for x in v):
        return 'INTEGER'
    return 'REAL' if all(isinstance(x, (int, float)) for x in v) else 'TEXT'


for table, data in tables.items():
    keys = list(data[0]) if data else COLS[table]
    cols = ','.join('"%s" %s' % (k, kind(data, k)) for k in keys)
    con.execute('CREATE TABLE "%s" (%s)' % (table, cols))
    con.executemany('INSERT INTO "%s" VALUES (%s)' % (table, ','.join('?' for _ in keys)), [[r[k] for k in keys] for r in data])
    with (PUBLIC / f'{table}.csv').open('w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=keys)
        w.writeheader()
        w.writerows(data)
con.execute('CREATE INDEX team_month_idx ON workforce_monthly(team_id,month)')
con.execute('CREATE INDEX survey_team_idx ON survey_waves(team_id,month)')
con.execute('CREATE INDEX response_wave_idx ON survey_responses(survey_id)')
con.commit()
con.close()
build.replace(db_path)

manifest = {'provenance': 'Built from Staff_with_scores.csv and turnover_5yr.csv (synthetic). Schools and district units stand in for teams.',
            'tables': {k: len(v) for k, v in tables.items()}, 'period': f'{FIRST_MONTH} to {LAST_MONTH}',
            'limitations': ['Turnover was generated to move with engagement; it is not measured', 'Only the 2026-08 survey wave comes from Staff_with_scores.csv; the seven earlier quarterly waves are illustrative, generated from it',
                            'No hours, absence or family-feedback data; those fields are zero',
                            'Employee comments are synthetic, written from templates for the latest three waves; they are not real feedback']}
(OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2))
dp = OUT / 'dictionary.json'
dictionary = json.loads(dp.read_text()) if dp.exists() else {'tables': {}}
for name, data in tables.items():
    dictionary.setdefault('tables', {}).setdefault(name, {})['fields'] = list(data[0]) if data else COLS[name]
dp.write_text(json.dumps(dictionary, indent=2))
with zipfile.ZipFile(PUBLIC / 'meridian-data-package.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for name in tables:
        z.write(PUBLIC / f'{name}.csv', f'{name}.csv')
    z.write(db_path, 'meridian.db')
    z.write(OUT / 'manifest.json', 'manifest.json')
    z.write(dp, 'dictionary.json')
print(json.dumps(manifest, indent=2))
