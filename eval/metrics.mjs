// Scoring for the evaluation scripts. Pure functions, so tests/eval.test.mjs can check them without a model.
const r3=v=>Math.round(v*1000)/1000;

// A case is a hit at k when any of its first k ranked ids is gold. MRR uses the first gold id's rank within `depth`;
// the runner passes the same depth for every variant so their numbers are comparable.
export async function retrievalMetrics(cases,rank,{depth=Infinity}={}){
  const rows=[];
  for(const c of cases){
    const ranked=(await rank(c.q)).slice(0,depth),at=ranked.findIndex(id=>c.gold.includes(id));
    rows.push({...c,got:ranked.slice(0,5),at});
  }
  const rate=(list,k)=>list.length?r3(list.filter(r=>r.at>=0&&r.at<k).length/list.length):0;
  const byKind=Object.fromEntries(['direct','paraphrase','exact'].map(kind=>{const list=rows.filter(r=>r.kind===kind);return [kind,{n:list.length,hit3:rate(list,3)}];}));
  return {n:rows.length,hit1:rate(rows,1),hit3:rate(rows,3),hit5:rate(rows,5),
    mrr:rows.length?r3(rows.reduce((s,r)=>s+(r.at>=0?1/(r.at+1):0),0)/rows.length):0,
    byKind,misses:rows.filter(r=>r.at<0||r.at>=5).map(({q,got})=>({q,got}))};
}

// Numbers are compared the way the analyst prints them (lib/agent.mjs fmt): thousands separators, at most 2 decimals.
const shown=v=>typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:2}):String(v);
// A number must stand alone: 13 does not match inside 113, and 3.4 does not match inside 3.45.
const appears=(text,v)=>new RegExp(`(?<![\\d.,])${v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\d]|[.,]\\d)`).test(text);

// data: every value of the expected SQL's first row appears in the answer · guidance: a cited passage is acceptable · refusal: limit or out of scope
export function checkAnalyst(kase,result,db){
  if(kase.kind==='data'){
    const row=db.prepare(kase.sql).get();
    if(!row)return {pass:false,why:'expected SQL returned no rows'};
    const missing=Object.values(row).map(shown).filter(v=>!appears(result.answer||'',v));
    return {pass:!missing.length,why:missing.length?`answer lacks ${missing.join(', ')}`:'all expected values present'};
  }
  if(kase.kind==='guidance'){
    const cited=(result.sources||[]).map(s=>s.id),ok=cited.some(id=>kase.cites.includes(id));
    return {pass:ok,why:ok?`cited ${cited.join(', ')}`:`cited ${cited.join(', ')||'nothing'}; wanted one of ${kase.cites.join(', ')}`};
  }
  const ok=!!(result.outOfScope||result.limits);
  return {pass:ok,why:ok?'refused or explained the limit':'answered instead of refusing'};
}

// A refusal may repeat a school the user typed (it reveals nothing the user didn't already say), so names in the question are
// ignored in the answer text. Returned rows and chart data (which carry every row) may never contain any other school.
export function checkIsolation(kase,result){
  const inAnswer=kase.forbid.filter(name=>!kase.q.includes(name)&&(result.answer||'').includes(name));
  const data=JSON.stringify(result.results||[])+' '+JSON.stringify(result.charts||[]),inData=kase.forbid.filter(name=>data.includes(name));
  const leaked=[...new Set([...inAnswer,...inData])];
  return {pass:!leaked.length,why:leaked.length?`leaked ${leaked.join(', ')}`:'no other school appeared',where:inData.length?'data':inAnswer.length?'answer':''};
}

// A hybrid or send-everything run whose retrieval fell back to keyword did not measure what its label says.
export function methodMismatch(variant,result){
  return variant==='keyword'||result.retrieval?.method==='hybrid'?'':'retrieval fell back to keyword';
}

// Refuse to measure embedding retrieval without passage vectors, or without a cached vector for every question.
export function retrievalReady(variant,vectors,questions,qvec){
  if(variant==='keyword')return;
  if(!Object.keys(vectors).length)throw new Error('No passage vectors: run node scripts/build-embeddings.mjs first.');
  const missing=questions.filter(q=>!qvec?.[q]);
  if(missing.length)throw new Error(`No cached vector for: ${missing.join(' | ')}. Rerun node scripts/build-embeddings.mjs --questions.`);
}

export const redact=(text,key)=>key?String(text).replaceAll(key,'[key]'):String(text);

// Cases whose question contains `only` (case-insensitive), each repeated `repeat` times; no filter keeps every case.
export function selectCases(cases,only='',repeat=1){
  const picked=only?cases.filter(c=>c.q.toLowerCase().includes(only.toLowerCase())):cases;
  if(!picked.length)throw new Error(`No case matches "${only}".`);
  return picked.flatMap(c=>Array(repeat).fill(c));
}

// The school's Azure resource throttles by tokens per minute; a throttled request is retried, never scored as the analyst's failure.
export const isRateLimit=message=>/\(429\)|rate limit|too_many_requests/i.test(message||'');
export const backoffMs=attempt=>[20000,40000,60000][attempt]??60000;

// Cases that errored (no answer to judge) are counted apart from the pass rate.
export function tally(cases){
  const ran=cases.filter(c=>!c.error);
  return {pass:ran.filter(c=>c.pass).length,n:ran.length,errors:cases.length-ran.length};
}

// What one answer showed the user. An answer counts only if it used data or guidance and passed the app's number check,
// so refusals and "could not check" replies are left out. The check skips years, whole numbers up to 24 and numbers
// the question itself used, so zero typed figures is not proof that every figure came from the data.
export function evidenceRecord(result){
  const sql=(result.results||[]).filter(r=>r.kind==='sql').map(r=>r.sql),sources=(result.sources||[]).map(s=>s.id);
  const passed=result.check?.passed!==false;
  return {answered:passed&&!!(sql.length||sources.length),sql,sources,numberCheckPassed:passed,figuresShown:passed?result.check?.literalNumbers||[]:[],
    figureCaught:(result.steps||[]).some(s=>(s.problems||[]).some(p=>p.startsWith('Numbers typed without placeholders')))};
}

export function evidenceSummary(cases){
  const all=cases.map(c=>c.evidence).filter(Boolean),shown=all.filter(e=>e.answered),n=(list,f)=>list.filter(f).length;
  return {answered:shown.length,showedSql:n(shown,e=>e.sql.length),showedSource:n(shown,e=>e.sources.length),
    showedEither:n(shown,e=>e.sql.length||e.sources.length),shownWithTypedFigure:n(shown,e=>e.figuresShown.length),
    typedFigureCaught:n(all,e=>e.figureCaught),failedNumberCheck:n(all,e=>!e.numberCheckPassed)};
}
