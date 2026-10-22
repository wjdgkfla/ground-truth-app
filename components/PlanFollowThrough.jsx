'use client';
import {useState} from 'react';
import {followThrough,recordReview,addDays,validPlanDate} from '../lib/interventions.mjs';

export default function PlanFollowThrough({plan,today,onUpdate,onDownload}){
  const [form,setForm]=useState({date:today,planned:4,delivered:0,feedback:'',barrier:'',nextStep:'Continue',nextDate:addDays(today,30)}),[error,setError]=useState('');
  const state=followThrough(plan,today);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  function save(e){e.preventDefault();try{onUpdate(recordReview(plan,form,today));setError('');setForm(f=>({...f,feedback:'',barrier:''}));}catch(e){setError(e.message);}}
  return <section className="follow-through"><h3>Decision & follow-through</h3>
    {plan.assessment&&<div className="decision-record"><p><strong>Team priority:</strong> {plan.assessment.concern}</p><p><strong>Goal:</strong> {plan.assessment.goal}</p><p><strong>Context:</strong> {plan.assessment.change} · {plan.assessment.minutes} min/week · ${plan.assessment.budget} · {plan.assessment.authority==='site'?'District sponsor approved':'Manager authority'}</p><p><strong>Why this action:</strong> {plan.decision.rationale}</p><details><summary>Alternatives considered</summary>{plan.decision.alternatives.map(a=><p key={a.id}><strong>{a.title}:</strong> {a.reason}</p>)}</details></div>}
    <div className="follow-up-status"><p><strong>{state.overdue.length} overdue actions</strong> · {plan.reviewDue?`Next review ${plan.reviewDue}${state.reviewOverdue?' · overdue':''}`:'No review scheduled yet'}</p><button className="button" onClick={()=>onDownload(`${plan.teamId}-champion-support.txt`,state.escalation,'text/plain')}>Draft district support request</button></div>
    <p className="small muted">Download a draft when a barrier needs support. Share it through your usual channel after review.</p>
    <details className="review-form"><summary>Record an implementation review</summary><form onSubmit={save}>
      <p className="small muted">Track delivery separately from educator and staff experience. Results through September 2026 are unchanged by a review; record new observations here.</p>
      <div className="form-pair"><label>Review date<input type="date" required min={plan.createdDate} max={today} value={form.date} onChange={e=>set('date',e.target.value)}/></label><label>Next review<input type="date" required min={validPlanDate(form.date)?addDays(form.date,1):undefined} value={form.nextDate} onChange={e=>set('nextDate',e.target.value)}/></label></div>
      <div className="form-pair"><label>Sessions delivered<input type="number" required min="0" max={form.planned} value={form.delivered} onChange={e=>set('delivered',e.target.value===''?'':Number(e.target.value))}/></label><label>Sessions planned<input type="number" required min="1" max="1000" value={form.planned} onChange={e=>set('planned',e.target.value===''?'':Number(e.target.value))}/></label></div>
      <label>Educator and staff feedback / observed change<textarea required maxLength={1000} rows={2} value={form.feedback} onChange={e=>set('feedback',e.target.value)}/></label><label>Barrier & support needed<input maxLength={1000} value={form.barrier} onChange={e=>set('barrier',e.target.value)}/></label>
      <label>Follow-up decision<select value={form.nextStep} onChange={e=>set('nextStep',e.target.value)}>{['Continue','Adapt','Stop'].map(v=><option key={v}>{v}</option>)}</select></label>
      {error&&<p role="alert" className="error">{error}</p>}<button className="button primary" type="submit">Save review</button>
    </form></details>
    {(plan.reviews||[]).slice().reverse().map((r,i)=><article className="saved-review" key={i}><strong>{r.date} · {r.nextStep}</strong><p>{r.delivered}/{r.planned} sessions delivered · {r.completedActions}/{r.totalActions} tasks complete at review</p><p>{r.feedback}</p><p>Barrier: {r.barrier}</p><p className="small muted">Next review {r.nextDate}</p></article>)}
  </section>;
}
