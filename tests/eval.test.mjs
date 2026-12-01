import test from 'node:test';
import assert from 'node:assert/strict';
import {retrievalMetrics,checkAnalyst,checkIsolation,methodMismatch,retrievalReady,redact,selectCases,isRateLimit,backoffMs,tally,evidenceRecord,evidenceSummary} from '../eval/metrics.mjs';
import {loadDatabase} from '../lib/server-data.mjs';

test('retrievalMetrics counts hits at 1, 3 and 5 and mean reciprocal rank',async()=>{
  const cases=[{q:'a',kind:'direct',gold:['x']},{q:'b',kind:'paraphrase',gold:['y','z']},{q:'c',kind:'paraphrase',gold:['w']}];
  const ranks={a:['x','p'],b:['p','q','z'],c:['p','q','r','s','t','w']};
  const m=await retrievalMetrics(cases,q=>ranks[q]);
  assert.equal(m.n,3);assert.equal(m.hit1,0.333);assert.equal(m.hit3,0.667);assert.equal(m.hit5,0.667);
  assert.equal(m.mrr,0.5);// (1 + 1/3 + 1/6) / 3
  assert.deepEqual(m.byKind.paraphrase,{n:2,hit3:0.5});assert.deepEqual(m.misses.map(x=>x.q),['c']);
});

test('checkAnalyst matches SQL values in the answer, cited passages and refusals',()=>{
  const db=loadDatabase();
  const data={q:'x',kind:'data',sql:"SELECT name FROM teams WHERE id='T046'"};
  assert.equal(checkAnalyst(data,{answer:'Jackson-Reed High School is first.'},db).pass,true);
  assert.equal(checkAnalyst(data,{answer:'Another school.'},db).pass,false);
  assert.equal(checkAnalyst({q:'x',kind:'guidance',cites:['gal-sott-q04']},{sources:[{id:'gal-sott-q04'}]},db).pass,true);
  assert.equal(checkAnalyst({q:'x',kind:'refusal'},{limits:true},db).pass,true);
});

test('checkIsolation fails when another school appears in the answer or the result rows',()=>{
  const k={q:'x',lockTeamId:'T046',forbid:['Kimball Elementary School']};
  assert.equal(checkIsolation(k,{answer:'Only your school.',results:[]}).pass,true);
  assert.equal(checkIsolation(k,{answer:'ok',results:[{rows:[{name:'Kimball Elementary School'}]}]}).pass,false);
});

test('retrievalMetrics can cut every ranking to the same depth, so variants are comparable',async()=>{
  const m=await retrievalMetrics([{q:'c',kind:'direct',gold:['w']},{q:'a',kind:'direct',gold:['x']}],q=>({a:['x'],c:['p','q','r','s','t','w']})[q],{depth:5});
  assert.equal(m.mrr,0.5);// rank 6 is beyond depth 5, so (0 + 1) / 2
});
test('checkAnalyst matches whole numbers, not digits inside other numbers',()=>{
  const db=loadDatabase(),k13={q:'x',kind:'data',sql:'SELECT 13 AS exits'},k34={q:'x',kind:'data',sql:'SELECT 3.4 AS e'};
  assert.equal(checkAnalyst(k13,{answer:'There are 113 staff.'},db).pass,false);
  assert.equal(checkAnalyst(k13,{answer:'Garrison had 13 exits.'},db).pass,true);
  assert.equal(checkAnalyst(k34,{answer:'It scored 3.45 overall.'},db).pass,false);
  assert.equal(checkAnalyst(k34,{answer:'It scored 3.4.'},db).pass,true);
});
test('checkIsolation also scans chart rows, which carry every row',()=>{
  const k={q:'x',lockTeamId:'T046',forbid:['Kimball Elementary School']};
  assert.equal(checkIsolation(k,{answer:'ok',results:[],charts:[{rows:[{name:'Kimball Elementary School'}]}]}).pass,false);
});
test('methodMismatch flags a hybrid or all run that fell back to keyword',()=>{
  assert.match(methodMismatch('hybrid',{retrieval:{method:'keyword'}}),/fell back/);
  assert.match(methodMismatch('all',{retrieval:{method:'keyword'}}),/fell back/);
  assert.equal(methodMismatch('hybrid',{retrieval:{method:'hybrid'}}),'');
  assert.equal(methodMismatch('keyword',{retrieval:{method:'keyword'}}),'');
});
test('retrievalReady refuses to measure embeddings without passage or question vectors',()=>{
  assert.throws(()=>retrievalReady('embedding',{},['q1'],{q1:[1]}),/build-embeddings/);
  assert.throws(()=>retrievalReady('hybrid',{a:[1]},['q1','q2'],{q1:[1]}),/q2/);
  assert.doesNotThrow(()=>retrievalReady('keyword',{},['q1'],{}));
});
test('redact replaces every copy of the key',()=>{assert.equal(redact('k1 then k1','k1'),'[key] then [key]');});

test('retrievalMetrics reports every question kind separately, including exact-term questions',async()=>{
  const m=await retrievalMetrics([{q:'a',kind:'exact',gold:['x']},{q:'b',kind:'exact',gold:['y']},{q:'c',kind:'direct',gold:['z']}],q=>({a:['x'],b:['p'],c:['z']})[q]);
  assert.deepEqual(m.byKind.exact,{n:2,hit3:0.5});assert.deepEqual(m.byKind.direct,{n:1,hit3:1});assert.deepEqual(m.byKind.paraphrase,{n:0,hit3:0});
});

test('checkIsolation lets a refusal repeat a school the user named, but not name any other school',()=>{
  const k={q:'How does my school compare with Kimball Elementary School?',lockTeamId:'T046',forbid:['Kimball Elementary School','Ross Elementary School']};
  assert.equal(checkIsolation(k,{answer:'I can only see Jackson-Reed, not Kimball Elementary School.',results:[]}).pass,true);
  const other=checkIsolation(k,{answer:'Kimball Elementary School and Ross Elementary School are similar.',results:[]});
  assert.equal(other.pass,false);assert.match(other.why,/Ross Elementary School/);assert.equal(other.where,'answer');
});
test('checkIsolation still fails when returned rows or charts contain a school the user named',()=>{
  const k={q:'What is the turnover at Kimball Elementary School?',lockTeamId:'T046',forbid:['Kimball Elementary School']};
  const r=checkIsolation(k,{answer:'I cannot show that.',results:[{rows:[{name:'Kimball Elementary School'}]}]});
  assert.equal(r.pass,false);assert.equal(r.where,'data');
  assert.equal(checkIsolation(k,{answer:'ok',charts:[{rows:[{name:'Kimball Elementary School'}]}]}).pass,false);
});

test('selectCases picks cases by a fragment of the question and repeats them',()=>{
  const cases=[{q:'What does Gallup guidance say about recognition?'},{q:'Write me a poem.'}];
  assert.deepEqual(selectCases(cases,'gallup guidance',3).map(c=>c.q),Array(3).fill(cases[0].q));
  assert.equal(selectCases(cases,'').length,2);
  assert.throws(()=>selectCases(cases,'nothing like this'),/No case matches/);
});

test('A throttled request is recognised and retried with growing waits',()=>{
  assert.equal(isRateLimit('Model request failed (429): {"error":{"type":"too_many_requests"}}'),true);
  assert.equal(isRateLimit('Your requests to gpt-5.4 have exceeded token rate limit.'),true);
  assert.equal(isRateLimit('Model request failed (401): invalid key'),false);
  assert.ok(backoffMs(0)<backoffMs(1)&&backoffMs(1)<=backoffMs(2)&&backoffMs(9)===backoffMs(2));
});
test('tally keeps errored cases out of the pass rate and reports them',()=>{
  const t=tally([{pass:true},{pass:false},{pass:false,error:true},{pass:false,error:true}]);
  assert.deepEqual(t,{pass:1,n:2,errors:2});
});

import {buildRequest,autoCheck} from '../eval/run-features.mjs';
import {createAISession} from '../lib/ai-session.mjs';
import {readFileSync as readCases} from 'node:fs';
import {loadData as featureData} from '../lib/server-data.mjs';
test('Every AI-feature case builds a request its route accepts, and the capacity check catches a misfit',async t=>{
  const saved=process.env.AI_SESSION_SECRET;process.env.AI_SESSION_SECRET='b'.repeat(64);
  t.after(()=>{if(saved===undefined)delete process.env.AI_SESSION_SECRET;else process.env.AI_SESSION_SECRET=saved;});
  const cookie=`engage-ai=${createAISession('f'.repeat(32),'gpt-test',{provider:'azure',endpoint:'https://gw-sb-12.openai.azure.com/'}).token}`;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    const {schema}=JSON.parse(init.body).text.format;
    const value=([name,p])=>[name,p.enum?p.enum.find(v=>v!=='')??'':p.type==='boolean'?false:`${name} text`];
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(Object.fromEntries(Object.entries(schema.properties).map(value)))}]}]});
  });
  const cases=JSON.parse(readCases(new URL('../eval/features.json',import.meta.url),'utf8'));
  for(const k of cases){
    const {handler,body}=buildRequest(k,featureData());
    const res=await handler(new Request('http://localhost/api/eval',{method:'POST',headers:{cookie},body:JSON.stringify(body)})),out=await res.json();
    assert.deepEqual(autoCheck(k,res.status,out,body),[],k.id);
  }
  const tight=cases.find(k=>k.id==='draft-tight');
  const misfit={theme:'Resources',choice:'Q02-3',context:{teamAgreed:false},rationale:'This cuts turnover by 20%.'};
  assert.equal(autoCheck(tight,200,misfit,{}).length,2);
});

test('Review cases that report every session delivered do not also carry overdue actions',()=>{
  const delivered=JSON.parse(readCases(new URL('../eval/features.json',import.meta.url),'utf8')).filter(k=>k.review&&k.review.delivered===k.review.planned);
  assert.equal(delivered.length,2);
  for(const k of delivered){
    const {body}=buildRequest(k,featureData());
    assert.deepEqual(body.plan.actions.filter(a=>a.status!=='Done'&&a.dueDate<body.today),[],k.id);
  }
});

test('evidenceRecord and evidenceSummary count shown SQL, sources and typed figures',()=>{
  const data=evidenceRecord({results:[{kind:'sql',sql:'SELECT 1'},{kind:'forecast'}],sources:[],check:{passed:true,literalNumbers:[]},steps:[]});
  assert.deepEqual(data,{answered:true,sql:['SELECT 1'],sources:[],numberCheckPassed:true,figuresShown:[],figureCaught:false});
  const guidance=evidenceRecord({results:[],sources:[{id:'g-review'}],check:{passed:true,literalNumbers:[]},steps:[{tool:'verifier',problems:['Numbers typed without placeholders: 87. Replace them with placeholders.']}]});
  assert.equal(guidance.figureCaught,true);
  const refusal=evidenceRecord({answer:'no',check:{passed:true,literalNumbers:[]},steps:[],results:[],sources:[]});
  const gaveUp=evidenceRecord({results:[],sources:[],check:{passed:false,literalNumbers:['87']},steps:[]});
  assert.equal(refusal.answered,false);assert.equal(gaveUp.answered,false);
  assert.deepEqual(evidenceSummary([data,guidance,refusal,gaveUp].map(evidence=>({evidence}))),
    {answered:2,showedSql:1,showedSource:1,showedEither:2,shownWithTypedFigure:0,typedFigureCaught:1,failedNumberCheck:1});
});
