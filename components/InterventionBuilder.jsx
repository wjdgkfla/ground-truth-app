'use client';
import HandbookDraft from './HandbookDraft.jsx';
import {useState} from 'react';
import {X,ArrowRight,ArrowLeft,CheckCircle2,Sparkles} from 'lucide-react';
import {compareOptions,comparableHistory,createDecisionPlan,observedWindows} from '../lib/interventions.mjs';
import {pct} from '../lib/analytics.mjs';

function History({data,team,option,lockTeamId}){
  const records=comparableHistory(data,team,option,lockTeamId);
  return <details className="history-examples"><summary>{records.length} implementation examples · inspect context & results</summary><p className="small muted">Matched by action. Staff group and team size help assess relevance. These observations do not estimate what this action caused.</p>{records.map(h=>{
    const w=observedWindows(data,h);
    return <article key={h.id}><strong>{h.team_name} · {h.status}</strong><p>{h.sameUnit?'Same staff-group type':'Different staff-group type'} · {h.similarSize?'Similar team size':'Different team size'} · {h.headcount} staff · {h.change}</p><p>{h.delivered_sessions}/{h.planned_sessions} sessions delivered. {h.barrier}</p><p>{h.baseline_month} → {h.followup_month}: item {w.before?.toFixed(2)??'withheld'} → {w.after?.toFixed(2)??'withheld'}/5 ({w.beforeRespondents??'—'} → {w.afterRespondents??'—'} respondents); quarterly turnover, annualized {pct(w.beforeTurnover)} → {pct(w.afterTurnover)}.</p><p className="small muted">Separate three-month operating windows. Staffing and demand may also explain changes. Decision: {h.followup_decision}.</p></article>;
  })}{!records.length&&<p>No implementation history for this option. Use guidance and a monitored pilot.</p>}</details>;
}
export default function InterventionBuilder({documents=[],onUpload,data,teams,initialTeamId,initialTheme,today,draft=null,lockTeamId='',onClose,onSave}){
  const [teamId,setTeamId]=useState(initialTeamId),[theme,setTheme]=useState(initialTheme),[step,setStep]=useState(draft?2:1);
  const [context,setContext]=useState(draft?.context||{concern:'',change:'No major change reported',minutes:30,budget:500,authority:'manager',goal:'',teamAgreed:false});
  const [choice,setChoice]=useState(draft?.choice||''),[rationale,setRationale]=useState(draft?.rationale||''),[error,setError]=useState('');
  const [pm,setPm]=useState(null),[pmBusy,setPmBusy]=useState(false),[pmError,setPmError]=useState(null),[pmAdded,setPmAdded]=useState(false);
  const team=teams.find(t=>t.id===teamId),options=compareOptions(theme,context);
  const set=(key,value)=>setContext(c=>({...c,[key]:value}));
  async function runPremortem(){
    setPmBusy(true);setPmError(null);setPm(null);setPmAdded(false);
    try{
      const {concern,goal,minutes,budget,authority}=context;
      const response=await fetch('/api/plan-premortem',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({teamId,theme,optionId:choice,concern,goal,minutes,budget,authority,rationale})});
      const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error||'The pre-mortem could not be run.'),{needsKey:result.needsKey});
      setPm(result.items);
    }catch(e){setPmError({text:e.message,needsKey:e.needsKey});}finally{setPmBusy(false);}
  }
  function addRisks(){setRationale(r=>(r.trim()+'\n\nRisks to watch: '+pm.map((x,i)=>`${i+1}) ${x.risk} Fix: ${x.fix}`).join(' ')).trim().slice(0,1000));setPmAdded(true);}
  function save(e){e.preventDefault();try{onSave(createDecisionPlan(team,theme,context,choice,rationale,today));}catch(e){setError(e.message);}}
  return <div className="modal-backdrop" onClick={onClose}><section className="modal intervention-modal" role="dialog" aria-modal="true" aria-labelledby="plan-title" onClick={e=>e.stopPropagation()}>
    <button className="close-button" aria-label="Close plan dialog" onClick={onClose}><X size={20}/></button>
    <div className="eyebrow">{step===1?'1 / 2 · UNDERSTAND THE SITUATION':'2 / 2 · CHOOSE & COMMIT'}</div><h2 id="plan-title">{step===1?'What would help this staff group?':'Compare realistic next steps'}</h2>
    {step===1?<form onSubmit={e=>{e.preventDefault();setError('');setStep(2);}}>
      <p>Start with a staff conversation. Agree one priority—such as planning time, mentoring or workload—and check what your school or district can support.</p>
      <div className="form-pair"><label>Team<select value={teamId} onChange={e=>{setTeamId(e.target.value);setTheme(teams.find(t=>t.id===e.target.value)?.focus?.label||'Resources');set('teamAgreed',false);}}>{teams.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label><label>One engagement priority<select value={theme} onChange={e=>{setTheme(e.target.value);set('teamAgreed',false);}}>{data.items.map(i=><option key={i.code}>{i.label}</option>)}</select></label></div>
      <p className="context-evidence">{team.suppressed?'Survey scores are withheld. Use a team listening conversation to choose the priority.':`${theme}: ${team.gaps.find(g=>g.label===theme)?.value?.toFixed(2)??'—'}/5 · ${team.respondents} respondents.`} Staffing {pct(team.staffing)} · additional-duty hours {pct(team.overtime)}. No score-based cause is assumed.</p>
      <label>What did the team say needs to change?<textarea required maxLength={1000} value={context.concern} onChange={e=>set('concern',e.target.value)} placeholder="For example: teachers lose planning time when substitute coverage is unavailable." rows={2}/></label>
      <div className="form-pair"><label>Recent operating context<select value={context.change} onChange={e=>set('change',e.target.value)}>{['No major change reported','New manager','Team turnover or new hires','Higher student-support demand','Schedule or workflow change','Mission or priorities unclear'].map(v=><option key={v}>{v}</option>)}</select></label><label>Decision authority<select value={context.authority} onChange={e=>set('authority',e.target.value)}><option value="manager">School or team leader</option><option value="site">District sponsor approval secured</option></select></label></div>
      <div className="form-pair"><label>Available school or team leader minutes / week<input type="number" required min="0" max="600" value={context.minutes} onChange={e=>set('minutes',e.target.value===''?'':Number(e.target.value))}/></label><label>Available budget ($)<input type="number" required min="0" max="100000" value={context.budget} onChange={e=>set('budget',e.target.value===''?'':Number(e.target.value))}/></label></div>
      <label>Staff-support goal & how you will check it<input required maxLength={500} value={context.goal} onChange={e=>set('goal',e.target.value)} placeholder="Protect two planning periods each week; review missed periods and staff feedback monthly."/></label>
      <label className="check-label"><input type="checkbox" required checked={context.teamAgreed} onChange={e=>set('teamAgreed',e.target.checked)}/>Employees discussed and agreed this priority.</label>
      <button className="button primary wide" type="submit">Compare actions <ArrowRight size={16}/></button>
    </form>:<form onSubmit={save}>
      {draft&&<div className="context-evidence"><strong>Drafted by the AI analyst from your conversation.</strong> Check it, edit anything, then confirm below.<br/>Concern: {context.concern}<br/>Goal: {context.goal}<br/><small>Time ({context.minutes} min/week), budget (${context.budget}) and authority are starting assumptions, not facts about your school. Use "Edit context" to change them.</small></div>}
      <p><strong>{team.name} · {theme}</strong><br/>{context.minutes} minutes/week · ${context.budget} budget · {context.authority==='site'?'District sponsor approved':'Manager authority'}</p>
      <p className="small muted">Fit uses three explicit requirements: time, budget and authority. Alignment comes from your agreed priority. Guidance supports the conversation and review process; these action designs are illustrative school-workforce playbooks, with no promised score increase.</p>
      <HandbookDraft key={documents.length} documents={documents} onUpload={onUpload} theme={theme} context={context} options={options} onChoose={setChoice}/>
      <div className="option-list">{options.map(option=><article key={option.id} className={`option-card ${choice===option.id?'chosen':''}`}>
        <label className="option-choice"><input type="radio" name="intervention" value={option.id} required disabled={!option.feasible} checked={choice===option.id} onChange={()=>setChoice(option.id)}/><strong>{option.title}</strong></label>
        <p>{option.task}</p><div className="option-requirements"><span>{option.minutes} min/week</span><span>${option.budget}</span><span>{option.authority==='site'?'District sponsor':'Manager-owned'}</span></div>
        <p className={option.feasible?'fit-ready':'fit-blocked'}>{option.feasible?<><CheckCircle2 size={14}/> Within stated capacity and authority</>:option.reasons.join(' · ')}</p>
        <History data={data} team={team} option={option} lockTeamId={lockTeamId}/>
      </article>)}</div>
      <label>Why this action instead of the alternatives?<textarea required maxLength={1000} rows={2} value={rationale} onChange={e=>setRationale(e.target.value)} placeholder="Record the tradeoff: capacity, employee preference, access across staff groups and why other options can wait."/></label>
      <div className="premortem"><div className="advice-head"><div><strong>How could this fail?</strong><p className="small muted">Optional. The AI names the three most likely reasons this plan fails for this school, each with a quick fix. Only the plan text is sent, never survey data.</p></div><button type="button" className="button" onClick={runPremortem} disabled={pmBusy||!options.some(o=>o.id===choice&&o.feasible)}><Sparkles size={14}/> {pmBusy?'Thinking…':'Check how this could fail'}</button></div>
        {!options.some(o=>o.id===choice&&o.feasible)&&<p className="small muted">Choose an action above first.</p>}
        {pmError&&<p role="alert" className="error">{pmError.text}{pmError.needsKey&&<> <a href="/settings">Open AI settings</a></>}</p>}
        {pm&&<article className="advice-card"><ol>{pm.map((x,i)=><li key={i}><strong>{x.risk}</strong><br/>Quick fix: {x.fix}</li>)}</ol><div className="builder-actions"><button type="button" className="button" onClick={addRisks} disabled={pmAdded}>{pmAdded?'Added to your rationale':'Add these to my rationale'}</button></div></article>}
      </div>
      {draft&&<label className="check-label"><input type="checkbox" required checked={context.teamAgreed} onChange={e=>set('teamAgreed',e.target.checked)}/>Employees discussed and agreed this priority.</label>}
      {error&&<p role="alert" className="error">{error}</p>}
      <div className="builder-actions"><button type="button" className="button" onClick={()=>setStep(1)}><ArrowLeft size={14}/> Edit context</button><button type="submit" className="button primary" disabled={!options.some(o=>o.id===choice&&o.feasible)}>Create agreed plan <ArrowRight size={14}/></button></div>
      <p className="small muted">Guidance: State of the Team Conversation Outline, pp. 1–2; Five Signs of an Effective Team Conversation, pp. 1–2. The plan includes a 30-day implementation review and a 60-day outcome check.</p>
    </form>}
  </section></div>;
}
