import test from 'node:test';
import assert from 'node:assert/strict';
import {loadData,loadDatabase} from '../lib/server-data.mjs';
import {interpretQuestion} from '../lib/analyst.mjs';
import {teamSummaries} from '../lib/analytics.mjs';

test('Every school and district unit has a reportable synthetic survey',()=>{
  const teams=teamSummaries(loadData(),{months:12});
  assert.equal(teams.length,109);
  assert.ok(teams.every(t=>!t.suppressed&&t.respondents>9&&Number.isFinite(t.engagement)));
});

test('Demo data names schools and site groups and is explicitly synthetic',()=>{
  const data=loadData();
  assert.deepEqual(data.sites.map(s=>s.name),['District-level units','Early learning','Elementary','Middle','High','Education campus','Alternative program']);
  assert.match(data.organization.disclaimer,/synthetic/i);
  assert.match(data.organization.disclaimer,/not official/i);
  assert.equal(data.teams.length,109);
  assert.ok(data.teams.every(t=>data.sites.some(s=>s.id===t.site_id)));
  assert.ok(data.teams.some(t=>t.name==='Garrison Elementary School'));
  assert.equal(loadDatabase().prepare('SELECT COUNT(*) AS n FROM sites').get().n,7);
  assert.doesNotMatch(JSON.stringify(data.teams),/Emergency|Critical Care|Patient Access|Hospital|Fairfax|Loudoun/);
});

test('District totals match the survey and turnover CSVs',()=>{
  const data=loadData(),all=teamSummaries(data,{months:12});
  assert.equal(all.reduce((n,t)=>n+t.respondents,0),8592);
  assert.equal(all.reduce((n,t)=>n+t.exits,0),1332);
});

test('Analyst resolves site group names to matching synthetic data scope',()=>{
  const data=loadData();
  for(const [name,id] of [['District-level units','S01'],['Early learning','S02'],['Middle','S04'],['Education campus','S06']]){
    assert.equal(interpretQuestion(`Show turnover for ${name}`,data,{}).filters.siteId,id);
  }
});
