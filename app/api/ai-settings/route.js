import {loadData} from '../../../lib/server-data.mjs';
import {modelInterpret} from '../../../lib/model.mjs';
import {createAISession,readAISession,sessionCookie,sessionConfigured,defaultModel,projectSession,sameOrigin} from '../../../lib/ai-session.mjs';
import {validApiKey,validModel,validProvider,azureEndpoint,SCHOOL_AZURE_ENDPOINT,directOpenAIAllowed} from '../../../lib/ai-provider.mjs';

export const runtime='nodejs';
export const maxDuration=30;
const attempts=new Map();
const reply=(body,status=200,cookie)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','Vary':'Cookie',...(cookie?{'Set-Cookie':cookie}:{})}});
const details=session=>({connected:true,provider:session.provider,endpoint:session.endpoint,model:session.model,expiresAt:session.expiresAt,verifiedAt:session.expiresAt-8*60*60*1000});

export async function GET(request){
  const session=readAISession(request);
  return reply({configured:sessionConfigured(),defaultProvider:'azure',defaultEndpoint:SCHOOL_AZURE_ENDPOINT,defaultModel:defaultModel(),projectKeyAvailable:!!projectSession(),directOpenAI:directOpenAIAllowed(),...(session?details(session):{connected:false})});
}

export async function POST(request){
  if(!sameOrigin(request))return reply({error:'Connect from this website to continue.'},403);
  if(!sessionConfigured())return reply({error:'AI connections are not configured on this deployment yet.'},503);
  // shortcut: per-instance rate limiting; use a shared limiter if this demo becomes a multi-user service.
  const now=Date.now(),address=request.headers.get('x-forwarded-for')?.split(',')[0]||'local';
  for(const [id,times]of attempts)if(!times.some(t=>t>now-60000))attempts.delete(id);
  const recent=(attempts.get(address)||[]).filter(t=>t>now-60000);
  if(recent.length>=5||attempts.size>=1000)return reply({error:'Please wait a minute before testing another connection.'},429);
  attempts.set(address,[...recent,now]);
  try{
    if(Number(request.headers.get('content-length'))>2048)return reply({error:'The connection request is too large.'},413);
    const raw=await request.text();
    if(Buffer.byteLength(raw)>2048)return reply({error:'The connection request is too large.'},413);
    const body=JSON.parse(raw),apiKey=typeof body?.apiKey==='string'?body.apiKey.trim():'',provider=body?.provider??'openai',model=body?.model??(provider==='openai'?defaultModel():'');
    if(!validProvider(provider))return reply({error:'Select OpenAI or Azure OpenAI.'},400);
    if(provider==='openai'&&!directOpenAIAllowed())return reply({error:'This build uses the school Azure OpenAI resource. Select Azure OpenAI.'},400);
    if(!validApiKey(apiKey,provider))return reply({error:provider==='azure'?'Enter a valid Azure API key. Azure keys do not need to start with sk-.':'Enter a valid OpenAI API key beginning with sk-.'},400);
    const endpoint=provider==='azure'?azureEndpoint(body?.endpoint):'';
    if(provider==='azure'&&!endpoint)return reply({error:'Enter an HTTPS Azure resource endpoint, such as https://gw-sb-12.openai.azure.com/.'},400);
    if(!validModel(model))return reply({error:provider==='azure'?'Enter the model deployment name from your Azure resource.':'Enter a valid OpenAI model name.'},400);
    const connection={apiKey,model,provider,endpoint};
    const result=await modelInterpret('Show a workforce overview for all sites over the last 12 months.',loadData(),{teamId:'',siteId:'',months:12},connection);
    if(result.mode!=='AI question interpretation')return reply({error:result.connectionError.message,code:result.connectionError.code},result.connectionError.status);
    const session=createAISession(apiKey,model,{provider,endpoint});
    return reply(details({...session,model,provider,endpoint}),200,sessionCookie(session.token));
  }catch{return reply({error:'The connection could not be saved. Check the fields and try again.'},400);}
}

export async function DELETE(request){
  if(!sameOrigin(request))return reply({error:'Disconnect from this website to continue.'},403);
  return reply({connected:false},200,sessionCookie('',0));
}
