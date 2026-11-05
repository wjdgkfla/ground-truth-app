import {loadData,loadKnowledge,loadDatabase,loadEmbeddings} from '../../../lib/server-data.mjs';
import {answerQuestion} from '../../../lib/analyst.mjs';
import {runQuery} from '../../../lib/query.mjs';
import {modelInterpret} from '../../../lib/model.mjs';
import {createHash} from 'node:crypto';
import {readAISession,defaultModel} from '../../../lib/ai-session.mjs';
import {runAgent} from '../../../lib/agent.mjs';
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
    const filters={siteId:body.filters?.siteId||'',teamId:body.filters?.teamId||'',months:Number(body.filters?.months)||12};
    if(![3,6,12].includes(filters.months)||filters.siteId&&!data.sites.some(s=>s.id===filters.siteId)||filters.teamId&&!data.teams.some(t=>t.id===filters.teamId))return Response.json({error:'Choose a valid site, team and reporting window.'},{status:400});
    const documents=(Array.isArray(body.documents)?body.documents:[]).slice(0,20).filter(d=>d&&typeof d.id==='string'&&typeof d.text==='string'&&typeof d.title==='string').map(d=>({id:d.id.slice(0,100),title:d.title.slice(0,150),source:typeof d.source==='string'?d.source.slice(0,150):'Uploaded document',page:Number(d.page)||1,kind:'Uploaded document',tags:[],text:d.text.slice(0,1800)}));
    const session=readAISession(request);
    let notice='';
    const agentSession=session||(process.env.OPENAI_API_KEY?{apiKey:process.env.OPENAI_API_KEY,model:defaultModel(),provider:'openai',endpoint:''}:null);
    if(agentSession){
      // Connected: the AI analyst answers free-form engagement questions. The guided analyst is the fallback.
      try{
        const lockTeamId=typeof body.lockTeamId==='string'&&data.teams.some(t=>t.id===body.lockTeamId)?body.lockTeamId:'';
        const history=(Array.isArray(body.history)?body.history:[]).filter(h=>['user','assistant'].includes(h?.role)&&typeof h.text==='string').map(h=>({role:h.role,text:h.text.slice(0,2000)}));
        const key=`${createHash('sha256').update(agentSession.apiKey).digest('hex').slice(0,12)}|${agentSession.provider}|${agentSession.model}|${lockTeamId}|${body.message.trim().toLowerCase()}`,cached=!history.length&&!documents.length?answers.get(key):null;
        if(cached&&Date.now()-cached.at<ANSWER_TTL)return Response.json({...cached.payload,perf:{...cached.payload.perf,cached:true}},{headers:{'Cache-Control':'no-store'}});
        const a=await runAgent({message:body.message,history,session:agentSession,data,db:loadDatabase(),documents:[...loadKnowledge(),...documents],embeddings:loadEmbeddings(),lockTeamId});
        const payload=agentResponse(a);
        if(!history.length&&!documents.length&&a.check?.passed){answers.set(key,{at:Date.now(),payload});if(answers.size>100)answers.delete(answers.keys().next().value);}
        return Response.json(payload,{headers:{'Cache-Control':'no-store'}});
      }catch(error){console.error('Agent error:',error.message.replace(agentSession.apiKey,'[key]'));notice='The AI analyst was unavailable, so this is a guided answer.';}
    }
    const model=await modelInterpret(body.message,data,filters,session?{apiKey:session.apiKey,model:session.model,provider:session.provider,endpoint:session.endpoint}:{});
    const result=answerQuestion(body.message,data,[...loadKnowledge(),...documents],filters,model.interpretation);
    const query=runQuery(loadDatabase(),result.tool||'turnover',result.filters,data.organization.end_month);
    return Response.json({...result,mode:model.mode,notice:model.notice||notice,evidence:{sql:query.sql,params:query.params,resultCount:query.rows.length,preview:query.rows.slice(0,6)},trace:[model.mode==='Guided analyst'?'Interpreted question with guided rules':'Interpreted question with a language model','Queried read-only workforce database','Calculated metrics using explicit denominators',`Retrieved ${result.sources.length} relevant guidance passages`]}, {headers:{'Cache-Control':'no-store'}});
  }catch(error){console.error('Analyst error:',error.message);return Response.json({error:'The analysis could not be completed. Please try again.'},{status:500});}
}

function agentResponse(a){
  const sqls=a.steps.filter(s=>s.tool==='run_sql').map(s=>`-- ${s.args.purpose}\n${s.args.sql}`);
  const label=step=>step.tool==='run_sql'?`Queried: ${step.args.purpose}`:step.tool==='forecast'?'Fitted a forecast':step.tool==='search_guidance'?`Searched guidance: ${step.args.query}`:step.tool==='verifier'?'Checked the numbers against the data and asked for a fix':'Prepared a chart';
  return {title:a.outOfScope?'Outside what I can help with':a.limits?'What I can and can’t do':'Analyst answer',paragraphs:a.answer.split(/\n{2,}/).filter(Boolean),rows:[],sources:a.sources,
    intent:a.outOfScope?'unsupported':'agent',agent:true,mode:'AI analyst',template:a.template,charts:a.charts,
    evidence:{sql:sqls.join('\n\n'),params:[],resultCount:a.results.reduce((n,r)=>n+r.rowCount,0),preview:[]},
    trace:a.steps.map(label),check:a.check,perf:{latencyMs:a.latencyMs,turns:a.turns,modelMs:a.modelMs,fixes:a.steps.filter(s=>s.tool==='verifier').flatMap(s=>s.problems)}};
}
