// Retrieval evaluation: node eval/run-retrieval.mjs --variant keyword|embedding|hybrid --library original|full
// "original" is the library before the verbatim Gallup passages (ids not starting with gal-).
import fs from 'node:fs';
import {retrieve} from '../lib/retrieval.mjs';
import {loadKnowledge} from '../lib/server-data.mjs';
import {retrievalMetrics} from './metrics.mjs';

const arg=name=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:undefined;};
const variant=arg('variant')||'keyword',library=arg('library')||'full';
const cases=JSON.parse(fs.readFileSync(new URL('./retrieval.json',import.meta.url),'utf8'));
const docs=loadKnowledge().filter(d=>library==='full'||!d.id.startsWith('gal-'));

const rankers={keyword:q=>retrieve(q,docs,5).map(d=>d.id)};
if(!rankers[variant])throw new Error(`Unknown variant "${variant}". Use: ${Object.keys(rankers).join(', ')}.`);
const metrics=await retrievalMetrics(cases,rankers[variant]);

const date=new Date().toISOString().slice(0,10),out=new URL(`./results/retrieval-${variant}-${library}-${date}.json`,import.meta.url);
fs.mkdirSync(new URL('./results/',import.meta.url),{recursive:true});
fs.writeFileSync(out,JSON.stringify({variant,library,date,passages:docs.length,metrics},null,2)+'\n');
const {n,hit1,hit3,hit5,mrr,byKind}=metrics;
console.log(`${variant} / ${library} (${docs.length} passages, ${n} questions)`);
console.log(`hit@1 ${hit1}  hit@3 ${hit3}  hit@5 ${hit5}  MRR ${mrr}`);
console.log(`direct hit@3 ${byKind.direct.hit3} (n=${byKind.direct.n})  paraphrase hit@3 ${byKind.paraphrase.hit3} (n=${byKind.paraphrase.n})`);
console.log(`wrote ${out.pathname}`);
