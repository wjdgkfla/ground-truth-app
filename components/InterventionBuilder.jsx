'use client';
import {useState} from 'react';
import {X,ArrowRight,ArrowLeft,CheckCircle2} from 'lucide-react';
import {compareOptions,comparableHistory,createDecisionPlan,observedWindows} from '../lib/interventions.mjs';
import {pct} from '../lib/analytics.mjs';

function History({data,team,option}){
  const records=comparableHistory(data,team,option);
  return <details className="history-examples"><summary>{records.length} implementation examples · inspect context & results</summary><p className="small muted">Matched by action. Unit and team size help assess relevance. These observations do not estimate what this action caused.</p>{records.map(h=>{
    const w=observedWindows(data,h);
    return <article key={h.id}><strong>{h.team_name} · {h.status}</strong><p>{h.sameUnit?'Same unit type':'Different unit type'} · {h.similarSize?'Similar team size':'Different team size'} · {h.headcount} staff · {h.change}</p><p>{h.delivered_sessions}/{h.planned_sessions} sessions delivered. {h.barrier}</p><p>{h.baseline_month} → {h.followup_month}: item {w.before?.toFixed(2)??'withheld'} → {w.after?.toFixed(2)??'withheld'}/5 ({w.beforeRespondents??'—'} → {w.afterRespondents??'—'} respondents); quarterly turnover, annualized {pct(w.beforeTurnover)} → {pct(w.afterTurnover)}.</p><p className="small muted">Separate three-month operating windows. Staffing and demand may also explain changes. Decision: {h.followup_decision}.</p></article>;
  })}{!records.length&&<p>No implementation history for this option. Use guidance and a monitored pilot.</p>}</details>;
}
export default function InterventionBuilder({data,teams,initialTeamId,initialTheme,onClose,onSave}){
  const [teamId,setTeamId]=useState(initialTeamId),[theme,setTheme]=useState(initialTheme),[step,setStep]=useState(1);
  const [context,setContext]=useState({concern:'',change:'No major change reported',minutes:30,budget:500,authority:'manager',goal:'',teamAgreed:false});
  const [choice,setChoice]=useState(''),[rationale,setRationale]=useState(''),[error,setError]=useState('');
  const team=teams.find(t=>t.id===teamId),options=compareOptions(theme,context);
  const set=(key,value)=>setContext(c=>({...c,[key]:value}));
  function save(e){e.preventDefault();try{onSave(createDecisionPlan(team,theme,context,choice,rationale,data.organization.planning_date));}catch(e){setError(e.message);}}
  return <div className="modal-backdrop" onClick={onClose}><section className="modal intervention-modal" role="dialog" aria-modal="true" aria-labelledby="plan-title" onClick={e=>e.stopPropagation()}>
    <button className="close-button" aria-label="Close plan dialog" onClick={onClose}><X size={20}/></button>
    <div className="eyebrow">{step===1?'1 / 2 · UNDERSTAND THE SITUATION':'2 / 2 · CHOOSE & COMMIT'}</div><h2 id="plan-title">{step===1?'What would help this team?':'Compare realistic next steps'}</h2>
    {step===1?<form onSubmit={e=>{e.preventDefault();setError('');setStep(2);}}>
      <p>A score starts the conversation. Confirm one priority with employees, then check what you can deliver.</p>
      <div className="form-pair"><label>Team<select value={teamId} onChange={e=>{setTeamId(e.target.value);setTheme(teams.find(t=>t.id===e.target.value)?.gaps[0]?.label||'Resources');set('teamAgreed',false);}}>{teams.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label><label>One engagement priority<select value={theme} onChange={e=>{setTheme(e.target.value);set('teamAgreed',false);}}>{data.items.map(i=><option key={i.code}>{i.label}</option>)}</select></label></div>
      <p className="context-evidence">{team.suppressed?'Survey scores are withheld. Use a team listening conversation to choose the priority.':`${theme}: ${team.gaps.find(g=>g.label===theme)?.value?.toFixed(2)??'—'}/5 · ${team.respondents} respondents.`} Staffing {pct(team.staffing)} · overtime {pct(team.overtime)}. No score-based cause is assumed.</p>
      <label>What did the team say needs to change?<textarea required maxLength={1000} value={context.concern} onChange={e=>set('concern',e.target.value)} placeholder="For example: night staff cannot find shared equipment at handoff." rows={2}/></label>
      <div className="form-pair"><label>Recent operating context<select value={context.change} onChange={e=>set('change',e.target.value)}>{['No major change reported','New manager','Team turnover or new hires','Higher service demand','Shift or workflow change','Mission or priorities unclear'].map(v=><option key={v}>{v}</option>)}</select></label><label>Decision authority<select value={context.authority} onChange={e=>set('authority',e.target.value)}><option value="manager">Team manager</option><option value="site">Site sponsor approval secured</option></select></label></div>
      <div className="form-pair"><label>Available manager minutes / week<input type="number" required min="0" max="600" value={context.minutes} onChange={e=>set('minutes',e.target.value===''?'':Number(e.target.value))}/></label><label>Available budget ($)<input type="number" required min="0" max="100000" value={context.budget} onChange={e=>set('budget',e.target.value===''?'':Number(e.target.value))}/></label></div>
      <label>Performance goal & how you will check it<input required maxLength={500} value={context.goal} onChange={e=>set('goal',e.target.value)} placeholder="Reduce equipment search delays; review weekly barrier resolution time."/></label>
      <label className="check-label"><input type="checkbox" required checked={context.teamAgreed} onChange={e=>set('teamAgreed',e.target.checked)}/>Employees discussed and agreed this priority.</label>
      <button className="button primary wide" type="submit">Compare actions <ArrowRight size={16}/></button>
    </form>:<form onSubmit={save}>
      <p><strong>{team.name} · {theme}</strong><br/>{context.minutes} minutes/week · ${context.budget} budget · {context.authority==='site'?'Site sponsor approved':'Manager authority'}</p>
      <p className="small muted">Fit uses three explicit requirements: time, budget and authority. Alignment comes from your agreed priority. Guidance supports the conversation and review process; these action designs are Meridian playbooks, with no promised score increase.</p>
      <div className="option-list">{options.map(option=><article key={option.id} className={`option-card ${choice===option.id?'chosen':''}`}>
        <label className="option-choice"><input type="radio" name="intervention" value={option.id} required disabled={!option.feasible} checked={choice===option.id} onChange={()=>setChoice(option.id)}/><strong>{option.title}</strong></label>
        <p>{option.task}</p><div className="option-requirements"><span>{option.minutes} min/week</span><span>${option.budget}</span><span>{option.authority==='site'?'Site sponsor':'Manager-owned'}</span></div>
        <p className={option.feasible?'fit-ready':'fit-blocked'}>{option.feasible?<><CheckCircle2 size={14}/> Within stated capacity and authority</>:option.reasons.join(' · ')}</p>
        <History data={data} team={team} option={option}/>
      </article>)}</div>
      <label>Why this action instead of the alternatives?<textarea required maxLength={1000} rows={2} value={rationale} onChange={e=>setRationale(e.target.value)} placeholder="Record the tradeoff: capacity, employee preference, access across shifts and why other options can wait."/></label>
      {error&&<p role="alert" className="error">{error}</p>}
      <div className="builder-actions"><button type="button" className="button" onClick={()=>setStep(1)}><ArrowLeft size={14}/> Edit context</button><button type="submit" className="button primary" disabled={!options.some(o=>o.id===choice&&o.feasible)}>Create agreed plan <ArrowRight size={14}/></button></div>
      <p className="small muted">Guidance: State of the Team Conversation Outline, pp. 1–2; Five Signs of an Effective Team Conversation, pp. 1–2. The plan includes a 30-day implementation review and a 60-day outcome check.</p>
    </form>}
  </section></div>;
}
