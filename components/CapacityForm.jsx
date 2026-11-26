'use client';
import {useState} from 'react';
import {ArrowRight,Sparkles} from 'lucide-react';

// Asked before the AI picks an action, so its first recommendation already fits. Nothing is pre-filled.
export default function CapacityForm({busy,onSubmit,onCancel}){
  const [minutes,setMinutes]=useState(''),[budget,setBudget]=useState(''),[authority,setAuthority]=useState('');
  return <form className="capacity-form" onSubmit={e=>{e.preventDefault();onSubmit({minutes:Number(minutes),budget:Number(budget),authority});}}>
    <strong>Before the AI picks an action, what can you commit?</strong>
    <label>Leader minutes a week<input type="number" required min="0" max="600" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
    <label>Budget ($)<input type="number" required min="0" max="100000" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
    <label>Approval authority<select required value={authority} onChange={e=>setAuthority(e.target.value)}><option value="" disabled>Choose…</option><option value="manager">School or team leader</option><option value="site">District sponsor approval secured</option></select></label>
    <div><button type="submit" className="analyst-action" disabled={busy}><Sparkles size={14}/> {busy?'Drafting…':'Draft the plan'} <ArrowRight size={14}/></button><button type="button" className="text-button" onClick={onCancel}>Cancel</button></div>
  </form>;
}
