import {overview,commentSummary,pct,round} from './analytics.mjs';
import {retrieve} from './retrieval.mjs';

export function interpretQuestion(message, data, filters={}) {
  const q=message.toLowerCase();
  const explicit=data.teams.find(t=>q.includes(t.name.toLowerCase()));
  const site=data.sites.find(s=>[s.name,s.abbreviation,s.name.replace(' Public Schools','')].filter(Boolean).some(name=>new RegExp(`\\b${name.toLowerCase()}\\b`).test(q)));
  const window=q.match(/(?:last|past|trailing)\s+(3|6|12)\s+months/);
  const f={...filters,...(site?{siteId:site.id,teamId:''}:{}),...(explicit?{teamId:explicit.id,siteId:explicit.site_id}:{}),...(window?{months:Number(window[1])}:{})};
  let intent=/overview|summary|workforce|overall/.test(q)?'overview':'unsupported';
  if(/cause|causal|prove|guarantee|predict.*leave|who.*leave|flight.?risk/.test(q)) intent='limits';
  else if(/policy|guidance|playbook|document|gallup|hierarchy|definition/.test(q)) intent='guidance';
  else if(/create|build|recommend|action|interven|what.*do|plan/.test(q)) intent='plan';
  else if(/cost|saving|roi|budget|financial|money/.test(q)) intent='cost';
  else if(/correlat|driver|relationship|associat|relate/.test(q)) intent='drivers';
  else if(/feedback|comment|saying|voice/.test(q)) intent='feedback';
  else if(/trend|over time|improv|change|before|after/.test(q)) intent='trend';
  else if(/compare|which|priorit|attention|highest|worst|turnover|retention/.test(q)) intent='priority';
  else if(/recognition|resources|development|engagement|survey/.test(q)) intent='engagement';
  return {intent,filters:f};
}
export function answerQuestion(message,data,documents,filters={},interpretation=null) {
  const parsed=interpretation||interpretQuestion(message,data,filters);
  const f=parsed.filters;
  const o=overview(data,f), focus=o.teams.find(t=>!t.suppressed)||o.teams[0];
  const rows=o.teams.slice(0,6).map(t=>({team:t.name,turnover:pct(t.turnover),exits:t.exits,engagement:t.suppressed?'Withheld':round(t.engagement),focus:t.gaps[0]?.label||'More responses needed'}));
  const scope=f.teamId?focus?.name:(data.sites.find(s=>s.id===f.siteId)?.name||'District School Workforce');
  const period=`${f.months||12} months through September 2026`;
  let title='Workforce overview', paragraphs=[], tool='turnover', nextAction='teams';
  if(!focus) return {title:'No matching teams',paragraphs:['Select a team or district in the dataset.'],rows:[],sources:[],filters:f,intent:parsed.intent};
  switch(parsed.intent){
    case 'guidance': {
      const hits=retrieve(message,documents,3);
      return {title:'Relevant guidance',paragraphs:hits.length?hits.map(h=>h.text):['No relevant passage was found in the reference library. Add a document or ask about engagement interpretation, action planning, metric definitions or review routines.'],rows:[],sources:hits,filters:f,intent:parsed.intent,tool:'engagement',nextAction:'teams',focusTeamId:focus.id,scope,period};
    }
    case 'unsupported':
      title='Choose a workforce question';
      paragraphs=['I can compare teams, examine engagement and turnover trends, summarize feedback, show observed relationships, prepare an intervention, or estimate a retention scenario.','Try “Which teams need attention?” or “Recommend an action plan for Garrison Elementary School.” The data does not include revenue, individual survey identities or external company information.'];
      return {title,paragraphs,rows:[],sources:[],filters:f,intent:parsed.intent,tool:'turnover',nextAction:'teams',focusTeamId:focus.id,scope,period};
    case 'limits':
      title='What the evidence can establish';
      paragraphs=['The dataset supports team comparisons, observed associations and planning scenarios. It cannot prove that a particular engagement item caused turnover or identify which individual will leave.','Use team discussions to test possible explanations. A before-and-after intervention comparison is descriptive; a stronger evaluation would need an appropriate comparison group and control for staffing and demand.'];
      break;
    case 'plan':
      title=`An intervention for ${focus.name}`;
      paragraphs=focus.suppressed?['This team has too few survey respondents for a score-based intervention. Start with a listening session and broader participation.']: [`Discuss ${focus.gaps[0].label.toLowerCase()}: its latest item mean is ${focus.gaps[0].value.toFixed(2)}/5. The team has ${focus.exits} voluntary exits and ${pct(focus.turnover)} annualized turnover over ${period}. This is a conversation starting point, not a proven cause.`,`Confirm the concern and performance goal with employees. Enter available time, budget and authority to compare three actions and their implementation histories, record your choice, then schedule a delivery and outcome review. Fit is not a prediction of improvement.`];
      nextAction='plan';
      break;
    case 'cost':
      title='The financial case for retention';
      paragraphs=[`${scope} recorded ${o.exits} voluntary departures with $${Math.round(o.replacementCost).toLocaleString('en-US')} in estimated replacement costs over ${period}. The dataset uses 35% of salary as its planning multiplier.`,`Open the scenario calculator to change the assumed turnover reduction, replacement cost and program budget. It shows the annual gross benefit, net benefit and break-even reduction; these are assumptions, not predicted outcomes.`];
      nextAction='scenario';
      break;
    case 'drivers': {
      title='Engagement and turnover relationships';
      const driver=o.drivers.find(d=>d.r!=null);
      paragraphs=driver?[`${driver.label} has the most negative observed item-level relationship with turnover among the current comparisons (Pearson r=${driver.r.toFixed(2)}, n=${driver.n} teams with a full 12-month history).`,`This cross-sectional comparison uses the latest survey and trailing turnover. It is an association, not a causal model or a forecasting model. Unit type, staffing and labour-market conditions can explain part of the pattern.`]:['This selection has too few comparable teams to estimate a correlation. Select all districts or a larger district.'];
      nextAction='drivers';
      break;
    }
    case 'feedback': {
      title='What employees are describing';
      const comments=commentSummary(data,f.teamId);
      const counts={};for(const c of comments)if(c.sentiment==='Concern')counts[c.theme]=(counts[c.theme]||0)+1;
      const leading=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3);
      paragraphs=[leading.length?`The leading concern themes are ${leading.map(([t,n])=>`${t.toLowerCase()} (${n} comments)`).join(', ')} across the latest six months of available feedback.`:'No reportable feedback is available for this team.', 'Comment themes provide context, not a representative estimate of how many employees hold each view. Confirm the interpretation during a team conversation.'];
      nextAction='teams';
      break;
    }
    case 'trend': {
      title=`Trends for ${scope}`;
      tool='trends';
      const delta=o.previous.turnover==null?null:(o.turnover-o.previous.turnover)*100;
      paragraphs=[`${scope} has ${pct(o.turnover)} annualized turnover over ${period}${delta==null?'':`, ${Math.abs(delta).toFixed(1)} percentage points ${delta>=0?'higher':'lower'} than the preceding comparable window`}.`,`The engagement chart carries the last quarterly wave forward between survey dates. Monthly annualized exit rates can be noisy, especially for small teams. Review staffing and additional-duty hours alongside the trend.`];
      break;
    }
    case 'engagement':
      title='Engagement priorities';tool='engagement';
      paragraphs=[`The latest reportable engagement mean is ${o.engagement==null?'unavailable':o.engagement.toFixed(2)+'/5'}, based on ${o.respondents.toLocaleString()} respondents across ${o.reportingTeams} teams.`,`For ${focus.name}, the lowest observed items are ${focus.gaps.slice(0,3).map(g=>`${g.label.toLowerCase()} (${g.value.toFixed(2)})`).join(', ')||'withheld due to a small response count'}. Combine these item results with a relevant performance goal and the team's explanation.`];
      break;
    default:
      title='Where to focus first';
      paragraphs=[`${focus.name} is first in the current attention ranking: ${pct(focus.turnover)} annualized turnover, ${focus.exits} voluntary exits, and ${focus.suppressed?'a withheld engagement result':focus.engagement.toFixed(2)+'/5 engagement'}.`,`The ranking orders teams by turnover plus a transparent adjustment for engagement below 3.7. It is a worklist, not a statistical risk prediction. Open a team to review its history, staffing and employee feedback before creating a plan.`];
  }
  const sources=retrieve(message+' '+(focus.gaps[0]?.label||'')+' '+(parsed.intent==='plan'?'action owner goal':parsed.intent),documents,3);
  return {title,paragraphs,rows,sources,filters:f,intent:parsed.intent,tool,nextAction,focusTeamId:focus.id,scope,period};
}
