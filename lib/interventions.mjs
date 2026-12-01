import {sentence} from './exports.mjs';
import catalog from '../data/interventions.json' with {type:'json'};
import {createPlan,monthShift} from './analytics.mjs';

export const needs=catalog;
const requirements=[{minutes:10,budget:0,authority:'manager'}, {minutes:30,budget:350,authority:'manager'}, {minutes:60,budget:1800,authority:'site'}];
export function optionsFor(theme){
  const need=needs.find(n=>n.theme===theme);
  return need?need.options.map(([title,task],i)=>({id:`${need.code}-${i+1}`,code:need.code,theme,title,task,...requirements[i]})):[];
}
export function compareOptions(theme,context){
  return optionsFor(theme).map(option=>{
    const reasons=[];
    if(!Number.isFinite(context.minutes)||context.minutes<option.minutes)reasons.push(`Needs ${option.minutes} school leader minutes per week`);
    if(!Number.isFinite(context.budget)||context.budget<option.budget)reasons.push(`Needs $${option.budget.toLocaleString()} available budget`);
    if(option.authority==='site'&&context.authority!=='site')reasons.push('Needs district sponsor approval');
    return {...option,feasible:!reasons.length,reasons};
  });
}
export function comparableHistory(data,team,option,lockTeamId=''){
  // Match the action, then prefer similar operating context. Never pool this into an efficacy estimate.
  // A principal (lockTeamId) sees only their own school's history.
  return (data.interventions||[]).filter(h=>h.option_id===option.id&&(!lockTeamId||h.team_id===lockTeamId)).map(h=>({...h,
    sameUnit:h.unit===team.unit,
    similarSize:Math.abs(h.headcount-team.averageHeadcount)<=Math.max(10,team.averageHeadcount*.3),
  })).sort((a,b)=>(Number(b.sameUnit)+Number(b.similarSize))-(Number(a.sameUnit)+Number(a.similarSize)));
}
export function createDecisionPlan(team,theme,context,optionId,rationale,startDate){
  const options=compareOptions(theme,context),option=options.find(o=>o.id===optionId);
  if(!option?.feasible)throw new Error('Choose an action within your time, budget and authority.');
  if(!context.concern?.trim()||!context.goal?.trim()||!rationale?.trim()||!context.teamAgreed)throw new Error('Record the concern, goal, team agreement and choice rationale.');
  const plan=createPlan(team,theme,startDate);
  const tasks=[
    ['Confirm the team priority, success measure and access across staff groups',7,'Team agreement and participation approach recorded'],
    [option.task,14,'Routine launch date and weekly implementation log'],
    ['Check delivery and barriers with employees; adjust the routine if needed',30,'Sessions delivered / planned; employee feedback and barriers'],
    [`Review ${theme.toLowerCase()} and the performance goal with staffing and demand context`,60,'Next reportable survey, operating window and continue / adapt / stop decision'],
  ];
  return {...plan,title:option.title,assessment:{...context},decision:{optionId,title:option.title,rationale:rationale.trim(),alternatives:options.filter(o=>o.id!==optionId).map(o=>({id:o.id,title:o.title,reason:o.feasible?'Feasible alternative; the school leader preferred the selected approach':o.reasons.join('; ')}))},
    reviewDue:addDays(startDate,30),reviews:[],actions:tasks.map(([task,days,measure],i)=>({...plan.actions[i],task,measure,owner:option.authority==='site'&&i===1?'District sponsor':team.manager,dueDate:addDays(startDate,days)}))};
}
export function addDays(date,days){return new Date(new Date(date+'T12:00:00Z').getTime()+days*86400000).toISOString().slice(0,10);}
export const validPlanDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
function withReviews(plan,reviews){
  const ordered=[...reviews].sort((a,b)=>a.date.localeCompare(b.date));
  return {...plan,reviews:ordered,reviewDue:ordered.at(-1).nextDate};
}
export function recordReview(plan,input,today){
  if(plan.reviews?.length>=200)throw new Error('This plan holds 200 reviews. Export it before starting a new plan.');
  const {date,delivered,planned,feedback,barrier,nextStep,nextDate}=input;
  if(!validPlanDate(date)||!validPlanDate(nextDate)||date<plan.createdDate||date>today||nextDate<=date)throw new Error('Review date must be between plan creation and today; next review must follow it.');
  if(!Number.isInteger(delivered)||!Number.isInteger(planned)||planned<1||planned>1000||delivered<0||delivered>planned)throw new Error('Enter valid delivered and planned session counts.');
  if(!feedback?.trim()||!['Continue','Adapt','Stop'].includes(nextStep))throw new Error('Record employee feedback and a follow-up decision.');
  const review={date,delivered,planned,feedback:feedback.trim(),barrier:barrier?.trim()||'None reported',nextStep,nextDate,completedActions:plan.actions.filter(a=>a.status==='Done').length,totalActions:plan.actions.length};
  return withReviews(plan,[...(plan.reviews||[]),review]);
}
export function followThrough(plan,today){
  const overdue=plan.actions.filter(a=>a.status!=='Done'&&a.dueDate<today);
  return {overdue,reviewOverdue:!!plan.reviewDue&&plan.reviewDue<today,escalation:`To: district engagement champion\nTeam: ${plan.teamName}\nPriority: ${plan.theme}\n${overdue.length} overdue ${overdue.length===1?'action':'actions'}; next review: ${plan.reviewDue||'not scheduled'}.\nBarrier: ${sentence(plan.reviews?.at(-1)?.barrier||'Confirm with the school leader')}\nRequested support: agree an owner and a resolution date for barriers outside team authority.`};
}
export function observedWindows(data,history){
  const baseline=data.surveys.find(s=>s.team_id===history.team_id&&s.month===history.baseline_month);
  const follow=data.surveys.find(s=>s.team_id===history.team_id&&s.month===history.followup_month);
  const rate=end=>{const rows=data.monthly.filter(r=>r.team_id===history.team_id&&r.month>=monthShift(end,-2)&&r.month<=end);const avg=rows.reduce((n,r)=>n+r.average_headcount,0)/rows.length;return avg?rows.reduce((n,r)=>n+r.voluntary_exits,0)/avg*4:null;};
  const reportable=baseline?.respondents>data.organization.minimum_respondents&&follow?.respondents>data.organization.minimum_respondents;
  return {before:reportable?baseline[history.item_code]:null,after:reportable?follow[history.item_code]:null,beforeRespondents:reportable?baseline.respondents:null,afterRespondents:reportable?follow.respondents:null,beforeTurnover:rate(history.baseline_month),afterTurnover:rate(history.followup_month)};
}
export function validatePlanFile(input,teamIds){
  const str=(v,max=Infinity)=>typeof v==='string'&&v.length<=max;
  const metric=v=>v===null||typeof v==='number'&&Number.isFinite(v);
  if(!Array.isArray(input)||input.length>200)throw new Error('Invalid plan file.');
  for(const p of input){
    if(!p||!str(p.id)||!teamIds.includes(p.teamId)||!str(p.teamName)||!str(p.title)||!str(p.theme)||!validPlanDate(p.createdDate)||!str(p.notes??'')||!p.baseline||!['engagement','turnover','overtime'].every(k=>metric(p.baseline[k]))||!str(p.baseline.period)||!Array.isArray(p.actions)||p.actions.length<1||p.actions.length>30)throw new Error('Invalid plan file.');
    for(const a of p.actions)if(!a||!str(a.id)||!str(a.task)||!str(a.owner)||!str(a.measure)||!validPlanDate(a.dueDate)||!['Not started','In progress','Done'].includes(a.status))throw new Error('Invalid action in plan file.');
    if(p.assessment||p.decision){
      const a=p.assessment,d=p.decision;
      if(!a||!d||!str(a.concern)||!str(a.goal)||!str(a.change)||!Number.isFinite(a.minutes)||a.minutes<0||!Number.isFinite(a.budget)||a.budget<0||!['manager','site'].includes(a.authority)||a.teamAgreed!==true||!str(d.optionId,100)||!str(d.title,500)||!str(d.rationale)||!Array.isArray(d.alternatives)||d.alternatives.length>10||d.alternatives.some(v=>!v||!str(v.id,100)||!str(v.title,500)||!str(v.reason)))throw new Error('Invalid decision record.');
    }
    if(p.reviewDue!==undefined&&!validPlanDate(p.reviewDue))throw new Error('Invalid review date.');
    if(p.reviews!==undefined){
      if(!Array.isArray(p.reviews)||p.reviews.length>200)throw new Error('Invalid reviews.');
      for(const r of p.reviews)if(!r||!validPlanDate(r.date)||r.date<p.createdDate||!validPlanDate(r.nextDate)||r.nextDate<=r.date||!Number.isInteger(r.planned)||r.planned<1||r.planned>1000||!Number.isInteger(r.delivered)||r.delivered<0||r.delivered>r.planned||!str(r.feedback)||!str(r.barrier)||!['Continue','Adapt','Stop'].includes(r.nextStep)||!Number.isInteger(r.completedActions)||!Number.isInteger(r.totalActions)||r.completedActions<0||r.completedActions>r.totalActions)throw new Error('Invalid review record.');
    }
  }
  if(new Set(input.map(p=>p.id)).size!==input.length)throw new Error('Duplicate plan IDs.');
  return input.map(p=>p.reviews?.length?withReviews(p,p.reviews):p);
}

// Applies a model-suggested change to a plan. The model only chooses among fixed moves (swap to a considered alternative,
// reschedule overdue work, add one action); dates and ids are set here, never by the model.
export function applyAdvice(plan,advice,today){
  const alt=advice.alternativeId&&plan.decision?.alternatives.some(a=>a.id===advice.alternativeId)?optionsFor(plan.theme).find(o=>o.id===advice.alternativeId):null;
  const changes=[];let next={...plan},actions=plan.actions.map(a=>({...a}));
  if(alt&&actions.length>1){
    const old=plan.decision;
    actions[1]={...actions[1],task:alt.task,status:'Not started',dueDate:addDays(today,14)};
    next={...next,title:alt.title,decision:{...old,optionId:alt.id,title:alt.title,alternatives:old.alternatives.map(a=>a.id===alt.id?{id:old.optionId,title:old.title,reason:'Replaced after a review'}:a)}};
    changes.push(`Switch the main action to "${alt.title}" and restart it (due ${addDays(today,14)}).`);
  }
  if(advice.rescheduleOverdue){
    let n=0;actions=actions.map(a=>a.status!=='Done'&&a.dueDate<today?{...a,dueDate:addDays(today,7*++n)}:a);
    if(n)changes.push(`Move ${n} overdue ${n===1?'action':'actions'} to new dates, one week apart starting ${addDays(today,7)}.`);
  }
  const task=advice.addTask?.trim();
  if(task&&actions.length<30){
    let k=actions.length+1;while(actions.some(a=>a.id===`${plan.id}-N${k}`))k++;
    actions.push({id:`${plan.id}-N${k}`,task:task.slice(0,300),owner:plan.actions[0]?.owner||'School leader',dueDate:addDays(today,14),status:'Not started',measure:(advice.addMeasure?.trim()||'Completion confirmed at the next review').slice(0,300)});
    changes.push(`Add an action: "${task.slice(0,300)}" (due ${addDays(today,14)}).`);
  }
  if(plan.reviewDue&&plan.reviewDue<today){next.reviewDue=addDays(today,14);changes.push(`Move the overdue review to ${addDays(today,14)}.`);}
  return {plan:{...next,actions},changes};
}

// One-word plan status from due dates and reviews only (no survey data): Complete, Behind, Stalled or On track.
export function planHealth(plan,today){
  const open=plan.actions.filter(a=>a.status!=='Done');
  if(!open.length)return {label:'Complete',reason:'Every action is done.'};
  const late=open.filter(a=>a.dueDate<today);
  if(late.length)return {label:'Behind',reason:`${late.length} ${late.length===1?'action is':'actions are'} past due.`};
  const last=plan.reviews?.at(-1);
  if(plan.reviewDue&&plan.reviewDue<today)return {label:'Stalled',reason:`The review due ${plan.reviewDue} has not been recorded.`};
  if(last&&last.delivered/last.planned<0.5)return {label:'Stalled',reason:`Only ${last.delivered} of ${last.planned} planned sessions ran at the last review.`};
  return {label:'On track',reason:`Next action due ${open.map(a=>a.dueDate).sort()[0]}.`};
}
