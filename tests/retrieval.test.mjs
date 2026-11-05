import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {retrieve,retrieveSemantic,embed,cosine,mergeRankings} from '../lib/retrieval.mjs';
import {loadKnowledge,loadEmbeddings} from '../lib/server-data.mjs';

const docs=[{id:'rec',title:'Recognition routines',tags:['Q04'],text:'Praise good work weekly.'},
            {id:'res',title:'Resources',tags:['Q02'],text:'Equipment and planning time for staff.'},
            {id:'novec',title:'Staff planning guide',tags:[],text:'Planning time for staff.'}];
const vectors={rec:[1,0],res:[0,1]},session={provider:'azure',apiKey:'k'.repeat(32),endpoint:'https://gw-sb-12.openai.azure.com/'};
const embFetch=vec=>async()=>({ok:true,json:async()=>({data:[{index:0,embedding:vec}]})});

test('cosine is 1 for the same direction and 0 for orthogonal',()=>{assert.equal(cosine([2,0],[1,0]),1);assert.equal(cosine([1,0],[0,1]),0);});
test('mergeRankings keeps the top meaning matches and adds the top keyword matches',()=>{
  const [a,b,c,d,x,y]=['a','b','c','d','x','y'].map(id=>({id}));
  assert.deepEqual(mergeRankings([a,b,c,d],[x,a,y],4).map(v=>v.id),['a','b','x','y']);
  assert.deepEqual(mergeRankings([a,b],[],4).map(v=>v.id),['a','b']);
});
test('A paraphrase with no shared words reaches the right passage through its vector',async()=>{
  const r=await retrieveSemantic('nobody notices their hard work',docs,{session,vectors,fetcher:embFetch([0.9,0.1])});
  assert.equal(r.method,'hybrid');assert.equal(r.passages[0].id,'rec');
});
test('A failed, thrown or malformed embedding call falls back to keyword retrieval',async()=>{
  for(const fetcher of [async()=>({ok:false,json:async()=>({})}),async()=>{throw new Error('down');},async()=>({ok:true,json:async()=>({output:[]})})]){
    const r=await retrieveSemantic('planning time for staff',docs,{session,vectors,fetcher});
    assert.equal(r.method,'keyword');assert.deepEqual(r.passages.map(d=>d.id),retrieve('planning time for staff',docs,5).map(d=>d.id));
  }
});
test('Without a session or vectors, retrieval is keyword-only',async()=>{
  assert.equal((await retrieveSemantic('planning',docs,{vectors})).method,'keyword');
  assert.equal((await retrieveSemantic('planning',docs,{session})).method,'keyword');
});
test('A passage with no vector is still found by keyword in hybrid mode',async()=>{
  const r=await retrieveSemantic('staff planning guide',docs,{session,vectors,fetcher:embFetch([0,1])});
  assert.ok(r.passages.some(d=>d.id==='novec'));
});
test('Azure embedding requests use the GW deployment, api-version and api-key header',async()=>{
  let seen;await embed(['q'],session,async(url,o)=>{seen={url,o};return {ok:true,json:async()=>({data:[{index:0,embedding:[1]}]})};});
  assert.equal(seen.url,'https://gw-sb-12.openai.azure.com/openai/deployments/text-embedding-3-small/embeddings?api-version=2024-02-01');
  assert.equal(seen.o.headers['api-key'],session.apiKey);assert.deepEqual(JSON.parse(seen.o.body),{input:['q']});
});

// Skipped until scripts/build-embeddings.mjs has been run with the key; once the file exists it must cover every passage.
test('Every built-in passage has a 1536-number vector, so the embeddings file is not stale',t=>{
  if(!fs.existsSync(new URL('../data/knowledge.embeddings.json',import.meta.url)))return t.skip('run scripts/build-embeddings.mjs first');
  const v=loadEmbeddings();
  for(const d of loadKnowledge())assert.equal(v[d.id]?.length,1536,`missing or stale vector: ${d.id}`);
});
test('loadEmbeddings returns an empty object when no vectors have been built',()=>{
  if(fs.existsSync(new URL('../data/knowledge.embeddings.json',import.meta.url)))return;
  assert.deepEqual(loadEmbeddings(),{});
});

test('The deployment bundle includes the guidance vectors file',async()=>{
  const {default:config}=await import('../next.config.mjs');
  assert.ok(config.outputFileTracingIncludes['/*'].includes('./data/knowledge.embeddings.json'));
});
test('An uploaded document that matches by keyword is always offered in hybrid mode',async()=>{
  const v=id=>({id,title:'Unrelated '+id,tags:[],text:'zzz'});
  const all=[v('v1'),v('v2'),v('v3'),v('v4'),
    {id:'kA',title:'Staffing escalation policy',tags:['staffing','escalation'],text:'staffing escalation policy'},
    {id:'kB',title:'Escalation policy',tags:['escalation'],text:'escalation policy'},
    {id:'up',kind:'Uploaded document',title:'Note',tags:[],text:'escalation'}];
  const r=await retrieveSemantic('staffing escalation policy',all,{session,vectors:{v1:[1,0],v2:[1,0],v3:[1,0],v4:[1,0]},fetcher:embFetch([1,0])});
  assert.equal(r.method,'hybrid');assert.ok(r.passages.some(d=>d.id==='up'),r.passages.map(d=>d.id).join(','));
});

test('Meaning matches are not displaced by keyword matches, but a passage with no vector is still found by keyword',async()=>{
  const mk=(id,text)=>({id,title:'T '+id,tags:[],text});
  const six=['v1','v2','v3','v4','v5','kw'].map(id=>mk(id,id==='kw'?'special phrase here':'zzz'));
  const vec={v1:[1,0],v2:[0.99,0.1],v3:[0.98,0.2],v4:[0.97,0.3],v5:[0.96,0.4],kw:[0,1]};
  const r=await retrieveSemantic('special phrase here',[...six,mk('nv','special phrase here')],{session,vectors:vec,fetcher:embFetch([1,0])});
  assert.deepEqual(r.passages.slice(0,5).map(d=>d.id),['v1','v2','v3','v4','v5']);
  assert.ok(r.passages.some(d=>d.id==='nv'),'a passage without a vector is still offered by keyword');
});
