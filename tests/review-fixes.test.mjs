import test from 'node:test';
import assert from 'node:assert/strict';
import {loadData,loadDatabase,loadKnowledge} from '../lib/server-data.mjs';
import {teamSummaries} from '../lib/analytics.mjs';
import {runAgent,instructions,evidenceBasis} from '../lib/agent.mjs';
import {directOpenAIAllowed} from '../lib/ai-provider.mjs';
import {readAISession,createAISession} from '../lib/ai-session.mjs';
import {POST as analyst} from '../app/api/analyst/route.js';
import {POST as planDraft} from '../app/api/plan-draft/route.js';
import {GET as settings,POST as connect} from '../app/api/ai-settings/route.js';

const data=loadData(),db=loadDatabase(),documents=loadKnowledge();
const garrison=data.teams.find(t=>t.id==='T036');
const session={apiKey:'sk-test-key-for-the-mock-model',model:'gpt-test',provider:'openai'};
const answerCall={status:'completed',output:[{type:'function_call',name:'answer',call_id:'c1',arguments:JSON.stringify({
  queries:[{purpose:'Turnover',sql:"SELECT name, window_turnover_pct FROM school_summary WHERE team_id='T036'"}],forecasts:[],charts:[],
  template:'{{r0.0.name}} turnover is {{r0.0.window_turnover_pct}}%.'})}]};
const fakeFetch=sent=>async(url,options)=>{const body=JSON.parse(options.body);if(!url.includes('embeddings'))sent.push(body);return url.includes('embeddings')?{ok:false,status:404}:{ok:true,json:async()=>answerCall};};

test('The analyst calculates turnover over the reporting window on screen, matching the dashboard',async()=>{
  for(const months of [3,6,12]){
    const result=await runAgent({message:'What is turnover at Garrison?',session,data,db,documents,view:{months},fetcher:fakeFetch([])});
    const dashboard=teamSummaries(data,{months,teamId:'T036'})[0];
    assert.equal(result.results[0].rows[0].window_turnover_pct,Number((dashboard.turnover*100).toFixed(1)),`${months} months`);
  }
});

test('The model is told what is on screen: window, site filter and open school',()=>{
  const text=instructions(data,{view:{months:3,siteId:'S05',teamId:'T036'}});
  assert.match(text,/last 3 months/);
  assert.match(text,/site group High/);
  assert.match(text,/Garrison Elementary School/);
});

test('Evidence basis shows exits, headcount, rate and survey wave that reconcile',()=>{
  const basis=evidenceBasis({data,db,months:3,answer:'Garrison Elementary School needs attention.',results:[]});
  const row=basis.rows.find(r=>r.scope===garrison.name),dashboard=teamSummaries(data,{months:3,teamId:'T036'})[0];
  assert.equal(row.exits,dashboard.exits);
  assert.equal(row.turnover_pct,Number((dashboard.turnover*100).toFixed(1)));
  assert.ok(row.average_headcount>0&&row.respondents>9);
  assert.equal(basis.months,3);
  assert.equal(basis.start,'2026-06');
  assert.equal(basis.end,'2026-08');
  assert.equal(basis.survey_wave,'2026-08');
});

test('Evidence basis keeps a principal to their own school',()=>{
  const other=data.teams.find(t=>t.id!=='T036'&&t.unit==='Elementary');
  const basis=evidenceBasis({data,db,months:12,lockTeamId:'T036',answer:`${other.name} and District`,results:[{rows:[{scope:'District'},{name:other.name}]}]});
  assert.deepEqual(basis.rows.map(r=>r.scope),[garrison.name]);
});

async function withProjectKey(run){
  const saved={key:process.env.OPENAI_API_KEY,allow:process.env.ALLOW_DIRECT_OPENAI,fetch:globalThis.fetch};
  process.env.OPENAI_API_KEY='sk-test-project-key-1234567890';process.env.ALLOW_DIRECT_OPENAI='1';
  try{await run();}finally{
    globalThis.fetch=saved.fetch;
    for(const [name,value]of [['OPENAI_API_KEY',saved.key],['ALLOW_DIRECT_OPENAI',saved.allow]])if(value===undefined)delete process.env[name];else process.env[name]=value;
  }
}
const post=(handler,path,body)=>handler(new Request(`http://localhost${path}`,{method:'POST',headers:{'Content-Type':'application/json',host:'localhost',origin:'http://localhost'},body:JSON.stringify(body)}));

test('Analyst responses carry result rows and a basis, and the cache keeps views apart',()=>withProjectKey(async()=>{
  const sent=[];globalThis.fetch=fakeFetch(sent);
  const ask=async view=>(await post(analyst,'/api/analyst',{message:'Cache check: Garrison turnover?',view})).json();
  const year=await ask({months:12}),quarter=await ask({months:3});
  assert.equal(sent.length,2,'a different window is not answered from the cache');
  assert.equal((await ask({months:3})).perf.cached,true);
  assert.notEqual(year.paragraphs[0],quarter.paragraphs[0]);
  assert.equal(quarter.basis.months,3);
  assert.equal(quarter.evidence.results[0].rows[0].name,garrison.name);
  assert.equal((await ask({months:99})).basis.months,12,'an unknown window falls back to 12 months');
}));

test('The AI plan draft needs confirmed capacity and offers only actions that fit it',()=>withProjectKey(async()=>{
  let sent;
  globalThis.fetch=async(url,options)=>{sent=JSON.parse(options.body);const id=sent.text.format.schema.properties.actionId.enum[0];
    return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({actionId:id,change:'No major change reported',concern:'c',goal:'g',rationale:'r'})}]}]})};};
  const base={teamId:'T036',focus:'Resources',question:'Plan for Garrison',template:'x'};
  for(const capacity of [undefined,{minutes:30,budget:500},{minutes:'',budget:0,authority:'manager'},{minutes:-1,budget:0,authority:'manager'},{minutes:10,budget:0,authority:'boss'}]){
    assert.equal((await post(planDraft,'/api/plan-draft',{...base,capacity})).status,400,JSON.stringify(capacity));
  }
  assert.equal(sent,undefined,'nothing goes to the model without confirmed capacity');
  const result=await (await post(planDraft,'/api/plan-draft',{...base,capacity:{minutes:10,budget:0,authority:'manager'}})).json();
  assert.deepEqual({m:result.context.minutes,b:result.context.budget,a:result.context.authority,agreed:result.context.teamAgreed},{m:10,b:0,a:'manager',agreed:false});
  const offered=JSON.parse(sent.input).actions;
  assert.ok(offered.length&&offered.every(a=>a.id.endsWith('-1')),'only the 10-minute, free options fit');
  sent=undefined;
  const none=await post(planDraft,'/api/plan-draft',{...base,capacity:{minutes:5,budget:0,authority:'manager'}});
  assert.equal(none.status,422);
  assert.match((await none.json()).error,/No action fits/);
  assert.equal(sent,undefined);
}));

test('Direct OpenAI is off unless a developer turns it on: the competition build uses the school Azure resource',async()=>{
  const saved={...process.env};
  try{
    delete process.env.ALLOW_DIRECT_OPENAI;
    process.env.OPENAI_API_KEY='sk-test-project-key-1234567890';process.env.AI_SESSION_SECRET='a'.repeat(64);
    assert.equal(directOpenAIAllowed(),false);
    const body=await (await settings(new Request('http://localhost/api/ai-settings'))).json();
    assert.equal(body.projectKeyAvailable,false);
    assert.equal(body.directOpenAI,false);
    assert.equal((await post(analyst,'/api/analyst',{message:'Garrison turnover?'})).status,409);
    assert.equal((await post(connect,'/api/ai-settings',{apiKey:'sk-test-school-key-1234567890',provider:'openai',model:'gpt-4.1-mini'})).status,400);
    const {token}=createAISession('sk-test-school-key-1234567890','gpt-4.1-mini');
    assert.equal(readAISession(new Request('http://localhost/',{headers:{cookie:`engage-ai=${token}`}})),null);
  }finally{
    for(const name of ['ALLOW_DIRECT_OPENAI','OPENAI_API_KEY','AI_SESSION_SECRET'])if(saved[name]===undefined)delete process.env[name];else process.env[name]=saved[name];
  }
});

test('A generic refusal records what the model actually sent, for diagnosis only',async()=>{
  const reply=output=>async url=>url.includes('embeddings')?{ok:false,status:404}:{ok:true,json:async()=>({status:'completed',output})};
  const ask=output=>runAgent({message:'What does the guidance say about recognition?',session,data,db,documents,fetcher:reply(output)});
  const declined=await ask([{type:'message',content:[{type:'output_text',text:'OUT_OF_SCOPE'}]}]);
  assert.deepEqual(declined.refusedFrom,{path:'plain reply',text:'OUT_OF_SCOPE'});
  const unquoted=await ask([{type:'function_call',name:'answer',call_id:'c1',arguments:JSON.stringify({queries:[],forecasts:[],charts:[],template:'Ask staff how they like recognition.'})}]);
  assert.deepEqual(unquoted.refusedFrom,{path:'answer with no query or quoted passage',text:'Ask staff how they like recognition.'});
});

test('A guidance answer sent as plain text is accepted only if it passes the same checks as a tool answer',async()=>{
  const reply=text=>async url=>url.includes('embeddings')?{ok:false,status:404}:{ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]})};
  const ask=text=>runAgent({message:'What does Gallup guidance say about recognition?',session,data,db,documents,fetcher:reply(text)});
  const offered=(await ask('OUT_OF_SCOPE')).retrieval.offered[0];
  const good=await ask(`Ask staff how they like to be recognized.\n\n1. Ask.\n2. Agree a routine.\n\n{{passage:${offered}}}`);
  assert.equal(good.outOfScope,undefined);
  assert.deepEqual(good.sources.map(s=>s.id),[offered]);
  assert.ok(good.answer.includes(documents.find(d=>d.id===offered).text.replace(/\s+/g,' ').trim()),'the passage is pasted by the server');
  const notOffered=documents.find(d=>!(good.retrieval.offered.includes(d.id))).id;
  for(const [why,text]of Object.entries({
    'passage not offered':`Advice. {{passage:${notOffered}}}`,
    'no passage':'Here is a poem about recognition.',
    'invented figure':`Turnover will fall 40%. {{passage:${offered}}}`,
    'data placeholder with no query':`{{r0.0.name}} {{passage:${offered}}}`,
    'declined':`OUT_OF_SCOPE {{passage:${offered}}}`,
  })){
    const result=await ask(text);
    assert.equal(result.outOfScope,true,why);
    assert.deepEqual(result.sources,[],why);
  }
});
