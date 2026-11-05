import test from 'node:test';
import assert from 'node:assert/strict';
import {loadKnowledge} from '../lib/server-data.mjs';

const SOURCES=['Gallup Employee Engagement Hierarchy','Interpreting Your Engagement Results','State of the Team Conversation Outline','Five Signs of an Effective State of the Team Conversation'];

test('The library keeps the original 15 passages and adds 45 verbatim Gallup passages',()=>{
  const docs=loadKnowledge(),ids=docs.map(d=>d.id),gal=docs.filter(d=>d.id.startsWith('gal-'));
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ['g-hierarchy','g-plan','g-review','m-development','m-scenario'])assert.ok(ids.includes(id),id);
  assert.equal(gal.length,45);
  for(const d of gal){
    assert.ok(SOURCES.includes(d.source),d.id);assert.ok([1,2].includes(d.page),d.id);assert.equal(d.kind,'Gallup guidance');
    assert.ok(d.text.length>20&&d.text.length<=1500,d.id);assert.ok(Array.isArray(d.tags)&&d.tags.length,d.id);
  }
  assert.match(docs.find(d=>d.id==='gal-sott-q04').text,/recognition or praise/i);
});
