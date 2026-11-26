import test from 'node:test';
process.env.ALLOW_DIRECT_OPENAI='1'; // these tests cover the developer-only direct OpenAI path too
import assert from 'node:assert/strict';
import {POST} from '../app/api/analyst/route.js';
import {GET} from '../app/api/health/route.js';
import {POST as handbook} from '../app/api/handbook/route.js';
function request(message,extra={},headers={}){
  return new Request('http://localhost/api/analyst',{method:'POST',headers:{'Content-Type':'application/json','host':'demo.example','origin':'https://demo.example',...headers},body:JSON.stringify({message,filters:{months:12},...extra})});
}
delete process.env.OPENAI_API_KEY;
test('Browser origin is matched against the requested host behind the runtime proxy',async()=>{
  // Regression: Next internally reports localhost while the browser's Host and
  // Origin both identify the requested public site. This must be accepted, so the
  // request gets past the origin check and reaches the connection check (409, not 403).
  const response=await POST(request('Recommend an action plan for Garrison Elementary School'));
  assert.equal(response.status,409);
});
test('Cross-site requests are rejected',async()=>{
  assert.equal((await POST(request('Show turnover',{}, {origin:'https://other.example'}))).status,403);
});
test('Without a connected AI key the analyst answers nothing and points to AI settings',async()=>{
  const response=await POST(request('How does Savoy Elementary School compare?')),body=await response.json();
  assert.equal(response.status,409);assert.equal(body.needsKey,true);assert.match(body.error,/AI settings/);
  assert.equal(body.paragraphs,undefined);assert.equal(body.rows,undefined);assert.equal(body.evidence,undefined);
});
test('Runtime health proves SQLite data is readable',async()=>{
  const response=await GET();const body=await response.json();assert.equal(body.status,'ok');assert.equal(body.operatingRecords,6540);assert.equal(body.teams,109);
});
test('Handbook draft gives the model each action cost and time and what the authority level means',async t=>{
  process.env.OPENAI_API_KEY='sk-test-project-key-1234567890';
  let sent;
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{sent=JSON.parse(init.body);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({actionId:'',index:0,quote:''})}]}]});});
  try{
    const req=new Request('http://localhost/api/handbook',{method:'POST',headers:{'Content-Type':'application/json',host:'demo.example',origin:'https://demo.example'},body:JSON.stringify({theme:'Resources',capacity:{minutes:30,budget:350,authority:'manager'},passages:['Team leads may trial a supply checklist.']})});
    const body=await (await handbook(req)).json();
    assert.match(body.notice,/do not establish permission/);
    const input=JSON.parse(sent.input);
    assert.equal(input.actions.find(a=>a.id==='Q02-2').costUsd,350);
    assert.equal(input.actions.find(a=>a.id==='Q02-1').minutesPerWeek,10);
    assert.match(input.authorityMeaning,/principal or a team lead/);
    assert.match(sent.instructions,/under \$350 excludes a candidate costing exactly \$350/);
  }finally{delete process.env.OPENAI_API_KEY;mock.mock.restore();}
});
import {POST as planDraft} from '../app/api/plan-draft/route.js';
test('Plan draft sends no data values, returns a feasible action, and leaves team agreement to the user',async t=>{
  process.env.OPENAI_API_KEY='sk-test-project-key-1234567890';
  let sent;
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{sent=JSON.parse(init.body);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({actionId:'Q02-2',change:'No major change reported',concern:'Supplies are hard to access.',goal:'Resolve supply gaps within two days; review monthly.',rationale:'A checklist fits the time available.'})}]}]});});
  const call=body=>planDraft(new Request('http://localhost/api/plan-draft',{method:'POST',headers:{'Content-Type':'application/json',host:'demo.example',origin:'https://demo.example'},body:JSON.stringify(body)}));
  try{
    const teamId=(await import('../lib/server-data.mjs')).loadData().teams[0].id;
    const res=await call({teamId,focus:'Resources',question:'Which teams need attention first?',capacity:{minutes:30,budget:500,authority:'manager'},template:'The top team is {{r1.team}} with {{r1.turnover}} turnover. Consider a plan.'});
    const body=await res.json();
    assert.equal(res.status,200);assert.equal(body.choice,'Q02-2');assert.equal(body.theme,'Resources');assert.equal(body.context.teamAgreed,false);assert.equal(body.context.authority,'manager');
    assert.match(sent.input,/\{\{r1\.turnover\}\}/);assert.ok(!/%/.test(sent.input));
    assert.equal((await call({teamId,lockTeamId:'someone-else',question:'x',template:''})).status,400);
  }finally{delete process.env.OPENAI_API_KEY;mock.mock.restore();}
});
import {POST as planReview} from '../app/api/plan-review/route.js';
import {createDecisionPlan} from '../lib/interventions.mjs';
test('Plan review advice sends only plan text, validates the alternative and drops changes when stopping',async t=>{
  process.env.OPENAI_API_KEY='sk-test-project-key-1234567890';
  let sent,answer={decision:'Adapt',reason:'Only 1 of 4 sessions ran.',alternativeId:'Q02-1',rescheduleOverdue:true,addTask:'Fix coverage',addMeasure:'Covered'};
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{sent=JSON.parse(init.body);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(answer)}]}]});});
  const team={id:'T01',name:'Test team',manager:'Alex',unit:'x',averageHeadcount:20,engagement:3,turnover:.2,overtime:.1,respondents:15,months:12,gaps:[]};
  const plan=createDecisionPlan(team,'Resources',{concern:'Supplies are hard to get',change:'New manager',goal:'Fix gaps',minutes:30,budget:500,authority:'manager',teamAgreed:true},'Q02-2','Checklist fits','2026-10-16');
  const call=body=>planReview(new Request('http://localhost/api/plan-review',{method:'POST',headers:{'Content-Type':'application/json',host:'demo.example',origin:'https://demo.example'},body:JSON.stringify(body)}));
  try{
    const res=await call({plan,today:'2026-12-01'}),body=await res.json();
    assert.equal(res.status,200);assert.equal(body.decision,'Adapt');assert.equal(body.alternativeId,'Q02-1');
    const input=JSON.parse(sent.input);assert.ok(!('baseline' in input));assert.ok(!sent.input.includes('turnover'));assert.equal(input.alternatives.some(a=>a.id==='Q02-1'),true);assert.equal(input.actions[0].overdue,true);
    answer={...answer,alternativeId:'Q99-9'};assert.equal((await call({plan,today:'2026-12-01'})).status,502);
    answer={decision:'Stop',reason:'Staff asked to end it.',alternativeId:'',rescheduleOverdue:true,addTask:'x',addMeasure:'y'};
    const stopped=await (await call({plan,today:'2026-12-01'})).json();assert.deepEqual([stopped.rescheduleOverdue,stopped.addTask],[false,'']);
    assert.equal((await call({plan,today:'not-a-date'})).status,400);
  }finally{delete process.env.OPENAI_API_KEY;mock.mock.restore();}
});
import {POST as premortem} from '../app/api/plan-premortem/route.js';
test('Pre-mortem sends only plan text, returns three risks with fixes, and rejects an unaffordable action',async t=>{
  process.env.OPENAI_API_KEY='sk-test-project-key-1234567890';
  let sent;
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{sent=JSON.parse(init.body);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({risk1:'No cover.',fix1:'Book cover early.',risk2:'Log not used.',fix2:'Review it weekly.',risk3:'Owner leaves.',fix3:'Name a backup.'})}]}]});});
  const call=body=>premortem(new Request('http://localhost/api/plan-premortem',{method:'POST',headers:{'Content-Type':'application/json',host:'demo.example',origin:'https://demo.example'},body:JSON.stringify(body)}));
  const base={teamId:'T036',theme:'Resources',optionId:'Q02-2',concern:'Supplies are hard to get',goal:'Fix gaps',minutes:30,budget:500,authority:'manager',rationale:'Checklist fits'};
  try{
    const res=await call(base),body=await res.json();
    assert.equal(res.status,200);assert.equal(body.items.length,3);assert.deepEqual(Object.keys(body.items[0]),['risk','fix']);
    assert.ok(!/engagement|turnover|\d\.\d\d/.test(sent.input));
    assert.equal((await call({...base,optionId:'Q02-3'})).status,400);   // needs district approval; authority is manager
    assert.equal((await call({...base,teamId:'nope'})).status,400);
  }finally{delete process.env.OPENAI_API_KEY;mock.mock.restore();}
});
