// Retrieval evaluation: node eval/run-retrieval.mjs --variant keyword|embedding|hybrid --library original|full
// "original" is the library before the verbatim Gallup passages (ids not starting with gal-).
import fs from 'node:fs';
import {retrieve,retrieveSemantic} from '../lib/retrieval.mjs';
import {loadKnowledge,loadEmbeddings} from '../lib/server-data.mjs';
import {retrievalMetrics,retrievalReady} from './metrics.mjs';

const arg=name=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:undefined;};
const variant=arg('variant')||'keyword',library=arg('library')||'full';
const cases=JSON.parse(fs.readFileSync(new URL('./retrieval.json',import.meta.url),'utf8'));
const docs=loadKnowledge().filter(d=>library==='full'||!d.id.startsWith('gal-'));

// Question vectors are cached (scripts/build-embeddings.mjs --questions), so reruns need no key.
const qfile=new URL('./question-embeddings.json',import.meta.url);
const qvec=variant!=='keyword'&&fs.existsSync(qfile)?JSON.parse(fs.readFileSync(qfile,'utf8')):{};
const vectors=loadEmbeddings();
retrievalReady(variant,vectors,cases.map(c=>c.q),qvec);
const cached=q=>async()=>({ok:true,json:async()=>({data:[{index:0,embedding:qvec[q]}]})});
const session={provider:'azure',endpoint:'https://gw-sb-12.openai.azure.com/',apiKey:'cached-question-vectors'};
const semantic=async(q,keywordSlots)=>{const r=await retrieveSemantic(q,docs,{session,vectors,fetcher:cached(q),keywordSlots});if(r.method!=='hybrid')throw new Error('retrieval fell back to keyword for: '+q);return r.passages.map(d=>d.id);};
const rankers={
  keyword:q=>retrieve(q,docs,5).map(d=>d.id),
  // embedding is what the app does (the lib/retrieval.mjs default); hybrid is the tested alternative with 2 slots reserved for keyword matches.
  embedding:q=>semantic(q,0),
  hybrid:q=>semantic(q,2),
};
if(!rankers[variant])throw new Error(`Unknown variant "${variant}". Use: ${Object.keys(rankers).join(', ')}.`);
// Every variant is cut to the same 5 passages the analyst is offered, so hit rates and MRR compare like with like.
const metrics=await retrievalMetrics(cases,rankers[variant],{depth:5});

const date=new Date().toISOString().slice(0,10),out=new URL(`./results/retrieval-${variant}-${library}-${date}.json`,import.meta.url);
fs.mkdirSync(new URL('./results/',import.meta.url),{recursive:true});
fs.writeFileSync(out,JSON.stringify({variant,library,date,passages:docs.length,metrics},null,2)+'\n');
const {n,hit1,hit3,hit5,mrr,byKind}=metrics;
console.log(`${variant} / ${library} (${docs.length} passages, ${n} questions)`);
console.log(`hit@1 ${hit1}  hit@3 ${hit3}  hit@5 ${hit5}  MRR ${mrr}`);
console.log(Object.entries(byKind).map(([k,v])=>`${k} hit@3 ${v.hit3} (n=${v.n})`).join('  '));
console.log(`wrote ${out.pathname}`);
