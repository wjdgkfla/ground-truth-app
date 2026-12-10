// Leadership brief as a real PDF (same content as briefHtml in exports.mjs). jsPDF is loaded on demand so it stays out of the page bundle.
import {impactStory,sentence} from './exports.mjs';
async function kit(){
  const [{jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
  const doc=new jsPDF({unit:'pt',format:'letter'}),W=doc.internal.pageSize.getWidth(),M=48,TEXT=[32,59,67],GREEN=[18,111,100];
  let y=M;
  const room=h=>{if(y+h>doc.internal.pageSize.getHeight()-M){doc.addPage();y=M;}};
  const para=(s,{size=10,bold=false,color=TEXT,gap=8}={})=>{doc.setFont('helvetica',bold?'bold':'normal').setFontSize(size).setTextColor(...color);const lines=doc.splitTextToSize(String(s),W-2*M);room(lines.length*size*1.35);doc.text(lines,M,y+size);y+=lines.length*size*1.35+gap;};
  const heading=s=>{y+=10;para(s,{size:14,bold:true,color:GREEN,gap:6});};
  const table=(head,body)=>{autoTable(doc,{startY:y,head:[head],body,margin:{left:M,right:M},styles:{fontSize:9,textColor:TEXT,cellPadding:5},headStyles:{fillColor:[241,245,242],textColor:TEXT},theme:'plain'});y=doc.lastAutoTable.finalY+10;};
  const plan=p=>{
    para(`${p.teamName}: ${p.title}`,{size:11,bold:true,gap:4});
    if(p.notes)para(p.notes);
    if(p.assessment)para(`Team concern: ${p.assessment.concern}\nGoal: ${p.assessment.goal}\nContext: ${p.assessment.change}; ${p.assessment.minutes} minutes/week; $${p.assessment.budget}; ${p.assessment.authority==='site'?'district sponsor approved':'school leader authority'}.\nChoice rationale: ${p.decision.rationale}\nAlternatives considered: ${p.decision.alternatives.map(a=>`${a.title}: ${a.reason}`).join('; ')}`);
    para(`Next implementation review: ${p.reviewDue||'Not scheduled'}`);
    for(const r of p.reviews||[])para(`${r.date} · ${r.nextStep}: ${r.delivered}/${r.planned} ${r.planned===1?'session':'sessions'} delivered; ${r.completedActions}/${r.totalActions} actions complete. ${sentence(r.feedback)} Barrier: ${sentence(r.barrier)} Next review: ${r.nextDate}.`);
    table(['Action','Owner','Due','Status','Measure'],p.actions.map(a=>[a.task,a.owner,a.dueDate,a.status,a.measure]));
  };
  return {para,heading,table,plan,blob:()=>doc.output('blob')};
}
export async function plansPdf({scope,plans}){
  const {para,plan,blob}=await kit();
  para('GROUND TRUTH / COLUMBIA DISTRICT SCHOOL WORKFORCE',{size:9,bold:true,color:[18,111,100],gap:4});
  para(`${scope} action plans`,{size:24,bold:true,gap:10});
  para('Demonstration only: synthetic workforce data; not official district statistics.',{bold:true});
  if(!plans.length)para('No saved plans in this selection.');
  for(const p of plans){para(' ',{gap:6});plan(p);}
  return blob();
}
export async function briefPdf({scope,metrics,teams,plans,assumptions,scenarioResult}){
  const {para,heading,table,plan,blob}=await kit();
  const pct=v=>v==null?'Unavailable':`${(v*100).toFixed(1)}%`,money=v=>`${Math.round(v)<0?'-':''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
  para('GROUND TRUTH / COLUMBIA DISTRICT SCHOOL WORKFORCE',{size:9,bold:true,color:[18,111,100],gap:4});
  para(`${scope} leadership brief`,{size:24,bold:true,gap:10});
  para('Demonstration only: synthetic workforce data; not official district statistics or an endorsement.',{bold:true});
  para(`${metrics.months}-month operating window through August 2026. Engagement: latest reportable survey waves.`,{color:[101,120,116]});
  heading('Workforce position');
  table(['Measure','Result','Basis'],[
    ['Annualized voluntary turnover',pct(metrics.turnover),`${metrics.exits} voluntary ${metrics.exits===1?'exit':'exits'}; ${Math.round(metrics.averageHeadcount).toLocaleString('en-US')} average staff; ${metrics.months} months`],
    ['Engagement',`${metrics.engagement?.toFixed(2)??'Unavailable'}/5`,`${metrics.respondents} respondents across ${metrics.reportingTeams} reportable ${metrics.reportingTeams===1?'team':'teams'}`],
    ...(metrics.overtime==null?[]:[['Additional-duty hours rate',pct(metrics.overtime),'Additional-duty hours / scheduled hours']]),
    ['Estimated replacement cost',money(metrics.replacementCost),'35% salary planning assumption for departures']]);
  heading('Teams to review');
  table(['Team','Turnover','Exits','Engagement','Focus area'],teams.slice(0,6).map(t=>[t.name,pct(t.turnover),t.exits,t.suppressed?'Withheld':t.engagement.toFixed(2),t.focus?.label||'More responses needed']));
  heading('Agreed actions');
  if(!plans.length)para('No saved plans in this selection. Agree the priority with employees before finalizing an intervention.');
  for(const p of plans)plan(p);
  if(scenarioResult){
    heading('Retention planning scenario');
    para(`Assumptions: ${assumptions.reductionPoints} percentage-point annual turnover reduction; ${money(assumptions.costPerExit)} per avoided departure; ${money(assumptions.programCost)} program budget.`);
    para(`Estimated annual separations avoided: ${scenarioResult.avoided.toFixed(1)}. Gross benefit: ${money(scenarioResult.gross)}. Net benefit: ${money(scenarioResult.net)}.`);
    para('This is an editable scenario, not a forecast or a causal estimate.',{color:[101,120,116]});
  }
  const stories=impactStory(plans);
  if(stories.length){
    heading('What we tried and what changed');
    for(const s of stories){para(`${s.team}: ${s.title}`,{size:11,bold:true,gap:4});for(const t of s.paragraphs)para(t,{gap:5});}
    para('This describes what was done and what staff reported. It does not show that the actions caused any change.',{color:[101,120,116]});
  }
  heading('Interpretation and follow-up');
  para('Use a team conversation to test possible explanations, assign three or four immediate actions, and review completion and impact regularly. Engagement differences and turnover associations do not establish causality. Staffing, demand, unit type and labor-market conditions may explain part of the pattern.');
  para('Guidance: Gallup Employee Engagement Hierarchy (pp.1-2); Interpreting Your Engagement Results (pp.1-2); State of the Team Conversation Outline (pp.1-2); Five Signs of an Effective Team Conversation (pp.1-2). Metrics follow Demo Analytics Definitions.',{color:[101,120,116]});
  return blob();
}
