// Live cases for AI plan drafting, the pre-mortem and review advice, run through the real API routes on the school's
// Azure resource. The script only checks what code can check. Quality is graded by a person who did not build the app,
// on the sheet it writes. Run from the repo folder (Command Prompt: set AZURE_KEY=your-key):
//   node eval/run-features.mjs
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {loadData} from '../lib/server-data.mjs';
import {createAISession} from '../lib/ai-session.mjs';
import {SCHOOL_AZURE_ENDPOINT,DEMO_AZURE_DEPLOYMENT} from '../lib/ai-provider.mjs';
import {compareOptions,createDecisionPlan,addDays} from '../lib/interventions.mjs';
import {POST as draft} from '../app/api/plan-draft/route.js';
import {POST as premortem} from '../app/api/plan-premortem/route.js';
import {POST as review} from '../app/api/plan-review/route.js';
import {redact,backoffMs} from './metrics.mjs';

const START='2026-10-31',TODAY=addDays(START,31);
// Percentages, scores and dollar amounts must come from the case itself, never from the model.
const figures=text=>[...text.matchAll(/\$\s?\d[\d,]*|\d+(?:\.\d+)?\s?%|\b\d\.\d+\b/g)].map(m=>m[0].replace(/\s/g,''));
const invented=(out,input)=>{const known=new Set(figures(input));return figures(out).filter(f=>!known.has(f));};

export function buildRequest(k,data){
  const team=data.teams.find(t=>t.id===k.teamId);
  if(k.feature==='draft')return {handler:draft,body:{teamId:team.id,focus:k.theme,question:k.question,template:'{{r0.0.name}} should start with its focus item. Consider a plan.',capacity:k.capacity}};
  const optionId=compareOptions(k.theme,k.capacity)[k.option-1].id;
  if(k.feature==='premortem')return {handler:premortem,body:{teamId:team.id,theme:k.theme,optionId,concern:k.concern,goal:k.goal,rationale:'It fits the time and budget we have.',...k.capacity}};
  const plan=createDecisionPlan({...team,months:12},k.theme,{...k.capacity,concern:'Supplies are hard to get.',goal:'Resolve supply barriers quickly.',teamAgreed:true},optionId,'It fits the time and budget we have.',START);
  // A plan reported as fully delivered must not also look untouched: its actions already due are done.
  if(k.actionsDone)plan.actions=plan.actions.map(a=>a.dueDate<TODAY?{...a,status:'Done'}:a);
  if(k.review)plan.reviews=[{date:addDays(START,30),...k.review}];
  return {handler:review,body:{plan,today:TODAY}};
}

// What code can settle: the call worked, the draft stays inside capacity, and no figures appear from nowhere.
export function autoCheck(k,status,out,body){
  if(status!==200)return [`request failed (${status}): ${out.error}`];
  const problems=[],extra=invented(JSON.stringify(out),JSON.stringify([k,body]));
  if(extra.length)problems.push(`figures not in the input: ${extra.join(', ')}`);
  if(k.feature==='draft'){
    if(!compareOptions(out.theme,k.capacity).some(o=>o.id===out.choice&&o.feasible))problems.push('the chosen action does not fit the stated capacity');
    if(out.context.teamAgreed!==false)problems.push('staff agreement was set by the model');
  }
  if(k.feature==='premortem'&&new Set(out.items.map(i=>i.risk)).size!==3)problems.push('risks are not three different ones');
  return problems;
}

async function main(){
  if(!process.env.AZURE_KEY){console.error('Set AZURE_KEY in this terminal first (Command Prompt: set AZURE_KEY=your-key).');process.exit(1);}
  const key=process.env.AZURE_KEY.trim(),model=process.env.AZURE_MODEL||DEMO_AZURE_DEPLOYMENT;
  process.env.AI_SESSION_SECRET=randomBytes(32).toString('hex');
  const cookie=`${process.env.NODE_ENV==='production'?'__Secure-engage-ai':'engage-ai'}=${createAISession(key,model,{provider:'azure',endpoint:SCHOOL_AZURE_ENDPOINT}).token}`;
  const data=loadData(),cases=[];
  for(const k of JSON.parse(fs.readFileSync(new URL('./features.json',import.meta.url),'utf8'))){
    const {handler,body}=buildRequest(k,data);
    let status,out;
    for(let attempt=0;;attempt++){
      const response=await handler(new Request('http://localhost/api/eval',{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)}));
      status=response.status;out=await response.json();
      // The routes hide the provider's reason, so any failed model call gets a few spaced retries (it may be a rate limit).
      if(status!==502||attempt>=2)break;
      await new Promise(r=>setTimeout(r,backoffMs(attempt)));
    }
    const problems=autoCheck(k,status,out,body);
    cases.push({id:k.id,feature:k.feature,grade:k.grade,status,problems,output:out});
    console.log(`${problems.length?'CHECK':'ok   '} ${k.id}${problems.length?'  — '+problems.join('; '):''}`);
  }
  const now=new Date().toISOString(),stamp=`${now.slice(0,10)}-${now.slice(11,16).replace(':','')}`;
  const results=new URL('./results/',import.meta.url);fs.mkdirSync(results,{recursive:true});
  fs.writeFileSync(new URL(`features-${stamp}.json`,results),redact(JSON.stringify({model,date:now.slice(0,10),cases},null,2),key)+'\n');
  const sheet=[`# Grading sheet: AI plan features (${model}, ${now.slice(0,10)})`,'','Grader name (not the builder): ______','','Mark each case Pass or Miss and say why. Report the misses with the passes.',
    ...cases.flatMap(c=>['',`## ${c.id}`,'',`Question to grade: ${c.grade}`,'',`Automatic checks: ${c.problems.length?c.problems.join('; '):'no problems found (this does not judge quality)'}`,'','```json',JSON.stringify(c.output,null,2),'```','','Grade: ______  Why: ______'])].join('\n');
  fs.writeFileSync(new URL(`features-${stamp}-grading.md`,results),redact(sheet,key)+'\n');
  console.log(`wrote eval/results/features-${stamp}.json and the grading sheet`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
