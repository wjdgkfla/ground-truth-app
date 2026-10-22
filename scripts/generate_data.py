"""Reproducible synthetic school workforce data; real district names, no real staff or students.

Latent management, demand, labour-market and staffing factors jointly influence
survey ratings and outcomes. They intentionally do not imply a causal estimate.
"""
import calendar
import csv
import json
import math
import random
import sqlite3
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data'
PUBLIC = ROOT / 'public' / 'data'
OUT.mkdir(exist_ok=True)
PUBLIC.mkdir(parents=True, exist_ok=True)
rng = random.Random(20261014)

def clamp(x, a, b):
    return max(a, min(b, x))

def month_string(i):
    absolute = 2024 * 12 + 9 + i
    return f'{absolute // 12:04}-{absolute % 12 + 1:02}'

def date_in_month(month):
    y, m = map(int, month.split('-'))
    return f'{month}-{rng.randint(1, calendar.monthrange(y, m)[1]):02}'

sites = [
    {'id': 'S01', 'name': 'Fairfax County Public Schools', 'abbreviation': 'FCPS', 'region': 'Virginia'},
    {'id': 'S02', 'name': 'Loudoun County Public Schools', 'abbreviation': 'LCPS', 'region': 'Virginia'},
    {'id': 'S03', 'name': 'Prince William County Public Schools', 'abbreviation': 'PWCS', 'region': 'Virginia'},
]
units = [
    ('Elementary Teachers', 'School day', 48, 79000, 'Elementary teacher', .18),
    ('Secondary Teachers', 'School day', 58, 81000, 'Secondary teacher', .17),
    ('Special Education', 'School day', 38, 83000, 'Special education teacher', .22),
    ('Student Support', 'School day', 32, 76000, 'School counselor', .16),
    ('School Operations', 'School day', 35, 49000, 'School administrative assistant', .20),
    ('Instructional Assistants', 'School day', 26, 39000, 'Instructional assistant', .23),
    ('Transportation', 'Split day', 48, 46000, 'School bus driver', .24),
    ('School Nutrition', 'School day', 58, 38000, 'School nutrition assistant', .23),
    ('Technology Support', 'School day', 38, 74000, 'Instructional technology specialist', .18),
    ('Facilities', 'Evening', 32, 52000, 'Facilities technician', .16),
    ('English Learner Support', 'School day', 35, 77000, 'English learner teacher', .19),
    ('Library Services', 'School day', 26, 75000, 'School librarian', .17),
]
first = ['Morgan', 'Avery', 'Jordan', 'Taylor', 'Casey', 'Alex', 'Riley', 'Sam', 'Jamie', 'Cameron', 'Drew', 'Robin']
last = ['Bennett', 'Nguyen', 'Patel', 'Reed', 'Brooks', 'Chen', 'Ortiz', 'Walker', 'Shah', 'Lewis', 'Kim', 'Rivera']
items = [
    ('Q01', 'Expectations', 'Basic needs'), ('Q02', 'Resources', 'Basic needs'),
    ('Q03', 'Strengths', 'Individual'), ('Q04', 'Recognition', 'Individual'),
    ('Q05', 'Care', 'Individual'), ('Q06', 'Development support', 'Individual'),
    ('Q07', 'Voice', 'Teamwork'), ('Q08', 'Purpose', 'Teamwork'),
    ('Q09', 'Quality commitment', 'Teamwork'), ('Q10', 'Relationships', 'Teamwork'),
    ('Q11', 'Progress conversations', 'Growth'), ('Q12', 'Learning', 'Growth'),
]
teams, employees, monthly, surveys, responses, comments, actions = [], [], [], [], [], [], []
employee_sequence = 0

def hire(team, month, initial=False):
    global employee_sequence
    employee_sequence += 1
    if initial:
        years = rng.randint(0, 11)
        hire_date = f'{2024 - years}-{rng.randint(1, 9):02}-{rng.randint(1, 28):02}'
    else:
        hire_date = date_in_month(month)
    e = {
        'employee_id': f'E{employee_sequence:05}', 'team_id': team['id'],
        'role': team['_role'], 'hire_date': hire_date, 'exit_date': None,
        'exit_type': None, 'exit_reason': None,
        'annual_salary': round(team['_salary'] * rng.uniform(.86, 1.19) / 100) * 100,
        'fte': rng.choices([1.0, .8, .6], [80, 15, 5])[0],
    }
    employees.append(e)
    return e

negative = {
    'Resources': ['Finding a working workstation takes too much time at the start of the school day.', 'The schedule leaves little cover when someone calls out.', 'We have the supplies, but getting them to the right place is slow.', 'Two people called out and the rest of us absorbed the load.'],
    'Recognition': ['The difficult school days pass without much acknowledgement.', 'I hear when something goes wrong more often than when it goes well.', 'Recognition tends to go to the same few people.', 'Small wins on the support teams rarely get noticed.'],
    'Development support': ['I would like a clearer path to the next role.', 'Training gets cancelled when we are short staffed.', 'I am not sure which skills would help me progress here.', 'I asked about development but there has not been a follow-up.'],
    'Voice': ['We raise workflow ideas but rarely hear what happened to them.', 'I would speak up more if I knew the feedback would be acted on.', 'Changes arrive before the team has a chance to comment.', 'The team sees the coordination problems but has little input into the fix.'],
    'Expectations': ['Priorities change between school days without much explanation.', 'Different supervisors give different answers about what comes first.', 'We need a clearer coordination about unfinished work.', 'I know my role but not always what matters most on a busy day.'],
    'Learning': ['Protected learning time is the first thing cut when demand rises.', 'Cross-training would help, but there is no time in the schedule.', 'I would like more chances to learn from experienced colleagues.', 'It has been months since I could attend a learning session.'],
}
positive = ['My colleagues step in when a school day gets difficult.', 'Our supervisor follows up on concerns now.', 'The coordination checklist has reduced confusion for new staff.', 'I know who to ask when something needs fixing.', 'People here care about doing good work.', 'The team meeting gave us a practical way to raise small problems.', 'The recent training was useful and immediately applicable.', 'I appreciate having a say in our scheduling arrangements.']
contexts = ['', ' It is more noticeable during peak periods.', ' It affects new starters most.', ' The last few weeks have been especially busy.', ' We have discussed this in the staff meeting.', ' There has been some improvement since spring.', ' It varies depending on who is covering.', ' I still enjoy working with the team.', ' A small change would make a difference.']

for si, site in enumerate(sites):
    for ui, (unit, shift, target, salary, role, turnover) in enumerate(units):
        team = {'id': f'T{si * len(units) + ui + 1:02}', 'site_id': site['id'],
                'name': f'{site["abbreviation"]} {unit}', 'unit': unit, 'shift': shift,
                'manager': f'{first[(si * len(units) + ui) % len(first)]} {last[(si * 3 + ui) % len(last)]}',
                'budgeted_headcount': target + rng.randint(-4, 7), 'start_month': '2024-10',
                '_salary': salary, '_role': role, '_turnover': turnover,
                '_culture': rng.normalvariate(0, .34), '_market': rng.normalvariate(0, .04),
                '_resources': rng.normalvariate(0, .23), '_recognition': rng.normalvariate(0, .25),
                '_growth': rng.normalvariate(0, .28)}
        teams.append(team)

# Contrasting cases: shortage, recovery, high-engagement/high-exit labour market,
# and lower engagement with stable tenure. They prevent a perfectly tidy story.
teams[0].update(_culture=-.3, _resources=-.45)
teams[7].update(_culture=-.36, _recognition=-.6)
teams[14].update(_culture=.44, _market=.14)
teams[23].update(_culture=-.36, _market=-.13)
teams.append({'id':'T37', 'site_id':'S03', 'name':'PWCS New Educator Support', 'unit':'Student Support',
              'shift':'School day', 'manager':'Dana Ellis', 'budgeted_headcount':24, 'start_month':'2026-07',
              '_salary':76000, '_role':'Teacher mentor', '_turnover':.14,
              '_culture':.2, '_market':0, '_resources':0, '_recognition':0, '_growth':0})

for team in teams:
    start_i = 21 if team['id'] == 'T37' else 0
    active = [hire(team, month_string(start_i), True) for _ in range(round(team['budgeted_headcount'] * rng.uniform(.90, 1.0)))]
    previous_need = None
    for mi in range(start_i, 24):
        month = month_string(mi)
        number = int(month[-2:])
        season = .22 if number in [8, 9, 5] else (-.08 if number in [6, 7] else 0)
        pressure = season + rng.normalvariate(0, .16)
        if team['id'] == 'T01' and mi >= 11:
            pressure += .38
        recovery = min(1, max(0, (mi - 14) / 7)) if team['id'] in ['T08', 'T19', 'T31'] else 0
        # Balanced secular improvement, differing item-specific experiences.
        base = 3.68 + team['_culture'] + .12 * mi / 23 - .20 * pressure
        latent = [base+.20, base-.28+team['_resources']-.40*pressure,
                  base+.16, base-.26+team['_recognition']+.58*recovery,
                  base+.26, base-.18+team['_growth']+.20*recovery,
                  base-.18, base+.36, base+.23, base+.07, base-.16+.32*recovery,
                  base-.10+team['_growth']]
        if team['id']=='T01' and mi>=11:
            latent[1] -= .32
            latent[0] -= .12
        latent = [clamp(v, 2.2, 4.65) for v in latent]
        # Lagged, noisy relations, including market and seasonal confounders.
        need = sum(latent)/12
        lag = previous_need if previous_need is not None else need
        annual_hazard = clamp(team['_turnover'] + team['_market'] + .12*(3.8-lag) + .08*pressure - .035*recovery, .05, .48)
        beginning = len(active)
        voluntary, involuntary, exits = 0, 0, []
        for e in list(active):
            if rng.random() < annual_hazard / 12:
                e['exit_date'] = date_in_month(month)
                e['exit_type'] = 'Voluntary'
                e['exit_reason'] = rng.choices(['Career opportunity', 'Schedule and workload', 'Compensation', 'Relocation', 'Personal reasons'], [30, 25+int(10*pressure), 24, 11, 10])[0]
                active.remove(e)
                exits.append(e)
                voluntary += 1
            elif rng.random() < .014/12:
                e['exit_date'] = date_in_month(month)
                e['exit_type'] = 'Involuntary'
                e['exit_reason'] = 'Employment ended'
                active.remove(e)
                exits.append(e)
                involuntary += 1
        gap = team['budgeted_headcount'] - len(active)
        hiring_capacity = .48 if pressure > .4 else .68
        hires = max(0, sum(rng.random() < hiring_capacity for _ in range(max(0, gap))))
        for _ in range(hires):
            active.append(hire(team, month))
        ending = len(active)
        avg = (beginning + ending)/2
        scheduled = round(avg * 160 * .94)
        absent = round(scheduled * clamp(.039+.015*pressure+.009*(3.8-need)+rng.normalvariate(0,.006),.016,.088))
        overtime = round(scheduled * clamp(.045+.13*max(0,1-avg/team['budgeted_headcount'])+.07*max(0,pressure)+rng.normalvariate(0,.012),.012,.16))
        worked = scheduled - absent + overtime
        nominal_rate = 1.0  # Synthetic service-task index; not student achievement or teacher effectiveness.
        prod = clamp(98+5.2*(need-3.8)-6*pressure+rng.normalvariate(0,4),75,118)
        service_tasks = round(worked * nominal_rate * prod/100)
        answered = rng.randint(45, 130)
        favorable_rate = clamp(.79+.048*(need-3.8)-.035*pressure+rng.normalvariate(0,.035),.60,.96)
        favorable = sum(rng.random()<favorable_rate for _ in range(answered))
        monthly.append({'team_id':team['id'],'month':month,'headcount_start':beginning,
                        'hires':hires,'voluntary_exits':voluntary,'involuntary_exits':involuntary,
                        'headcount_end':ending,'average_headcount':avg,
                        'budgeted_headcount':team['budgeted_headcount'],'scheduled_hours':scheduled,
                        'absence_hours':absent,'overtime_hours':overtime,'worked_hours':worked,
                        'service_tasks':service_tasks,'target_service_tasks_per_hour':nominal_rate,
                        'family_responses':answered,'family_favorable':favorable,
                        'estimated_replacement_cost':round(sum(e['annual_salary']*.35 for e in exits if e['exit_type']=='Voluntary')),
                        'safety_incidents':sum(rng.random()<.0014*(1+max(0,pressure)) for _ in range(max(1,round(avg))))})
        if mi % 3 == 2:
            survey_id = f'{team["id"]}-{month}'
            eligible = ending
            response_rate = clamp(.79+.07*(need-3.8)+rng.normalvariate(0,.045),.50,.94)
            respondents = min(eligible,max(1,round(eligible*response_rate)))
            survey_rows = []
            for ri in range(respondents):
                disposition = rng.normalvariate(0,.37)
                ratings = {}
                for (code, _, _), v in zip(items, latent):
                    rating = None if rng.random()<.016 else round(clamp(v+disposition+rng.normalvariate(0,.68),1,5))
                    ratings[code] = rating
                q00 = round(clamp(need+.10+disposition+rng.normalvariate(0,.63),1,5))
                survey_rows.append({'response_id':f'{survey_id}-R{ri+1:03}','survey_id':survey_id,
                                    'team_id':team['id'],'month':month,'Q00':q00,**ratings})
            responses.extend(survey_rows)
            valid_scores = [v for r in survey_rows for k,v in r.items() if k.startswith('Q') and k!='Q00' and v is not None]
            item_means = {code:round(sum(r[code] for r in survey_rows if r[code] is not None)/sum(r[code] is not None for r in survey_rows),4) if any(r[code] is not None for r in survey_rows) else None for code,_,_ in items}
            surveys.append({'survey_id':survey_id,'team_id':team['id'],'month':month,
                            'eligible':eligible,'respondents':respondents,'valid_item_responses':len(valid_scores),
                            'q12_sum':sum(valid_scores),'engagement_mean':round(sum(valid_scores)/len(valid_scores),4),
                            **item_means})
            weakest = sorted(zip(items,latent),key=lambda pair:pair[1])[:3]
            for ci in range(min(respondents, rng.randint(3, 7))):
                negative_comment = rng.random()<.60
                if negative_comment:
                    theme = rng.choice(weakest)[0][1]
                    pool = negative.get(theme,negative['Development support'])
                    theme = theme if theme in negative else 'Development support'
                    text = rng.choice(pool)+rng.choice(contexts)
                    sentiment = 'Concern'
                else:
                    theme = rng.choice(['Relationships','Care','Quality commitment'])
                    text = rng.choice(positive)+rng.choice(contexts)
                    sentiment = 'Positive'
                comments.append({'comment_id':f'C{len(comments)+1:05}','team_id':team['id'],
                                 'month':month,'theme':theme,'sentiment':sentiment,'text':text})
        previous_need = need

seed_plans = [('T08','Recognition','Staff recognition routine'),('T19','Resources','Resource and coordination review'),('T31','Progress conversations','Monthly progress check-ins')]
for ti, theme, title in seed_plans:
    team=next(t for t in teams if t['id']==ti)
    for ai,task in enumerate(['Listen to the team and agree the priority','Launch the agreed management routine','Review completion and team feedback','Compare engagement and operational outcomes']):
        actions.append({'id':f'A-{ti}-{ai+1}','plan_id':f'P-{ti}','team_id':ti,'plan_title':title,
                        'theme':theme,'task':task,'owner':team['manager'] if ai!=1 else 'Team leads',
                        'created_date':'2026-03-02','due_date':['2026-03-13','2026-03-27','2026-06-12','2026-10-09' if ti=='T08' else '2026-10-23'][ai],
                        'status':'Done' if ai<3 else 'In progress','budget':1200 if ai==1 else 0,
                        'measure':['Meeting and priority recorded','Weekly routine logged','Staff pulse and completion review','Quarterly comparison with staffing context'][ai]})

catalog=json.loads((OUT/'interventions.json').read_text())
interventions=[]
baseline_months=['2024-12','2025-03','2025-06','2025-09','2025-12','2026-03']
for ni,need in enumerate(catalog):
    for j in range(6):
        team=teams[(ni*6+j)%36]
        before=baseline_months[(ni//6)*3+j%3]
        absolute=int(before[:4])*12+int(before[5:])-1
        following=f'{(absolute+3)//12:04}-{(absolute+3)%12+1:02}'
        launch=f'{(absolute+1)//12:04}-{(absolute+1)%12+1:02}-05'
        oi=j%3
        idx=ni*6+j
        # Independent deterministic implementation records; no changes to existing workforce RNG.
        status=['Completed','Completed','Adapted','Stalled','Stopped'][idx%5]
        delivered={'Completed':12,'Adapted':8,'Stalled':3,'Stopped':5}[status]
        barrier={'Completed':'One session rescheduled around service demand; all staff groups reached.',
                 'Adapted':'Attendance fell on split schedules; moved the routine to coordination overlap.',
                 'Stalled':'Coverage vacancies prevented protected time; district champion support requested.',
                 'Stopped':'Team reported added workload; paused the routine and agreed a simpler approach.'}[status]
        workforce=next(r for r in monthly if r['team_id']==team['id'] and r['month']==before)
        interventions.append({'id':f'I{idx+1:03}','team_id':team['id'],'team_name':team['name'],
            'unit':team['unit'],'headcount':workforce['headcount_end'],'item_code':need['code'],
            'theme':need['theme'],'option_id':f'{need["code"]}-{oi+1}','title':need['options'][oi][0],
            'baseline_month':before,'start_date':launch,'followup_month':following,
            'change':['Team turnover or new hires','Higher service demand','New manager','Schedule or workflow change'][idx%4],
            'manager_minutes_week':[10,30,60][oi],'approved_budget':[0,350,1800][oi],
            'authority':'District sponsor' if oi==2 else 'Team manager','planned_sessions':12,
            'delivered_sessions':delivered,'status':status,'barrier':barrier,
            'followup_decision':{'Completed':'Continue with monthly checks','Adapted':'Adapt timing and review in 30 days','Stalled':'Escalate coverage barrier before restarting','Stopped':'Stop and discuss a lower-burden alternative'}[status]})

public_teams=[{k:v for k,v in t.items() if not k.startswith('_')} for t in teams]
dataset={'organization':{'name':'Virginia School Workforce','description':'Synthetic public-school workforce demonstration',
                         'disclaimer':'Demonstration only — synthetic workforce data; not official district statistics or an endorsement. Staff groups are fictional samples, not district-wide totals.',
                         'as_of':'2026-09-30','planning_date':'2026-10-16','start_month':'2024-10','end_month':'2026-09',
                         'minimum_respondents':5,'replacement_cost_salary_fraction':.35},
         'sites':sites,'items':[{'code':c,'label':l,'level':v} for c,l,v in items],
         'teams':public_teams,'monthly':monthly,'surveys':surveys,'comments':comments,'actions':actions,'interventions':interventions}
dataset['organization']['record_counts']={'employment_history':len(employees)}
(OUT/'demo.json').write_text(json.dumps(dataset,separators=(',',':')))
(OUT/'employees.json').write_text(json.dumps(employees,separators=(',',':')))
(OUT/'responses.json').write_text(json.dumps(responses,separators=(',',':')))

tables={'sites':sites,'teams':public_teams,'workforce_monthly':monthly,'survey_waves':surveys,
        'survey_responses':responses,'employment_history':employees,'employee_comments':comments,'actions':actions,'interventions':interventions}
db_path=PUBLIC/'meridian.db'
build_path=OUT/'.meridian.build.db'
if build_path.exists():
    build_path.unlink()
connection=sqlite3.connect(build_path)
for table, rows in tables.items():
    keys=list(rows[0])
    def sql_type(k):
        values=[r[k] for r in rows if r[k] is not None]
        if not values:
            return 'TEXT'
        return 'INTEGER' if all(isinstance(v,int) for v in values) else ('REAL' if all(isinstance(v,(int,float)) for v in values) else 'TEXT')
    columns=','.join(f'"{k}" {sql_type(k)}' for k in keys)
    connection.execute(f'CREATE TABLE "{table}" ({columns})')
    connection.executemany(f'INSERT INTO "{table}" VALUES ({",".join("?" for _ in keys)})',[[r[k] for k in keys] for r in rows])
    with (PUBLIC/f'{table}.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=keys)
        writer.writeheader()
        writer.writerows(rows)
connection.execute('CREATE INDEX team_month_idx ON workforce_monthly(team_id,month)')
connection.execute('CREATE INDEX survey_team_idx ON survey_waves(team_id,month)')
connection.execute('CREATE INDEX response_wave_idx ON survey_responses(survey_id)')
connection.commit()
connection.close()
build_path.replace(db_path)

manifest={'seed':20261014,'provenance':'Purpose-built synthetic capstone data; real district names used for illustration only; all workforce records and people are synthetic, not official district statistics.',
          'tables':{k:len(v) for k,v in tables.items()},'period':'2024-10 to 2026-09',
          'generation':'Shared latent management, staffing, market and seasonal factors; lagged noisy outcomes.',
          'limitations':['No causal interpretation of generated associations','No Gallup percentile norms or engagement-index classification are fabricated','Anonymous survey response IDs are not linked to employee identities','Small-team surveys must be suppressed at five or fewer respondents','Replacement cost multiplier is an editable planning assumption, not research evidence']}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
dictionary_path=OUT/'dictionary.json'
dictionary=json.loads(dictionary_path.read_text()) if dictionary_path.exists() else {'tables':{}}
dictionary.setdefault('tables',{})['interventions']={'grain':'One team implementation episode; 72 episodes, all 12 needs and 36 options.','joins':'team_id → teams.id; team_id + baseline_month / followup_month → survey_waves and workforce_monthly. Item code selects the surveyed need.','units':'Manager minutes per week; approved budget in USD; delivered/planned sessions over the implementation period.','interpretation':'Baseline and follow-up waves are separate quarters; implementation is not assigned experimentally. No estimated causal effect. Same-team episodes occur in separate periods.'}
for name,rows in tables.items():
    dictionary.setdefault('tables',{}).setdefault(name,{})['fields']=list(rows[0])
dictionary_path.write_text(json.dumps(dictionary,indent=2))
with zipfile.ZipFile(PUBLIC/'meridian-data-package.zip','w',zipfile.ZIP_DEFLATED) as package:
    for name in tables:
        package.write(PUBLIC/f'{name}.csv',f'{name}.csv')
    package.write(db_path,'meridian.db')
    package.write(OUT/'manifest.json','manifest.json')
    package.write(dictionary_path,'dictionary.json')
    package.writestr('README.txt','Virginia School Workforce capstone data package. Fictional, reproducibly generated records.\nSee manifest.json for provenance and dictionary.json for grains, joins and units.\nNo real employees, students or Gallup client data.\n')
print(json.dumps(manifest,indent=2))
