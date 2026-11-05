import test from 'node:test';
import assert from 'node:assert/strict';
import {retrievalMetrics} from '../eval/metrics.mjs';

test('retrievalMetrics counts hits at 1, 3 and 5 and mean reciprocal rank',async()=>{
  const cases=[{q:'a',kind:'direct',gold:['x']},{q:'b',kind:'paraphrase',gold:['y','z']},{q:'c',kind:'paraphrase',gold:['w']}];
  const ranks={a:['x','p'],b:['p','q','z'],c:['p','q','r','s','t','w']};
  const m=await retrievalMetrics(cases,q=>ranks[q]);
  assert.equal(m.n,3);assert.equal(m.hit1,0.333);assert.equal(m.hit3,0.667);assert.equal(m.hit5,0.667);
  assert.equal(m.mrr,0.5);// (1 + 1/3 + 1/6) / 3
  assert.deepEqual(m.byKind.paraphrase,{n:2,hit3:0.5});assert.deepEqual(m.misses.map(x=>x.q),['c']);
});
