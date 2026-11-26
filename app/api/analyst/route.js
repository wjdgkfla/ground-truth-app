import {loadData,loadKnowledge,loadDatabase,loadEmbeddings} from '../../../lib/server-data.mjs';
import {createHash} from 'node:crypto';
import {providerName} from '../../../lib/ai-provider.mjs';
import {readAISession,projectSession} from '../../../lib/ai-session.mjs';
import {runAgent,cleanView,evidenceBasis} from '../../../lib/agent.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const requests=new Map();
// The data is fixed, so an identical first question gets the same answer; keep it for a while to avoid a model round trip.
const answers=new Map(),ANSWER_TTL=15*60*1000;
export async function POST(request){
  try {
    const origin=request.headers.get('origin');
    if(origin&&new URL(origin).host!==request.headers.get('host'))return Response.json({error:'Cross-site requests are not supported.'},{status:403});
    const address=request.headers.get('x-forwarded-for')?.split(',')[0]||'local';
    const now=Date.now(),recent=(requests.get(address)||[]).filter(t=>t>now-60000);
    if(recent.length>=12)return Response.json({error:'Please wait a minute before asking more questions.'},{status:429});
    requests.set(address,[...recent,now]);
    if(requests.size>1000)for(const [id,entries]of requests)if(!entries.some(t=>t>now-60000))requests.delete(id);
    if(Number(request.headers.get('content-length'))>65000)return Response.json({error:'The request is too large.'},{status:413});
    const body=await request.json();
    if(typeof body.message!=='string'||body.message.trim().length<3||body.message.length>1500)return Response.json({error:'Enter a question between 3 and 1,500 characters.'},{status:400});
    const data=loadData();
    const documents=(Array.isArray(body.documents)?body.documents:[]).slice(0,20).filter(d=>d&&typeof d.id==='string'&&typeof d.text==='string'&&typeof d.title==='string').map(d=>({id:d.id.slice(0,100),title:d.title.slice(0,150),source:typeof d.source==='string'?d.source.slice(0,150):'Uploaded document',page:Number(d.page)||1,kind:'Uploaded document',tags:[],text:d.text.slice(0,1800)}));
    const session=readAISession(request);
    const agentSession=session||projectSession();
    // The analyst needs a connected AI key; without one it points to AI settings instead of answering.
    if(!agentSession)return Response.json({error:'The AI analyst is not connected. Connect your AI key in AI settings (sidebar), then ask again.',needsKey:true},{status:409});
    try{
      const lockTeamId=typeof body.lockTeamId==='string'&&data.teams.some(t=>t.id===body.lockTeamId)?body.lockTeamId:'';
      const history=(Array.isArray(body.history)?body.history:[]).filter(h=>['user','assistant'].includes(h?.role)&&typeof h.text==='string').map(h=>({role:h.role,text:h.text.slice(0,2000)}));
      const view=cleanView(body.view,data,lockTeamId);
      const key=`${createHash('sha256').update(agentSession.apiKey).digest('hex').slice(0,12)}|${agentSession.provider}|${agentSession.model}|${lockTeamId}|${view.months}|${view.siteId}|${view.teamId}|${body.message.trim().toLowerCase()}`,cached=!history.length&&!documents.length?answers.get(key):null;
      if(cached&&Date.now()-cached.at<ANSWER_TTL)return Response.json({...cached.payload,perf:{...cached.payload.perf,cached:true}},{headers:{'Cache-Control':'no-store'}});
      const a=await runAgent({message:body.message,history,session:agentSession,data,db:loadDatabase(),documents:[...loadKnowledge(),...documents],embeddings:loadEmbeddings(),lockTeamId,view});
      const payload=agentResponse(a);
      payload.provider={name:providerName(agentSession.provider),model:agentSession.model};
      if(a.results.length)payload.basis={...evidenceBasis({data,db:loadDatabase(),months:view.months,lockTeamId,answer:a.answer,results:a.results}),
        lockedTo:data.teams.find(t=>t.id===lockTeamId)?.name||'',screenFilter:data.sites.find(s=>s.id===view.siteId)?.name||''};
      if(!history.length&&!documents.length&&a.check?.passed){answers.set(key,{at:Date.now(),payload});if(answers.size>100)answers.delete(answers.keys().next().value);}
      return Response.json(payload,{headers:{'Cache-Control':'no-store'}});
    }catch(error){console.error('Agent error:',error.message.replace(agentSession.apiKey,'[key]'));return Response.json({error:'The AI analyst could not answer just now. Check your AI connection in AI settings, then try again.',needsKey:true},{status:502});}
  }catch(error){console.error('Analyst error:',error.message);return Response.json({error:'The analysis could not be completed. Please try again.'},{status:500});}
}

function agentResponse(a){
  const sqls=a.steps.filter(s=>s.tool==='run_sql').map(s=>`-- ${s.args.purpose}\n${s.args.sql}`);
  const label=step=>step.tool==='run_sql'?`Queried: ${step.args.purpose}`:step.tool==='forecast'?'Fitted a forecast':step.tool==='search_guidance'?`Searched guidance: ${step.args.query}`:step.tool==='verifier'?'Checked the numbers against the data and asked for a fix':'Prepared a chart';
  return {title:a.outOfScope?'Outside what I can help with':a.limits?'What I can and can’t do':'Analyst answer',paragraphs:a.answer.split(/\n{2,}/).filter(Boolean),rows:[],sources:a.sources,
    intent:a.outOfScope?'unsupported':'agent',agent:true,mode:'AI analyst',template:a.template,charts:a.charts,
    evidence:{sql:sqls.join('\n\n'),resultCount:a.results.reduce((n,r)=>n+r.rowCount,0),
      results:a.results.filter(r=>r.kind==='sql').map(({purpose,columns,rows,rowCount})=>({purpose,columns,rows,rowCount}))},
    trace:a.steps.map(label),check:a.check,perf:{latencyMs:a.latencyMs,turns:a.turns,modelMs:a.modelMs,fixes:a.steps.filter(s=>s.tool==='verifier').flatMap(s=>s.problems)}};
}
