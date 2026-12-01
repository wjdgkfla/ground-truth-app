'use client';
import {useState} from 'react';
import {Sparkles} from 'lucide-react';
import {followThrough,recordReview,addDays,validPlanDate,applyAdvice} from '../lib/interventions.mjs';

export default function PlanFollowThrough({plan,today,onUpdate,onDownload}){
  const [advice,setAdvice]=useState(null),[asking,setAsking]=useState(false),[adviceError,setAdviceError]=useState(null),[applied,setApplied]=useState(false);
  async function askAdvice(){
    setAsking(true);setAdviceError(null);setAdvice(null);setApplied(false);
    try{
      // Only this plan's own text is sent, no survey scores or turnover figures.
      const body={today,plan:{title:plan.title,theme:plan.theme,assessment:plan.assessment,decision:plan.decision,reviewDue:plan.reviewDue,reviews:plan.reviews||[],actions:plan.actions.map(({task,status,dueDate})=>({task,status,dueDate}))}};
      const response=await fetch('/api/plan-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error||'The suggestion could not be made.'),{needsKey:result.needsKey});
      setAdvice(result);
    }catch(e){setAdviceError({text:e.message,needsKey:e.needsKey});}finally{setAsking(false);}
  }
  const proposal=advice?applyAdvice(plan,advice,today):null;
  function applyIt(){onUpdate(proposal.plan);setApplied(true);setAdvice(null);}
  const [form,setForm]=useState({date:today,planned:4,delivered:0,feedback:'',barrier:'',nextStep:'Continue',nextDate:addDays(today,30)}),[error,setError]=useState('');
  const state=followThrough(plan,today);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  function save(e){e.preventDefault();try{onUpdate(recordReview(plan,form,today));setError('');setForm(f=>({...f,feedback:'',barrier:''}));}catch(e){setError(e.message);}}
  return <section className="follow-through"><h3>Decision & follow-through</h3>
    {plan.assessment&&<div className="decision-record"><p><strong>Team priority:</strong> {plan.assessment.concern}</p><p><strong>Goal:</strong> {plan.assessment.goal}</p><p><strong>Context:</strong> {plan.assessment.change} · {plan.assessment.minutes} min/week · ${plan.assessment.budget} · {plan.assessment.authority==='site'?'District sponsor approved':'School leader authority'}</p><p><strong>Why this action:</strong> {plan.decision.rationale}</p><details><summary>Alternatives considered</summary>{plan.decision.alternatives.map(a=><p key={a.id}><strong>{a.title}:</strong> {a.reason}</p>)}</details></div>}
    <div className="follow-up-status"><p><strong>{state.overdue.length} overdue {state.overdue.length===1?'action':'actions'}</strong> · {plan.reviewDue?`Next review ${plan.reviewDue}${state.reviewOverdue?' · overdue':''}`:'No review scheduled yet'}</p><button className="button" onClick={()=>onDownload(`${plan.teamId}-champion-support.txt`,state.escalation,'text/plain')}>Draft district support request</button></div>
    <p className="small muted">Download a draft when a barrier needs support. Share it through your usual channel after review.</p>
    <details className="review-form"><summary>Record an implementation review</summary><form onSubmit={save}>
      <p className="small muted">Track delivery separately from educator and staff experience. Results through August 2026 are unchanged by a review; record new observations here.</p>
      <div className="form-pair"><label>Review date<input type="date" required min={plan.createdDate} max={today} value={form.date} onChange={e=>set('date',e.target.value)}/></label><label>Next review<input type="date" required min={validPlanDate(form.date)?addDays(form.date,1):undefined} value={form.nextDate} onChange={e=>set('nextDate',e.target.value)}/></label></div>
      <div className="form-pair"><label>Sessions delivered<input type="number" required min="0" max={form.planned} value={form.delivered} onChange={e=>set('delivered',e.target.value===''?'':Number(e.target.value))}/></label><label>Sessions planned<input type="number" required min="1" max="1000" value={form.planned} onChange={e=>set('planned',e.target.value===''?'':Number(e.target.value))}/></label></div>
      <label>Educator and staff feedback / observed change<textarea required maxLength={1000} rows={2} value={form.feedback} onChange={e=>set('feedback',e.target.value)}/></label><label>Barrier & support needed<input maxLength={1000} value={form.barrier} onChange={e=>set('barrier',e.target.value)}/></label>
      <label>Follow-up decision<select value={form.nextStep} onChange={e=>set('nextStep',e.target.value)}>{['Continue','Adapt','Stop'].map(v=><option key={v}>{v}</option>)}</select></label>
      {error&&<p role="alert" className="error">{error}</p>}<button className="button primary" type="submit">Save review</button>
    </form></details>
    <div className="advice-box"><div className="advice-head"><div><strong>What should we change?</strong><p className="small muted">The AI reads this plan, its overdue actions and your reviews, then suggests Continue, Adapt or Stop. Only this plan's text is sent, never survey data. Nothing changes until you apply it.</p></div><button type="button" className="button" onClick={askAdvice} disabled={asking||!(plan.reviews?.length||state.overdue.length||state.reviewOverdue)}><Sparkles size={14}/> {asking?'Thinking…':'Suggest changes'}</button></div>
      {!(plan.reviews?.length||state.overdue.length||state.reviewOverdue)&&<p className="small muted">Record a review first, or wait until an action is past due.</p>}
      {adviceError&&<p role="alert" className="error">{adviceError.text}{adviceError.needsKey&&<> <a href="/settings">Open AI settings</a></>}</p>}
      {applied&&<p role="status" className="advice-applied">Applied. The plan's actions above are updated.</p>}
      {advice&&<article className="advice-card"><span className={`chip ${advice.decision==='Continue'?'stable':advice.decision==='Adapt'?'watch':'priority'}`}>{advice.decision}</span><p>{advice.reason}</p>
        {proposal.changes.length>0?<><p className="small muted">If you apply this suggestion:</p><ul>{proposal.changes.map(c=><li key={c}>{c}</li>)}</ul></>:<p className="small muted">No changes to the plan are needed.</p>}
        <div className="builder-actions"><button type="button" className="button" onClick={()=>setAdvice(null)}>Dismiss</button>{proposal.changes.length>0&&<button type="button" className="button primary" onClick={applyIt}>Apply these changes</button>}</div></article>}
    </div>
    {(plan.reviews||[]).slice().reverse().map((r,i)=><article className="saved-review" key={i}><strong>{r.date} · {r.nextStep}</strong><p>{r.delivered}/{r.planned} {r.planned===1?'session':'sessions'} delivered · {r.completedActions}/{r.totalActions} tasks complete at review</p><p>{r.feedback}</p><p>Barrier: {r.barrier}</p><p className="small muted">Next review {r.nextDate}</p></article>)}
  </section>;
}
