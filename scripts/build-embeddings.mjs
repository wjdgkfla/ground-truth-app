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
const file=questions?new URL('../eval/question-embeddings.json',import.meta.url):new URL('../data/knowledge.embeddings.json',import.meta.url);
// Question vectors already cached are kept as they are, so adding questions never shifts earlier results.
const out=questions&&fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
const round=v=>v.map(x=>Math.round(x*1e6)/1e6),todo=items.filter(i=>!out[i.key]);
for(let i=0;i<todo.length;i+=16){
  const batch=todo.slice(i,i+16),vecs=await embed(batch.map(b=>b.text),session);
  batch.forEach((b,j)=>{out[b.key]=round(vecs[j]);});
  console.log(`embedded ${Math.min(i+16,todo.length)}/${todo.length}`);
}
fs.writeFileSync(file,JSON.stringify(questions?out:{model:EMBEDDING_DEPLOYMENT,apiVersion:EMBEDDING_API_VERSION,createdAt:new Date().toISOString(),vectors:out})+'\n');
console.log(`wrote ${Object.keys(out).length} vectors to ${file.pathname}`);
