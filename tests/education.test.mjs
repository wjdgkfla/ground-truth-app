import test from 'node:test';
import assert from 'node:assert/strict';
import {loadData,loadDatabase} from '../lib/server-data.mjs';
import {interpretQuestion} from '../lib/analyst.mjs';
import {teamSummaries} from '../lib/analytics.mjs';

test('New educator support demo has a reportable synthetic survey',()=>{
  const team=teamSummaries(loadData(),{teamId:'T37',months:12})[0];
  assert.equal(team.suppressed,false);
  assert.ok(team.respondents>5);
  assert.ok(Number.isFinite(team.engagement));
});

test('Education demo identifies real district names but explicitly synthetic records',()=>{
  const data=loadData();
  assert.deepEqual(data.sites.map(s=>s.name),['Fairfax County Public Schools','Loudoun County Public Schools','Prince William County Public Schools']);
  assert.match(data.organization.disclaimer,/synthetic/i);
  assert.match(data.organization.disclaimer,/not official/i);
  assert.equal(data.teams.length,37);
  assert.ok(data.teams.every(t=>data.sites.some(s=>s.id===t.site_id)));
  assert.equal(loadDatabase().prepare('SELECT COUNT(*) AS n FROM sites').get().n,3);
  assert.doesNotMatch(JSON.stringify(data.teams),/Emergency|Critical Care|Patient Access|Hospital/);
});

test('Analyst resolves district abbreviations to matching synthetic data scope',()=>{
  const data=loadData();
  for(const [name,id] of [['FCPS','S01'],['LCPS','S02'],['PWCS','S03'],['Loudoun County','S02']]){
    assert.equal(interpretQuestion(`Show turnover for ${name}`,data,{}).filters.siteId,id);
  }
});
