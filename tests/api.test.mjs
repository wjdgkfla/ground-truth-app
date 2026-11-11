import test from 'node:test';
import assert from 'node:assert/strict';
import {POST} from '../app/api/analyst/route.js';
import {GET} from '../app/api/health/route.js';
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
test('Cross-site requests and unknown scopes are rejected',async()=>{
  assert.equal((await POST(request('Show turnover',{}, {origin:'https://other.example'}))).status,403);
  assert.equal((await POST(request('Show turnover',{filters:{siteId:"S01' OR 1=1 --",months:12}}))).status,400);
  assert.equal((await POST(request('Show turnover',{filters:{months:1000}}))).status,400);
});
test('Without a connected AI key the analyst answers nothing and points to AI settings',async()=>{
  for(const message of ['Recommend an action plan for Garrison Elementary School','How does Savoy Elementary School compare?','What is our revenue?']){
    const response=await POST(request(message)),body=await response.json();
    assert.equal(response.status,409);assert.equal(body.needsKey,true);assert.match(body.error,/AI settings/);
    assert.equal(body.paragraphs,undefined);assert.equal(body.rows,undefined);assert.equal(body.evidence,undefined);
  }
});
test('Runtime health proves SQLite data is readable',async()=>{
  const response=await GET();const body=await response.json();assert.equal(body.status,'ok');assert.equal(body.operatingRecords,6540);assert.equal(body.teams,109);
});
