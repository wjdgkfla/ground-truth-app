import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {validApiKey,validModel,validProvider,azureEndpoint,directOpenAIAllowed} from './ai-provider.mjs';

export const SESSION_SECONDS=8*60*60;
export const defaultModel=()=>process.env.OPENAI_MODEL||'gpt-4.1-mini';
// A server-wide OpenAI key counts only where direct OpenAI is allowed.
export const projectSession=()=>directOpenAIAllowed()&&process.env.OPENAI_API_KEY?{apiKey:process.env.OPENAI_API_KEY,model:defaultModel(),provider:'openai',endpoint:''}:null;
export const sessionConfigured=()=>/^[a-f0-9]{64}$/i.test(process.env.AI_SESSION_SECRET||'');
const cookieName=()=>process.env.NODE_ENV==='production'?'__Secure-engage-ai':'engage-ai';
const aad=Buffer.from('engage-ai-session-v1');

export function createAISession(apiKey,model,{now=Date.now(),provider='openai',endpoint=''}={}){
  if(!sessionConfigured()||!validProvider(provider)||!validApiKey(apiKey,provider)||!validModel(model)||provider==='azure'&&!azureEndpoint(endpoint))throw new Error('Invalid AI session configuration.');
  const expiresAt=now+SESSION_SECONDS*1000,iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(process.env.AI_SESSION_SECRET,'hex'),iv);
  cipher.setAAD(aad);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify({apiKey,model,expiresAt,provider,endpoint:provider==='azure'?azureEndpoint(endpoint):''}),'utf8'),cipher.final()]);
  return {token:Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url'),expiresAt};
}

export function readAISession(request,now=Date.now()){
  try{
    if(!sessionConfigured())return null;
    const token=request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName()+'='))?.slice(cookieName().length+1);
    if(!token||token.length>2000||!/^[A-Za-z0-9_-]+$/.test(token))return null;
    const bytes=Buffer.from(token,'base64url');
    if(bytes.length<29)return null;
    const decipher=createDecipheriv('aes-256-gcm',Buffer.from(process.env.AI_SESSION_SECRET,'hex'),bytes.subarray(0,12));
    decipher.setAAD(aad);decipher.setAuthTag(bytes.subarray(12,28));
    const session=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));
    const provider=session.provider??'openai',endpoint=provider==='azure'?azureEndpoint(session.endpoint):'';
    return validProvider(provider)&&(provider!=='openai'||directOpenAIAllowed())&&validApiKey(session.apiKey,provider)&&validModel(session.model)&&Number.isSafeInteger(session.expiresAt)&&session.expiresAt>now&&(provider!=='azure'||endpoint)?{...session,provider,endpoint}:null;
  }catch{return null;}
}

export function sessionCookie(token='',maxAge=SESSION_SECONDS){
  return `${cookieName()}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${process.env.NODE_ENV==='production'?'; Secure':''}`;
}

export function sameOrigin(request){
  try{
    const origin=new URL(request.headers.get('origin'));
    return ['http:','https:'].includes(origin.protocol)&&origin.host===(request.headers.get('host')||new URL(request.url).host)&&request.headers.get('sec-fetch-site')!=='cross-site';
  }catch{return false;}
}
