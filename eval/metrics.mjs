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
