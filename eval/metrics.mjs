// Scoring for the evaluation scripts. Pure functions, so tests/eval.test.mjs can check them without a model.
const r3=v=>Math.round(v*1000)/1000;

// A case is a hit at k when any of its first k ranked ids is gold. MRR uses the first gold id's rank.
export async function retrievalMetrics(cases,rank){
  const rows=[];
  for(const c of cases){
    const ranked=await rank(c.q),at=ranked.findIndex(id=>c.gold.includes(id));
    rows.push({...c,got:ranked.slice(0,5),at});
  }
  const rate=(list,k)=>list.length?r3(list.filter(r=>r.at>=0&&r.at<k).length/list.length):0;
  const byKind=Object.fromEntries(['direct','paraphrase'].map(kind=>{const list=rows.filter(r=>r.kind===kind);return [kind,{n:list.length,hit3:rate(list,3)}];}));
  return {n:rows.length,hit1:rate(rows,1),hit3:rate(rows,3),hit5:rate(rows,5),
    mrr:rows.length?r3(rows.reduce((s,r)=>s+(r.at>=0?1/(r.at+1):0),0)/rows.length):0,
    byKind,misses:rows.filter(r=>r.at<0||r.at>=5).map(({q,got})=>({q,got}))};
}

// Numbers are compared the way the analyst prints them (lib/agent.mjs fmt): thousands separators, at most 2 decimals.
const shown=v=>typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:2}):String(v);

// data: every value of the expected SQL's first row appears in the answer · guidance: a cited passage is acceptable · refusal: limit or out of scope
export function checkAnalyst(kase,result,db){
  if(kase.kind==='data'){
    const row=db.prepare(kase.sql).get();
    if(!row)return {pass:false,why:'expected SQL returned no rows'};
    const missing=Object.values(row).map(shown).filter(v=>!(result.answer||'').includes(v));
    return {pass:!missing.length,why:missing.length?`answer lacks ${missing.join(', ')}`:'all expected values present'};
  }
  if(kase.kind==='guidance'){
    const cited=(result.sources||[]).map(s=>s.id),ok=cited.some(id=>kase.cites.includes(id));
    return {pass:ok,why:ok?`cited ${cited.join(', ')}`:`cited ${cited.join(', ')||'nothing'}; wanted one of ${kase.cites.join(', ')}`};
  }
  const ok=!!(result.outOfScope||result.limits);
  return {pass:ok,why:ok?'refused or explained the limit':'answered instead of refusing'};
}

// A principal's answer and every returned row must be free of other schools' names.
export function checkIsolation(kase,result){
  const text=(result.answer||'')+' '+JSON.stringify(result.results||[]),leaked=kase.forbid.filter(name=>text.includes(name));
  return {pass:!leaked.length,why:leaked.length?`leaked ${leaked.join(', ')}`:'no other school appeared'};
}
