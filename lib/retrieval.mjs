import {azureEndpoint,EMBEDDING_DEPLOYMENT,EMBEDDING_API_VERSION} from './ai-provider.mjs';
const stop=new Set(['the','a','an','what','how','does','do','to','and','of','for','is','our','we','with','in','should','me','show','about','say','please','can']);
export function retrieve(query, documents, count=3) {
  const tokens=[...new Set(query.toLowerCase().match(/[a-z0-9]+/g)||[])].filter(t=>!stop.has(t));
  return documents.map(d=>{
    const tags=d.tags.join(' ').toLowerCase(), title=d.title.toLowerCase(),text=d.text.toLowerCase();
    const score=tokens.reduce((n,t)=>n+(title.includes(t)?6:0)+(tags.includes(t)?3:0)+(text.includes(t)?1:0),0);
    return {...d,score};
  }).filter(d=>d.score>0).sort((a,b)=>b.score-a.score).slice(0,count);
}

// Embeddings through the same provider as the chat model. Only guidance text and the question are ever embedded.
export async function embed(texts,session,fetcher=fetch){
  const azure=session.provider==='azure';
  const url=azure?`${azureEndpoint(session.endpoint)}openai/deployments/${EMBEDDING_DEPLOYMENT}/embeddings?api-version=${EMBEDDING_API_VERSION}`:'https://api.openai.com/v1/embeddings';
  const res=await fetcher(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{...(azure?{'api-key':session.apiKey}:{Authorization:`Bearer ${session.apiKey}`}),'Content-Type':'application/json'},
    body:JSON.stringify(azure?{input:texts}:{model:EMBEDDING_DEPLOYMENT,input:texts})});
  const body=res.ok?await res.json():null;
  if(!Array.isArray(body?.data)||body.data.length!==texts.length)throw new Error(`Embedding request failed (${res.status||'no response'}).`);
  return [...body.data].sort((a,b)=>a.index-b.index).map(d=>d.embedding);
}

export function cosine(a,b){
  let dot=0,na=0,nb=0;
  for(let i=0;i<a.length;i++){dot+=a[i]*b[i];na+=a[i]*a[i];nb+=b[i]*b[i];}
  return na&&nb?dot/Math.sqrt(na*nb):0;
}

// Top meaning matches first, then keyword matches. Rank fusion would bury a paraphrase that shares no words with the question.
export function mergeRankings(vector,keyword,count=5,keywordSlots=2){
  const seen=new Set();
  return [...vector.slice(0,count-keywordSlots),...keyword,...vector].filter(d=>!seen.has(d.id)&&seen.add(d.id)).slice(0,count);
}

// Ranks by meaning. Keyword matching serves only what has no vector (uploads, or a passage added since the vectors were built),
// and every failure (no key, no vectors, provider error, timeout, odd response) falls back to keyword retrieval.
// keywordSlots reserves slots for keyword matches among the top results; 0 measured best (eval/results), 2 is the tested alternative.
export async function retrieveSemantic(query,documents,{session,fetcher=fetch,vectors={},count=5,keywordSlots=0}={}){
  const keyword=retrieve(query,documents,documents.length);
  if(!session||!Object.keys(vectors).length)return {passages:keyword.slice(0,count),method:'keyword'};
  try{
    const [q]=await embed([query],session,fetcher);
    const ranked=documents.filter(d=>vectors[d.id]).map(d=>({d,s:cosine(q,vectors[d.id])})).sort((a,b)=>b.s-a.s).map(x=>x.d);
    const merged=mergeRankings(ranked,keyword.slice(0,count),count,keywordSlots);
    const unembedded=keyword.filter(d=>!vectors[d.id]&&!merged.some(m=>m.id===d.id)).slice(0,count);
    return {passages:[...merged,...unembedded],method:'hybrid'};
  }catch{return {passages:keyword.slice(0,count),method:'keyword'};}
}
