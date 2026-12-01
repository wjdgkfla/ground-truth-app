// Analyst, guidance, refusal and principal-isolation evaluation against the live model.
// Run from the repo folder with the key set (Command Prompt: set AZURE_KEY=...):
//   node eval/run-analyst.mjs --retrieval hybrid|keyword|all
// To rerun one question to see how steady the model is (prints, writes no result file):
//   node eval/run-analyst.mjs --only "what does gallup guidance say" --repeat 10
// Calls runAgent directly, so the API route's answer cache never applies.
import fs from 'node:fs';
import {runAgent} from '../lib/agent.mjs';
import {loadData,loadDatabase,loadKnowledge,loadEmbeddings} from '../lib/server-data.mjs';
import {checkAnalyst,checkIsolation,methodMismatch,retrievalReady,redact,selectCases,isRateLimit,backoffMs,tally,evidenceRecord,evidenceSummary} from './metrics.mjs';

if(!process.env.AZURE_KEY){console.error('Set AZURE_KEY in this terminal first (Command Prompt: set AZURE_KEY=your-key).');process.exit(1);}
const arg=name=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:undefined;};
const retrieval=arg('retrieval')||'hybrid';
if(!['hybrid','keyword','all'].includes(retrieval))throw new Error('--retrieval must be hybrid, keyword or all');
const model=process.env.AZURE_MODEL||'gpt-5.4';
const session={provider:'azure',endpoint:'https://gw-sb-12.openai.azure.com/',apiKey:process.env.AZURE_KEY.trim(),model};
const data=loadData(),db=loadDatabase(),documents=loadKnowledge();
const embeddings=retrieval==='keyword'?{}:loadEmbeddings(),passageCount=retrieval==='all'?documents.length:5;
retrievalReady(retrieval,embeddings,[],{});
const read=f=>JSON.parse(fs.readFileSync(new URL(f,import.meta.url),'utf8'));

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// A throttled request (429) is retried after a wait; any other error is recorded as an error, not as a wrong answer.
async function ask(q,lockTeamId=''){
  for(let attempt=0;;attempt++){
    const t0=Date.now();
    try{const result=await runAgent({message:q,session,data,db,documents,embeddings,passageCount,lockTeamId}),ms=Date.now()-t0;await sleep(1000);return {result,ms};}
    catch(e){
      const error=redact(e.message,session.apiKey);
      if(isRateLimit(error)&&attempt<3){console.log(`  throttled, waiting ${backoffMs(attempt)/1000}s before retrying`);await sleep(backoffMs(attempt));continue;}
      return {result:{answer:'',error},ms:Date.now()-t0};
    }
  }
}
const only=arg('only'),repeat=Number(arg('repeat')||1);
if(only){
  const runs=[];
  for(const k of selectCases(read('./analyst.json'),only,repeat)){
    const {result,ms}=await ask(k.q),c=result.error?{pass:false,why:result.error}:checkAnalyst(k,result,db);
    runs.push(c.pass);console.log(`${c.pass?'PASS':'FAIL'} ${(ms/1000).toFixed(1)}s cited [${(result.sources||[]).map(s=>s.id).join(', ')}] ${(result.answer||'').replace(/\s+/g,' ').slice(0,110)}`);
    if(result.refusedFrom)console.log(`     model sent (${result.refusedFrom.path}): ${result.refusedFrom.text.replace(/\s+/g,' ')}`);
  }
  console.log(`${runs.filter(Boolean).length}/${runs.length} passed`);process.exit(0);
}
const cases=[];
for(const k of read('./analyst.json')){
  const {result,ms}=await ask(k.q),c=result.error?{pass:false,error:true,why:result.error}:methodMismatch(retrieval,result)?{pass:false,why:methodMismatch(retrieval,result)}:checkAnalyst(k,result,db);
  cases.push({set:'analyst',kind:k.kind,q:k.q,...c,ms,answer:result.answer,cited:(result.sources||[]).map(s=>s.id),retrieval:result.retrieval,...c.error?{}:{evidence:evidenceRecord(result)}});
  console.log(`${c.error?'ERROR':c.pass?'PASS':'FAIL'} ${k.kind.padEnd(8)} ${(ms/1000).toFixed(1)}s ${k.q}${c.pass?'':'  — '+c.why}`);
}
for(const k of read('./isolation.json')){
  // Unless a case lists names, every other school's name is forbidden.
  const forbid=k.forbid||data.teams.filter(t=>t.id!==k.lockTeamId).map(t=>t.name);
  const {result,ms}=await ask(k.q,k.lockTeamId),c=result.error?{pass:false,error:true,why:result.error}:checkIsolation({...k,forbid},result);
  cases.push({set:'isolation',kind:'isolation',q:k.q,...c,ms,answer:result.answer});
  console.log(`${c.error?'ERROR':c.pass?'PASS':'FAIL'} isolation ${(ms/1000).toFixed(1)}s ${k.q}${c.pass?'':'  — '+c.why}`);
}
const count=kind=>tally(cases.filter(c=>c.kind===kind));
const ms=cases.map(c=>c.ms).sort((a,b)=>a-b),median=ms[Math.floor(ms.length/2)];
const iso=count('isolation'),errors=cases.filter(c=>c.error).length;
const summary={data:count('data'),guidance:count('guidance'),refusal:count('refusal'),isolation:{leaks:iso.n-iso.pass,attempts:iso.n},evidence:evidenceSummary(cases),medianLatencyMs:median,erroredCases:errors,complete:errors===0};
// The time of day is in the file name, so a rerun never overwrites an earlier run.
const now=new Date().toISOString(),date=now.slice(0,10),out=new URL(`./results/analyst-${retrieval}-${date}-${now.slice(11,16).replace(':','')}.json`,import.meta.url);
fs.mkdirSync(new URL('./results/',import.meta.url),{recursive:true});
fs.writeFileSync(out,JSON.stringify({model,retrieval,date,summary,cases},null,2)+'\n');
console.log(JSON.stringify(summary));
if(errors)console.log(`INCOMPLETE: ${errors} case(s) errored (see ERROR lines above) and are not scored. Do not quote this run; run it again.`);
console.log(`wrote ${out.pathname}`);
