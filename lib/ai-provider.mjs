export const SCHOOL_AZURE_ENDPOINT='https://gw-sb-12.openai.azure.com/';
export const SCHOOL_AZURE_DEPLOYMENT='gpt-5-mini';
// The deployment the evaluation and the judged demo use; AI settings pre-fills it.
export const DEMO_AZURE_DEPLOYMENT='gpt-5.4';
// The course requires GW-provided AI APIs, so direct OpenAI stays off unless a developer turns it on.
export const directOpenAIAllowed=()=>globalThis.process?.env.ALLOW_DIRECT_OPENAI==='1';
export const EMBEDDING_DEPLOYMENT='text-embedding-3-small',EMBEDDING_API_VERSION='2024-02-01';
export const validProvider=value=>value==='openai'||value==='azure';
export const providerName=value=>value==='azure'?'Azure OpenAI':'OpenAI';
export const validModel=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(value);
export const validApiKey=(value,provider='openai')=>validProvider(provider)&&typeof value==='string'&&value.length>=20&&value.length<=512&&(provider==='azure'?/^[A-Za-z0-9._~+/=-]+$/:/^sk-[A-Za-z0-9_-]+$/).test(value);

export function azureEndpoint(value){
  try{
    if(typeof value!=='string'||value.length>200)return '';
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||!/^([a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)\.openai\.azure\.com$/.test(url.hostname)||url.pathname!=='/')return '';
    return url.origin+'/';
  }catch{return '';}
}
