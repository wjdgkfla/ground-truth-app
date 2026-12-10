export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function csvText(rows){
  if(!rows.length)return '';
  const keys=Object.keys(rows[0]);
  const encode=v=>{
    let s=String(v??'');
    if(/^[=+@\-]/.test(s)&&typeof v!=='number')s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return [keys.map(encode).join(','),...rows.map(r=>keys.map(k=>encode(r[k])).join(','))].join('\r\n');
}
export function calendarText(plan){
  const esc=v=>String(v).replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
  const actions=plan.actions.filter(a=>a.status!=='Done'&&/^\d{4}-\d{2}-\d{2}$/.test(a.dueDate));
  if(plan.reviewDue)actions.push({id:`${plan.id}-review`,dueDate:plan.reviewDue,task:`Implementation review: ${plan.title}`,owner:'School leader',measure:'Delivery, employee feedback, barriers and continue / adapt / stop decision'});
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ground Truth//School Workforce Actions//EN','CALSCALE:GREGORIAN'];
  for(const a of actions){
    const day=a.dueDate.replaceAll('-','');
    const next=new Date(new Date(a.dueDate+'T12:00:00Z').getTime()+86400000).toISOString().slice(0,10).replaceAll('-','');
    lines.push('BEGIN:VEVENT',`UID:${esc(a.id)}@groundtruth.meridian`,`DTSTAMP:20261014T120000Z`,`DTSTART;VALUE=DATE:${day}`,`DTEND;VALUE=DATE:${next}`,`SUMMARY:${esc(a.task)}`,`DESCRIPTION:${esc(`Team: ${plan.teamName}\nOwner: ${a.owner}\nMeasure: ${a.measure}`)}`,'END:VEVENT');
  }
  return lines.concat('END:VCALENDAR').join('\r\n')+'\r\n';
}
export function briefHtml({scope,metrics,teams,plans,assumptions,scenarioResult}){
  const e=escapeHtml, pct=v=>v==null?'Unavailable':`${(v*100).toFixed(1)}%`, money=v=>`${Math.round(v)<0?'-':''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${e(scope)} Leadership Brief</title><style>body{font:15px/1.6 system-ui;color:#203b43;max-width:940px;margin:50px auto;padding:20px}h1{font-size:36px}h2{margin-top:32px;color:#126f64}.brand{letter-spacing:3px;font-weight:800;color:#126f64}table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:10px;text-align:left;border-bottom:1px solid #dae3df}th{background:#f1f5f2}.muted{color:#657874}button{padding:10px 20px;border:0;background:#126f64;color:white;border-radius:8px}@media print{body{margin:0;padding:0}button{display:none}tr{break-inside:avoid}}</style><body><div class="brand">GROUND TRUTH / COLUMBIA DISTRICT SCHOOL WORKFORCE</div><h1>${e(scope)} leadership brief</h1><p><strong>Demonstration only — synthetic workforce data; not official district statistics or an endorsement. Staff groups are fictional samples, not district-wide totals.</strong></p><p class="muted">${metrics.months}-month operating window through August 2026. Engagement: latest reportable survey waves.</p><button onclick="window.print()">Print / Save as PDF</button><h2>Workforce position</h2><table><tr><th>Measure</th><th>Result</th><th>Basis</th></tr><tr><td>Annualized voluntary turnover</td><td>${pct(metrics.turnover)}</td><td>${metrics.exits} voluntary ${metrics.exits===1?'exit':'exits'}; ${metrics.averageHeadcount.toFixed(1)} average staff; ${metrics.months} months</td></tr><tr><td>Engagement</td><td>${metrics.engagement?.toFixed(2)??'Unavailable'}/5</td><td>${metrics.respondents} respondents across ${metrics.reportingTeams} reportable ${metrics.reportingTeams===1?'team':'teams'}</td></tr><tr><td>Additional-duty hours rate</td><td>${pct(metrics.overtime)}</td><td>Additional-duty hours / scheduled hours</td></tr><tr><td>Estimated replacement cost</td><td>${money(metrics.replacementCost)}</td><td>35% salary planning assumption for departures</td></tr></table><h2>Teams to review</h2><table><tr><th>Team</th><th>Turnover</th><th>Exits</th><th>Engagement</th><th>Focus area</th></tr>${teams.slice(0,6).map(t=>`<tr><td>${e(t.name)}</td><td>${pct(t.turnover)}</td><td>${t.exits}</td><td>${t.suppressed?'Withheld':t.engagement.toFixed(2)}</td><td>${e(t.focus?.label||'More responses needed')}</td></tr>`).join('')}</table><h2>Agreed actions</h2>${plans.length?plans.map(p=>`<h3>${e(p.teamName)}: ${e(p.title)}</h3><p>${e(p.notes)}</p>${decisionHtml(p)}<table><tr><th>Action</th><th>Owner</th><th>Due</th><th>Status</th><th>Measure</th></tr>${p.actions.map(a=>`<tr><td>${e(a.task)}</td><td>${e(a.owner)}</td><td>${e(a.dueDate)}</td><td>${e(a.status)}</td><td>${e(a.measure)}</td></tr>`).join('')}</table>`).join(''):'<p>No saved plans in this selection. Agree the priority with employees before finalizing an intervention.</p>'}${scenarioResult?`<h2>Retention planning scenario</h2><p>Assumptions: ${assumptions.reductionPoints} percentage-point annual turnover reduction; ${money(assumptions.costPerExit)} per avoided departure; ${money(assumptions.programCost)} program budget.</p><p>Estimated annual separations avoided: ${scenarioResult.avoided.toFixed(1)}. Gross benefit: ${money(scenarioResult.gross)}. Net benefit: ${money(scenarioResult.net)}.</p><p class="muted">This is an editable scenario, not a forecast or a causal estimate.</p>`:''}<h2>Interpretation and follow-up</h2><p>Use a team conversation to test possible explanations, assign three or four immediate actions, and review completion and impact regularly. Engagement differences and turnover associations do not establish causality. Staffing, demand, unit type and labor-market conditions may explain part of the pattern.</p><p class="muted">Guidance: Gallup Employee Engagement Hierarchy (pp.1–2); Interpreting Your Engagement Results (pp.1–2); State of the Team Conversation Outline (pp.1–2); Five Signs of an Effective Team Conversation (pp.1–2). Metrics follow Demo Analytics Definitions.</p></body></html>`;
}

function decisionHtml(p){
  const e=escapeHtml;
  return `${p.assessment?`<p><strong>Team concern:</strong> ${e(p.assessment.concern)}<br><strong>Goal:</strong> ${e(p.assessment.goal)}<br><strong>Context:</strong> ${e(p.assessment.change)}; ${e(p.assessment.minutes)} minutes/week; $${e(p.assessment.budget)}; ${p.assessment.authority==='site'?'district sponsor approved':'school leader authority'}.<br><strong>Choice rationale:</strong> ${e(p.decision.rationale)}</p><p><strong>Alternatives considered:</strong> ${p.decision.alternatives.map(a=>`${e(a.title)}: ${e(a.reason)}`).join('; ')}</p>`:''}<p>Next implementation review: ${e(p.reviewDue||'Not scheduled')}</p>${(p.reviews||[]).map(r=>`<p><strong>${e(r.date)} · ${e(r.nextStep)}</strong><br>${e(r.delivered)}/${e(r.planned)} ${r.planned===1?'session':'sessions'} delivered; ${e(r.completedActions)}/${e(r.totalActions)} actions complete. ${e(sentence(r.feedback))}<br>Barrier: ${e(sentence(r.barrier))} Next review: ${e(r.nextDate)}.</p>`).join('')}`;
}

// Plain-language "what we tried and what changed" for each plan that has at least one review. Built only from the
// plan's own record (actions, reviews), so it needs no model and never claims the actions caused a change.
// Typed text may or may not end in punctuation; give it exactly one.
export const sentence=s=>{const t=String(s??'').trim();return /[.!?…]$/.test(t)?t:`${t}.`;};
export function impactStory(plans){
  return plans.filter(p=>p.reviews?.length).map(p=>{
    const r=p.reviews.at(-1),sum=k=>p.reviews.reduce((n,x)=>n+x[k],0),done=p.actions.filter(a=>a.status==='Done').length;
    const paragraphs=[
      `${p.teamName} chose “${p.title}” to work on ${p.theme.toLowerCase()}.${p.assessment?.goal?` Goal: ${p.assessment.goal}`:''}`,
      `Across ${p.reviews.length} ${p.reviews.length===1?'review':'reviews'}, ${sum('delivered')} of ${sum('planned')} planned ${sum('planned')===1?'session':'sessions'} ${sum('delivered')===1?'was':'were'} delivered, and ${done} of ${p.actions.length} ${p.actions.length===1?'action is':done===1?'actions is':'actions are'} complete.`,
      `At the latest review (${r.date}) staff said: “${r.feedback}”${/[.!?…]$/.test(r.feedback.trim())?'':'.'}${r.barrier&&r.barrier!=='None reported'?` The barrier named was: ${sentence(r.barrier)}`:''}`,
      `Decision: ${r.nextStep}. Next review ${r.nextDate}.`,
    ];
    return {id:p.id,team:p.teamName,title:p.title,paragraphs};
  });
}
