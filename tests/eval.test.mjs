import test from 'node:test';
import assert from 'node:assert/strict';
import {retrievalMetrics,checkAnalyst,checkIsolation} from '../eval/metrics.mjs';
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
