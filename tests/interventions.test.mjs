import test from 'node:test';
import assert from 'node:assert/strict';
import {needs,optionsFor,compareOptions,comparableHistory,createDecisionPlan,observedWindows,recordReview,followThrough,validatePlanFile,applyAdvice,planHealth} from '../lib/interventions.mjs';
import {calendarText,briefHtml} from '../lib/exports.mjs';
import {loadData} from '../lib/server-data.mjs';
import {teamSummaries,overview,createPlan} from '../lib/analytics.mjs';

const team={id:'T01',name:'Test team',manager:'Alex',unit:'Emergency',averageHeadcount:20,engagement:3,turnover:.2,overtime:.1,respondents:15,months:12,gaps:[{label:'Resources',value:2.5}]};
const context={concern:'Equipment is hard to find',change:'New manager',goal:'Resolve barriers within two shifts',minutes:30,budget:500,authority:'manager',teamAgreed:true};
const make=()=>createDecisionPlan(team,'Resources',context,'Q02-2','Employees prefer a checklist over another meeting','2026-10-16');

test('All twelve needs offer distinct concrete actions and enforce capacity and authority',()=>{
  assert.equal(needs.length,12);assert.equal(new Set(needs.flatMap(n=>optionsFor(n.theme).map(o=>o.task))).size,36);
  const low=compareOptions('Resources',{...context,minutes:10,budget:0});
  assert.deepEqual(low.map(o=>o.feasible),[true,false,false]);
  assert.ok(low[2].reasons.includes('Needs district sponsor approval'));
  assert.deepEqual(compareOptions('Resources',{...context,minutes:60,budget:1800,authority:'site'}).map(o=>o.feasible),[true,true,true]);
  assert.equal(compareOptions('Resources',{...context,minutes:''})[0].feasible,false);
});
test('Decisions preserve employee context, tradeoffs and dated reviews; reject invalid choices',()=>{
  const p=make();assert.equal(p.title,'Supply access pilot');assert.equal(p.actions[1].dueDate,'2026-10-30');assert.equal(p.reviewDue,'2026-11-15');assert.equal(p.actions[3].dueDate,'2026-12-15');
  assert.equal(p.assessment.goal,context.goal);assert.equal(p.decision.alternatives.length,2);assert.match(p.decision.alternatives[1].reason,/district sponsor/);
  assert.throws(()=>createDecisionPlan(team,'Resources',context,'Q02-3','Reason','2026-10-16'),/authority/);
  assert.throws(()=>createDecisionPlan(team,'Resources',{...context,teamAgreed:false},'Q02-1','Reason','2026-10-16'),/agreement/);
  assert.throws(()=>createDecisionPlan(team,'Resources',context,'Q02-1','  ','2026-10-16'),/rationale/);
});
test('Historical result windows use joined survey items and separate quarterly turnover denominators',()=>{
  const data={organization:{minimum_respondents:5},surveys:[{team_id:'T',month:'2025-03',respondents:10,Q02:2.7},{team_id:'T',month:'2025-06',respondents:12,Q02:2.6}],monthly:[
    ...['2025-01','2025-02','2025-03'].map(month=>({team_id:'T',month,average_headcount:20,voluntary_exits:1})),
    ...['2025-04','2025-05','2025-06'].map(month=>({team_id:'T',month,average_headcount:30,voluntary_exits:1}))]};
  const h={team_id:'T',item_code:'Q02',baseline_month:'2025-03',followup_month:'2025-06'};
  const w=observedWindows(data,h);assert.equal(w.before,2.7);assert.equal(w.after,2.6);assert.equal(w.beforeRespondents,10);assert.equal(w.beforeTurnover,.6);assert.equal(w.afterTurnover,.4);
  data.surveys[1].respondents=4;assert.equal(observedWindows(data,h).after,null);
});
test('Implementation review snapshots delivery separately from task completion and flags overdue work',()=>{
  const p=make();p.actions[0].status='Done';
  const input={date:'2026-11-16',nextDate:'2026-12-01',delivered:2,planned:4,feedback:'Rotating shift missed the trial',barrier:'Coverage',nextStep:'Adapt'};
  const updated=recordReview(p,input,'2026-11-16');assert.equal(updated.reviews[0].completedActions,1);assert.equal(updated.reviews[0].delivered,2);assert.equal(updated.reviewDue,'2026-12-01');
  assert.equal(followThrough(p,'2026-11-16').reviewOverdue,true);assert.equal(followThrough(updated,'2026-11-16').overdue.length,2);assert.match(followThrough(updated,'2026-11-16').escalation,/Coverage/);
  assert.throws(()=>recordReview(p,{...input,delivered:5},'2026-11-16'),/session counts/);
  assert.throws(()=>recordReview(p,{...input,date:'2026-02-30'},'2026-11-16'),/Review date/);
  assert.throws(()=>recordReview(p,input,'2026-10-16'),/Review date/);
});
test('Import retains legacy plans and rejects malformed nested records before rendering',()=>{
  const old=createPlan(team,'Resources','2026-10-16'),p=make();assert.equal(validatePlanFile([old],['T01']).length,1);assert.equal(validatePlanFile([p],['T01']).length,1);
  assert.throws(()=>validatePlanFile([{...p,decision:{...p.decision,alternatives:[{}]}}],['T01']),/decision/);
  assert.throws(()=>validatePlanFile([{...p,reviews:[{}]}],['T01']),/review/);
  assert.throws(()=>validatePlanFile([p,p],['T01']),/Duplicate/);
});
test('Legacy editable text survives a serialized reload without truncation',()=>{
  const p=createPlan(team,'Resources','2026-03-01'),long='Team discussion & follow-up. '.repeat(200);
  p.notes=long;
  p.actions=p.actions.map(a=>({...a,task:long,owner:long,measure:long}));
  const plans=[p,{...make(),id:'second-plan'}];
  assert.deepEqual(validatePlanFile(JSON.parse(JSON.stringify(plans)),['T01']),plans);
});
test('Backdated reviews preserve the latest schedule, barrier and chronological exports',()=>{
  const p=createPlan(team,'Resources','2026-03-01');
  const latest={date:'2026-10-16',nextDate:'2026-11-15',delivered:3,planned:4,feedback:'Access is improving',barrier:'Current coverage barrier',nextStep:'Continue'};
  const older={...latest,date:'2026-09-30',nextDate:'2026-10-10',barrier:'Older supply barrier',nextStep:'Adapt'};
  const first=recordReview(p,latest,'2026-10-16'),updated=recordReview(first,older,'2026-10-16');
  assert.deepEqual(first.reviews.map(r=>r.date),['2026-10-16']);
  assert.deepEqual(updated.reviews.map(r=>r.date),['2026-09-30','2026-10-16']);
  const stale={...updated,reviewDue:'2026-10-10',reviews:updated.reviews.toReversed()};
  const imported=validatePlanFile(JSON.parse(JSON.stringify([stale])),['T01'])[0];
  assert.deepEqual(stale.reviews.map(r=>r.date),['2026-10-16','2026-09-30']);
  const metrics=overview(loadData());
  for(const plan of [updated,imported]){
    assert.equal(plan.reviewDue,'2026-11-15');
    const state=followThrough(plan,'2026-10-16');
    assert.equal(state.reviewOverdue,false);assert.match(state.escalation,/Current coverage barrier/);assert.doesNotMatch(state.escalation,/Older supply barrier/);
    assert.match(calendarText(plan),/DTSTART;VALUE=DATE:20261115/);
    const html=briefHtml({scope:'Meridian',metrics,teams:metrics.teams,plans:[plan]});
    assert.match(html,/Next implementation review: 2026-11-15/);
    assert.ok(html.indexOf('2026-09-30')<html.indexOf('2026-10-16'));
  }
  const sameDay=recordReview(updated,{...latest,nextDate:'2026-11-20',barrier:'Updated coverage barrier'},'2026-10-16');
  assert.equal(sameDay.reviewDue,'2026-11-20');assert.match(followThrough(sameDay,'2026-10-16').escalation,/Updated coverage barrier/);
  const next=recordReview(updated,{...latest,date:'2026-11-15',nextDate:'2026-12-15'},'2026-11-15');
  assert.equal(next.reviewDue,'2026-12-15');assert.equal(next.reviews.at(-1).date,'2026-11-15');
});
test('Review write limits and imported date relationships match reload validation',()=>{
  const p=make(),input={date:'2026-10-16',nextDate:'2026-11-15',delivered:0,planned:1000,feedback:'Feedback '.repeat(300),barrier:'Barrier '.repeat(300),nextStep:'Adapt'};
  let updated=p;
  for(let i=0;i<200;i++)updated=recordReview(updated,input,'2026-10-16');
  assert.deepEqual(validatePlanFile(JSON.parse(JSON.stringify([updated])),['T01']),[updated]);
  assert.throws(()=>recordReview(updated,input,'2026-10-16'),/200 reviews/);
  assert.equal(updated.reviews.length,200);
  const r=updated.reviews[0];
  for(const change of [{date:'2026-10-15'},{nextDate:r.date},{nextDate:'2026-10-15'},{planned:1001}]){
    assert.throws(()=>validatePlanFile([{...p,reviews:[{...r,...change}]}],['T01']),/review record/);
  }
});
test('Decision and review evidence survives brief and calendar export with HTML escaped',()=>{
  const p=recordReview(make(),{date:'2026-10-16',nextDate:'2026-11-01',delivered:0,planned:4,feedback:'<script>bad</script>',barrier:'Coverage',nextStep:'Continue'},'2026-10-16');
  const data=loadData(),metrics=overview(data),html=briefHtml({scope:'Meridian',metrics,teams:metrics.teams,plans:[p]});
  assert.match(html,/Equipment is hard to find/);assert.match(html,/Employees prefer a checklist/);assert.match(html,/0\/4 sessions delivered/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>bad'));
  const ics=calendarText(p);assert.match(ics,/DTSTART;VALUE=DATE:20261101/);assert.match(ics,/Implementation review: Supply access pilot/);
});
test('Generated histories cover every option, point at schools and include mixed observed changes',()=>{
  const data=loadData();assert.equal(data.interventions.length,72);assert.equal(new Set(data.interventions.map(h=>h.option_id)).size,36);
  assert.ok(data.interventions.every(h=>data.teams.some(t=>t.id===h.team_id&&t.name===h.team_name)));
  // Only the latest wave is from the CSVs; the earlier waves are illustrative, so changes are descriptive only.
  const changes=data.interventions.map(h=>{const w=observedWindows(data,h);assert.ok(w.beforeRespondents>9&&w.afterRespondents>9);return w.after-w.before;});
  assert.ok(changes.some(v=>v>0));assert.ok(changes.some(v=>v<0));
  assert.equal(teamSummaries(data).length,109);
});

test("A principal sees only their own school's implementation history",()=>{
  const data=loadData(),team=teamSummaries(data,{months:12,teamId:'T046'}).find(t=>t.id==='T046');
  const option=optionsFor('Resources')[0];
  assert.ok(comparableHistory(data,team,option).some(h=>h.team_id!=='T046'),'superintendent view includes other schools');
  const own=comparableHistory(data,team,option,'T046');
  assert.ok(own.length>=1&&own.every(h=>h.team_id==='T046'));
});

test('A principal with no history for an action gets an empty list, not other schools',()=>{
  const data=loadData(),option=optionsFor('Resources')[0];
  const none=data.teams.find(t=>!data.interventions.some(h=>h.team_id===t.id&&h.option_id===option.id));
  const team=teamSummaries(data,{months:12,teamId:none.id}).find(t=>t.id===none.id);
  assert.deepEqual(comparableHistory(data,team,option,none.id),[]);
});

test('Applying review advice swaps to a considered alternative, reschedules overdue work and stays a valid plan',()=>{
  const plan=make(),today='2026-12-01';
  assert.ok(followThrough(plan,today).overdue.length>0);
  const {plan:next,changes}=applyAdvice(plan,{alternativeId:'Q02-1',rescheduleOverdue:true,addTask:'Order the missing supplies',addMeasure:'Supplies delivered'},today);
  assert.equal(next.actions[1].task,optionsFor('Resources').find(o=>o.id==='Q02-1').task);assert.equal(next.decision.optionId,'Q02-1');
  assert.ok(next.decision.alternatives.some(a=>a.id==='Q02-2'));assert.ok(next.actions.filter(a=>a.status!=='Done').every(a=>a.dueDate>=today));
  assert.equal(next.actions.at(-1).task,'Order the missing supplies');assert.ok(next.reviewDue>=today);assert.ok(changes.length>=3);
  assert.doesNotThrow(()=>validatePlanFile([next],['T01']));
  assert.equal(applyAdvice(plan,{alternativeId:'Q99-9'},today).plan.decision.optionId,'Q02-2');
});

test('Plan health reads due dates and reviews: Complete, Behind, Stalled, On track',()=>{
  const plan=make(),far='2026-10-17';   // plan created 2026-10-16, first action not due until later
  assert.equal(planHealth(plan,far).label,'On track');
  assert.equal(planHealth(plan,'2026-12-01').label,'Behind');
  const quiet={...plan,actions:plan.actions.map(a=>({...a,dueDate:'2027-06-01'})),reviewDue:'2026-11-01'};
  assert.equal(planHealth(quiet,'2026-11-05').label,'Stalled');
  const weak=recordReview({...quiet,reviewDue:'2027-06-01'},{date:'2026-10-16',nextDate:'2027-06-01',delivered:1,planned:4,feedback:'x',barrier:'y',nextStep:'Adapt'},'2026-10-16');
  assert.equal(planHealth(weak,'2026-10-17').label,'Stalled');
  assert.equal(planHealth({...plan,actions:plan.actions.map(a=>({...a,status:'Done'}))},'2030-01-01').label,'Complete');
});
