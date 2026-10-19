const stop=new Set(['the','a','an','what','how','does','do','to','and','of','for','is','our','we','with','in','should','me','show','about','say','please','can']);
export function retrieve(query, documents, count=3) {
  const tokens=[...new Set(query.toLowerCase().match(/[a-z0-9]+/g)||[])].filter(t=>!stop.has(t));
  return documents.map(d=>{
    const tags=d.tags.join(' ').toLowerCase(), title=d.title.toLowerCase(),text=d.text.toLowerCase();
    const score=tokens.reduce((n,t)=>n+(title.includes(t)?6:0)+(tags.includes(t)?3:0)+(text.includes(t)?1:0),0);
    return {...d,score};
  }).filter(d=>d.score>0).sort((a,b)=>b.score-a.score).slice(0,count);
}
