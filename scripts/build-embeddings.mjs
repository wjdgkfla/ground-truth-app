// Embeds the built-in guidance passages (default) or the retrieval test questions (--questions) with the GW Azure resource.
// The key is read from AZURE_KEY and never written anywhere. Run from the repo folder:
//   set AZURE_KEY=...   (Command Prompt)      then   node scripts/build-embeddings.mjs   and   node scripts/build-embeddings.mjs --questions
import fs from 'node:fs';
import {embed} from '../lib/retrieval.mjs';
import {EMBEDDING_DEPLOYMENT,EMBEDDING_API_VERSION} from '../lib/ai-provider.mjs';

if(!process.env.AZURE_KEY){console.error('Set AZURE_KEY in this terminal first (Command Prompt: set AZURE_KEY=your-key).');process.exit(1);}
const session={provider:'azure',endpoint:'https://gw-sb-12.openai.azure.com/',apiKey:process.env.AZURE_KEY.trim()};
const questions=process.argv.includes('--questions');
const items=questions
  ?JSON.parse(fs.readFileSync(new URL('../eval/retrieval.json',import.meta.url),'utf8')).map(c=>({key:c.q,text:c.q}))
  :JSON.parse(fs.readFileSync(new URL('../data/knowledge.json',import.meta.url),'utf8')).map(d=>({key:d.id,text:`${d.title}. ${d.text}`}));
const round=v=>v.map(x=>Math.round(x*1e6)/1e6),out={};
for(let i=0;i<items.length;i+=16){
  const batch=items.slice(i,i+16),vecs=await embed(batch.map(b=>b.text),session);
  batch.forEach((b,j)=>{out[b.key]=round(vecs[j]);});
  console.log(`embedded ${Math.min(i+16,items.length)}/${items.length}`);
}
const file=questions?new URL('../eval/question-embeddings.json',import.meta.url):new URL('../data/knowledge.embeddings.json',import.meta.url);
fs.writeFileSync(file,JSON.stringify(questions?out:{model:EMBEDDING_DEPLOYMENT,apiVersion:EMBEDDING_API_VERSION,createdAt:new Date().toISOString(),vectors:out})+'\n');
console.log(`wrote ${Object.keys(out).length} vectors to ${file.pathname}`);
