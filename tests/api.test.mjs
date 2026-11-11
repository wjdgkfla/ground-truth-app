import test from 'node:test';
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
