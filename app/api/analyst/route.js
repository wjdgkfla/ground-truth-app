import {loadData,loadKnowledge,loadDatabase} from '../../../lib/server-data.mjs';
import {answerQuestion} from '../../../lib/analyst.mjs';
import {runQuery} from '../../../lib/query.mjs';
import {modelInterpret} from '../../../lib/model.mjs';
import {readAISession} from '../../../lib/ai-session.mjs';
export const runtime='nodejs';
export const maxDuration=30;
const requests=new Map();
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
    const model=await modelInterpret(body.message,data,filters,session?{apiKey:session.apiKey,model:session.model,provider:session.provider,endpoint:session.endpoint}:{});
    const result=answerQuestion(body.message,data,[...loadKnowledge(),...documents],filters,model.interpretation);
    const query=runQuery(loadDatabase(),result.tool||'turnover',result.filters,data.organization.end_month);
    return Response.json({...result,mode:model.mode,notice:model.notice,evidence:{sql:query.sql,params:query.params,resultCount:query.rows.length,preview:query.rows.slice(0,6)},trace:[model.mode==='Guided analyst'?'Interpreted question with guided rules':'Interpreted question with a language model','Queried read-only workforce database','Calculated metrics using explicit denominators',`Retrieved ${result.sources.length} relevant guidance passages`]}, {headers:{'Cache-Control':'no-store'}});
  }catch(error){console.error('Analyst error:',error.message);return Response.json({error:'The analysis could not be completed. Please try again.'},{status:500});}
}
