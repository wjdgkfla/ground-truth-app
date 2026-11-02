import test from 'node:test';
import assert from 'node:assert/strict';
import {POST} from '../app/api/analyst/route.js';
import {GET} from '../app/api/health/route.js';
function request(message,extra={},headers={}){
  return new Request('http://localhost/api/analyst',{method:'POST',headers:{'Content-Type':'application/json','host':'demo.example','origin':'https://demo.example',...headers},body:JSON.stringify({message,filters:{months:12},...extra})});
}
test('Browser origin is matched against the requested host behind the runtime proxy',async()=>{
  // Regression: Next internally reports localhost while the browser's Host and
  // Origin both identify the requested public site. This must be accepted.
  const response=await POST(request('Recommend an action plan for Garrison Elementary School'));
  assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.focusTeamId,'T036');assert.equal(body.evidence.resultCount,1);
  assert.equal(body.rows[0].team,'Garrison Elementary School');assert.ok(body.evidence.preview[0].voluntary_exits>0);
});
test('Cross-site requests and unknown scopes are rejected',async()=>{
  assert.equal((await POST(request('Show turnover',{}, {origin:'https://other.example'}))).status,403);
  assert.equal((await POST(request('Show turnover',{filters:{siteId:"S01' OR 1=1 --",months:12}}))).status,400);
  assert.equal((await POST(request('Show turnover',{filters:{months:1000}}))).status,400);
});
test('Uploaded source text is retrieved as evidence for a policy question',async()=>{
  const response=await POST(request('What does the staffing escalation policy say?',{documents:[{id:'uploaded-policy',title:'Staffing escalation',source:'Operations note',page:1,text:'Staffing escalation policy: review the shift coverage log and escalate unresolved staffing gaps to the site operations director.'}]}));
  assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.intent,'guidance');assert.ok(body.sources.some(s=>s.id==='uploaded-policy'));
  assert.ok(body.paragraphs.some(p=>p.includes('site operations director')));
});
test('Unsupported questions do not invent business results',async()=>{
  const response=await POST(request('What is our revenue?'));
  const body=await response.json();assert.equal(body.intent,'unsupported');assert.equal(body.rows.length,0);
});
test('Runtime health proves SQLite data is readable',async()=>{
  const response=await GET();const body=await response.json();assert.equal(body.status,'ok');assert.equal(body.operatingRecords,6540);assert.equal(body.teams,109);
});
