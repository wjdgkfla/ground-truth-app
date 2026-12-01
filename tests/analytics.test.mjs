import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {aggregate,monthShift,surveyAggregate,scenario,correlation,teamSummaries,overview,createPlan,commentSummary} from '../lib/analytics.mjs';
import {compileQuery,runQuery} from '../lib/query.mjs';
import {answerQuestion,interpretQuestion} from '../lib/analyst.mjs';
import {retrieve} from '../lib/retrieval.mjs';
import {briefHtml,calendarText,csvText} from '../lib/exports.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../data/demo.json',import.meta.url)));
const docs=JSON.parse(fs.readFileSync(new URL('../data/knowledge.json',import.meta.url)));
const db=new DatabaseSync(fileURLToPath(new URL('../public/data/meridian.db',import.meta.url)),{readOnly:true});

test('Annualized rates use summed headcount by month, not number of team rows',()=>{
  // Independent worked example: 2 months, 100+200 staff each month,
  // 10 departures total. 10/300*(12/2)=20%, not 40%.
  const rows=[['2026-01',100,2],['2026-01',200,3],['2026-02',100,1],['2026-02',200,4]].map(([month,h,exits])=>({month,average_headcount:h,headcount_end:h,voluntary_exits:exits,scheduled_hours:1000,absence_hours:40,overtime_hours:60,worked_hours:1020,target_service_tasks_per_hour:2,service_tasks:2040,family_responses:100,family_favorable:80,budgeted_headcount:h,estimated_replacement_cost:exits*10000}));
  const m=aggregate(rows);
  assert.equal(m.months,2);assert.equal(m.headcount,300);assert.equal(m.averageHeadcount,300);
  assert.equal(m.turnover,.2);assert.equal(m.absence,.04);assert.equal(m.overtime,.06);assert.equal(m.familyExperience,.8);assert.equal(m.productivity,100);assert.equal(m.costPerExit,10000);
});
test('Zero events remain zero while missing denominators are unavailable',()=>{
  assert.equal(aggregate([]).turnover,null);
  const zero=aggregate([{month:'2026-09',average_headcount:30,voluntary_exits:0,headcount_end:30}]);
  assert.equal(zero.turnover,0);assert.equal(zero.absence,null);assert.equal(zero.costPerExit,null);
});
test('Month windows cross year boundaries correctly',()=>{
  assert.equal(monthShift('2026-01',-1),'2025-12');assert.equal(monthShift('2026-09',-11),'2025-10');assert.equal(monthShift('2026-09',-23),'2024-10');
});
test('Survey means pool valid item responses and exclude small waves',()=>{
  // 100/25 + 360/90 => 460/115 = 4.0. A wave of 9 respondents is under the 10-person rule and must not alter it.
  const waves=[{respondents:12,eligible:16,q12_sum:100,valid_item_responses:25},{respondents:18,eligible:24,q12_sum:360,valid_item_responses:90},{respondents:9,eligible:12,q12_sum:5,valid_item_responses:5}];
  const s=surveyAggregate(waves,data);assert.equal(s.engagement,4);assert.equal(s.respondents,30);assert.equal(s.responseRate,.75);assert.equal(s.withheldTeams,1);
});
test('Planning scenario matches a worked business example and exposes invalid assumptions',()=>{
  // 100 staff × 3pp = 3 avoided departures; $20k each minus $15k cost.
  const s=scenario({averageHeadcount:100,turnover:.2},{reductionPoints:3,costPerExit:20000,programCost:15000});
  assert.equal(s.avoided,3);assert.equal(s.gross,60000);assert.equal(s.net,45000);assert.equal(s.roi,3);assert.equal(s.breakEvenPoints,.75);
  assert.equal(scenario({averageHeadcount:100,turnover:.2},{reductionPoints:0,costPerExit:0,programCost:0}).roi,null);
  assert.throws(()=>scenario({averageHeadcount:100,turnover:.2},{reductionPoints:21,costPerExit:20000,programCost:0}));
  assert.throws(()=>scenario({averageHeadcount:100,turnover:.2},{reductionPoints:-1,costPerExit:20000,programCost:0}));
});
test('Correlation has an independent perfectly inverse oracle and handles constants',()=>{
  assert.equal(correlation([[1,4],[2,3],[3,2],[4,1]]).r,-1);assert.equal(correlation([[1,2],[1,3],[1,4]]).r,null);assert.equal(correlation([[1,2],[2,3]]).r,null);
});
test('SQL tool returns the same business rates as independently aggregated records',()=>{
  const result=runQuery(db,'turnover',{siteId:'S01',months:12},'2026-08');
  const teams=teamSummaries(data,{siteId:'S01',months:12});
  assert.equal(result.rows.length,3);
  for(const row of result.rows){const t=teams.find(t=>t.id===row.id);assert.equal(row.voluntary_exits,t.exits);assert.ok(Math.abs(row.annualized_turnover_pct-t.turnover*100)<.006);}
});
test('Query compiler binds malicious filter strings instead of executing them',()=>{
  const malicious="S01' OR 1=1 --";
  const q=compileQuery('turnover',{siteId:malicious,months:12});
  assert.equal(q.params.at(-1),malicious);
  assert.equal(db.prepare(q.sql).all(...q.params).length,0);
  assert.throws(()=>compileQuery('DROP TABLE teams',{}));
  assert.throws(()=>compileQuery('turnover',{months:10000}));
  assert.throws(()=>db.prepare('DELETE FROM teams').run());
});
test('Small team exposes no engagement scores, item ranks, or feedback',()=>{
  const fixture={...data,surveys:data.surveys.map(s=>s.team_id==='T001'?{...s,respondents:4}:s)};
  const small=teamSummaries(fixture,{teamId:'T001',months:12})[0];
  assert.equal(small.suppressed,true);assert.equal(small.engagement,null);assert.equal(small.gaps.length,0);assert.equal(commentSummary(fixture,'T001').length,0);
  const privacyDb=new DatabaseSync(':memory:');
  try {
    for(const table of ['teams','workforce_monthly','survey_waves']){
      privacyDb.exec(db.prepare('SELECT sql FROM sqlite_master WHERE name=?').get(table).sql);
      for(const row of db.prepare(`SELECT * FROM ${table}`).all()){
        privacyDb.prepare(`INSERT INTO ${table} VALUES (${Object.keys(row).map(()=>'?').join(',')})`).run(...Object.values(row));
      }
    }
    privacyDb.exec("UPDATE survey_waves SET respondents=4 WHERE team_id='T001'");
    assert.equal(runQuery(privacyDb,'engagement',{teamId:'T001',months:12},'2026-08').rows.length,0);
  } finally {privacyDb.close();}
});
test('Guided analyst interprets explicit teams and refuses individual causal claims',()=>{
  const plan=answerQuestion('Recommend an action plan for Garrison Elementary School',data,docs,{months:12});
  assert.equal(plan.intent,'plan');assert.equal(plan.focusTeamId,'T036');assert.equal(plan.nextAction,'plan');assert.ok(plan.sources.some(s=>s.kind==='Gallup guidance'));
  assert.equal(interpretQuestion('Which individual is guaranteed to leave?',data,{}).intent,'limits');
  const unknown=answerQuestion('What is our revenue?',data,docs,{});assert.equal(unknown.intent,'unsupported');assert.equal(unknown.rows.length,0);
});
test('Retrieval grounds action questions in the documented team process',()=>{
  const hits=retrieve('action plan owner goal review',docs,3);assert.ok(hits.some(d=>d.id==='g-plan'||d.id==='g-review'));assert.equal(retrieve('xyzzyquux',docs).length,0);
});
test('Editable plan has four different executable steps and valid future due dates',()=>{
  const t=teamSummaries(data,{teamId:'T036',months:12})[0];const p=createPlan(t,'Resources','2026-10-14');
  assert.equal(p.actions.length,4);assert.equal(new Set(p.actions.map(a=>a.task)).size,4);assert.equal(p.actions[0].dueDate,'2026-10-21');assert.equal(p.actions[3].dueDate,'2026-12-13');assert.equal(p.actions[0].owner,t.manager);
  const cal=calendarText(p);assert.equal(cal.split('BEGIN:VEVENT').length-1,4);assert.ok(cal.includes('DTSTART;VALUE=DATE:20261021'));
});
test('Report exports escape user text and CSV exports neutralize formula cells',()=>{
  const o=overview(data,{});const html=briefHtml({scope:'<script>alert(1)</script>',metrics:o,teams:o.teams,plans:[]});
  assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(html.includes(`${o.exits} voluntary exits`));
  assert.equal(csvText([{note:'=WEBSERVICE("evil")',value:-2}]),'"note","value"\r\n"\'=WEBSERVICE(""evil"")","-2"');
});

test('Impact story covers only plans with a review, in plain words',async()=>{
  const {impactStory}=await import('../lib/exports.mjs');
  const base={id:'P1',teamName:'Garrison',title:'Barrier huddle',theme:'Resources',actions:[{status:'Done'},{status:'Not started'}],assessment:{goal:'Fix supply gaps'}};
  assert.equal(impactStory([base]).length,0);
  const [s]=impactStory([{...base,reviews:[{date:'2026-11-01',delivered:1,planned:4,feedback:'Coverage fell through',barrier:'No cover',nextStep:'Adapt',nextDate:'2026-12-01'}]}]);
  assert.match(s.paragraphs.join(' '),/1 of 4 planned sessions.*1 of 2 actions/);assert.match(s.paragraphs.join(' '),/Coverage fell through/);assert.match(s.paragraphs.join(' '),/Decision: Adapt/);
});

test('Impact story grammar agrees with the counts',async()=>{
  const {impactStory}=await import('../lib/exports.mjs');
  const story=(delivered,planned,statuses)=>impactStory([{id:'P1',teamName:'Garrison',title:'Huddle',theme:'Resources',actions:statuses.map(status=>({status})),reviews:[{date:'2026-11-01',delivered,planned,feedback:'Ok',barrier:'None reported',nextStep:'Continue',nextDate:'2026-12-01'}]}])[0].paragraphs[1];
  assert.match(story(1,1,['Done','Not started']),/1 of 1 planned session was delivered, and 1 of 2 actions is complete\./);
  assert.match(story(3,4,['Done','Done']),/3 of 4 planned sessions were delivered, and 2 of 2 actions are complete\./);
  assert.match(story(1,4,['Not started']),/1 of 4 planned sessions was delivered, and 0 of 1 action is complete\./);
});

test('Reports end typed text with one period and print negative money correctly',async()=>{
  const {impactStory,briefHtml}=await import('../lib/exports.mjs');
  const plan=(feedback,barrier)=>({id:'P1',teamName:'Garrison',title:'Huddle',theme:'Resources',actions:[{status:'Done'}],reviews:[{date:'2026-11-01',delivered:1,planned:2,feedback,barrier,nextStep:'Continue',nextDate:'2026-12-01'}]});
  assert.match(impactStory([plan('Faster','Coverage.')])[0].paragraphs[2],/“Faster”\. The barrier named was: Coverage\.$/);
  assert.match(impactStory([plan('It is faster.','Cover')])[0].paragraphs[2],/“It is faster\.” The barrier named was: Cover\.$/);
  const html=briefHtml({scope:'X',metrics:{months:12,exits:1,averageHeadcount:3,respondents:12,reportingTeams:1,replacementCost:1},teams:[],plans:[],assumptions:{reductionPoints:1,costPerExit:1,programCost:1},scenarioResult:{avoided:1,gross:1,net:-226060}});
  assert.match(html,/Net benefit: -\$226,060\./);assert.doesNotMatch(html,/\$-/);
});
