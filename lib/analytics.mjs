export const sum = (rows, key) => rows.reduce((n, r) => n + (Number(r[key]) || 0), 0);
export const round = (v, digits = 2) => v == null || !Number.isFinite(v) ? null : Number(v.toFixed(digits));
export const ratio = (a, b) => b > 0 ? a / b : null;
export const pct = v => v == null ? 'Unavailable' : `${(v * 100).toFixed(1)}%`;
export function monthShift(value, offset) {
  const [y, m] = value.split('-').map(Number);
  const absolute = y * 12 + m - 1 + offset;
  return `${Math.floor(absolute / 12)}-${String((absolute % 12 + 12) % 12 + 1).padStart(2, '0')}`;
}
export function eligibleSurvey(wave, data) {
  return wave && wave.respondents > data.organization.minimum_respondents;
}
export function selectTeams(data, filters = {}) {
  return data.teams.filter(t => (!filters.siteId || t.site_id === filters.siteId) && (!filters.teamId || t.id === filters.teamId));
}
export function periodRows(data, filters = {}, end = data.organization.end_month) {
  const teams = new Set(selectTeams(data, filters).map(t => t.id));
  const start = monthShift(end, -(Number(filters.months) || 12) + 1);
  return data.monthly.filter(r => teams.has(r.team_id) && r.month >= start && r.month <= end);
}
export function latestSurveys(data, filters = {}, end = data.organization.end_month) {
  const ids = new Set(selectTeams(data, filters).map(t => t.id));
  const start = monthShift(end, -(Number(filters.months) || 12) + 1);
  const waves = new Map();
  for (const s of data.surveys) if (ids.has(s.team_id) && s.month >= start && s.month <= end && (!waves.has(s.team_id) || waves.get(s.team_id).month < s.month)) waves.set(s.team_id, s);
  return [...waves.values()];
}
export function aggregate(rows) {
  const byMonth = new Map();
  for (const row of rows) byMonth.set(row.month, (byMonth.get(row.month) || 0) + row.average_headcount);
  const months = byMonth.size;
  const avg = months ? [...byMonth.values()].reduce((a, b) => a + b, 0) / months : 0;
  const exits = sum(rows, 'voluntary_exits');
  const scheduled = sum(rows, 'scheduled_hours');
  const expected = rows.reduce((n, r) => n + r.worked_hours * r.target_service_tasks_per_hour, 0);
  const end = rows.length ? rows.reduce((a, r) => r.month > a ? r.month : a, '') : null;
  return {
    months, averageHeadcount: avg, headcount: sum(rows.filter(r => r.month === end), 'headcount_end'),
    exits, hires: sum(rows, 'hires'), turnover: months ? ratio(exits, avg) * 12 / months : null,
    absence: ratio(sum(rows, 'absence_hours'), scheduled), overtime: ratio(sum(rows, 'overtime_hours'), scheduled),
    productivity: expected ? sum(rows, 'service_tasks') / expected * 100 : null,
    familyExperience: ratio(sum(rows, 'family_favorable'), sum(rows, 'family_responses')),
    replacementCost: sum(rows, 'estimated_replacement_cost'),
    costPerExit: ratio(sum(rows, 'estimated_replacement_cost'), exits),
    staffing: ratio(sum(rows, 'average_headcount'), sum(rows, 'budgeted_headcount')),
    scheduledHours: scheduled, absenceHours: sum(rows, 'absence_hours'), overtimeHours: sum(rows, 'overtime_hours'),
    familyResponses: sum(rows, 'family_responses'), familyFavorable: sum(rows, 'family_favorable'),
    service_tasks: sum(rows, 'service_tasks'), expectedEncounters: expected,
  };
}
export function surveyAggregate(waves, data) {
  const allowed = waves.filter(s => eligibleSurvey(s, data));
  const valid = sum(allowed, 'valid_item_responses');
  return {engagement: ratio(sum(allowed, 'q12_sum'), valid), respondents: sum(allowed, 'respondents'),
    responseRate: ratio(sum(allowed, 'respondents'), sum(allowed, 'eligible')), validItems: valid,
    reportingTeams: allowed.length, withheldTeams: waves.length - allowed.length};
}
// Foundation first (Gallup's hierarchy): the lowest item in the first level, from Basic needs up, that has an item below 3.6.
// With no item below 3.6, the lowest item overall. gaps are sorted lowest first.
export const FOCUS_THRESHOLD = 3.6;
export function focusItem(gaps) {
  const level = ['Basic needs', 'Individual', 'Teamwork', 'Growth'].find(l => gaps.some(g => g.level === l && g.value < FOCUS_THRESHOLD));
  return (level ? gaps.filter(g => g.level === level) : gaps)[0] || null;
}
export function teamSummaries(data, filters = {}) {
  return selectTeams(data, filters).map(t => {
    const f = {...filters, teamId: t.id};
    const rows = periodRows(data, f);
    const metrics = aggregate(rows);
    const waves = latestSurveys(data, f);
    const raw = waves[0];
    const available = eligibleSurvey(raw, data);
    const survey = surveyAggregate(waves, data);
    const gaps = available ? data.items.map(item => ({...item, value: raw[item.code]})).filter(i => i.value != null).sort((a, b) => a.value - b.value) : [];
    const earlier = data.surveys.filter(s => s.team_id === t.id && s.month < (raw?.month || '') && eligibleSurvey(s, data)).at(-1);
    const priority = metrics.turnover != null && (metrics.turnover >= .28 || (metrics.turnover >= .20 && available && survey.engagement < 3.5)) ? 'Priority' : (available && survey.engagement < 3.6 || metrics.overtime > .08 ? 'Watch' : 'Stable');
    return {...t, ...metrics, ...survey, priority, gaps, focus: focusItem(gaps), surveyMonth: raw?.month, suppressed: !available,
      eligible: available ? raw.eligible : null, engagementChange: available && earlier ? raw.engagement_mean - earlier.engagement_mean : null,
      site: data.sites.find(s => s.id === t.site_id)?.name,
      rankValue: (metrics.turnover || 0) + (available ? Math.max(0, 3.7 - survey.engagement) * .12 : 0),
    };
  }).sort((a, b) => b.rankValue - a.rankValue);
}
export function trend(data, filters = {}) {
  const monthly = periodRows(data, {...filters, months:24});
  const ids = new Set(selectTeams(data, filters).map(t => t.id));
  const months = [...new Set(monthly.map(r => r.month))].sort();
  return months.map(month => {
    const rows = monthly.filter(r => r.month === month);
    const m = aggregate(rows);
    // Each monthly engagement point holds the latest available quarterly wave.
    const waves = latestSurveys(data, {...filters, months:24}, month);
    const s = surveyAggregate(waves.filter(w => ids.has(w.team_id)), data);
    return {month, turnover: round(m.turnover * 100), engagement: round(s.engagement),
      overtime: round(m.overtime * 100), absence: round(m.absence * 100), headcount:m.headcount,
      staffing:round(m.staffing * 100), replacementCost:m.replacementCost};
  });
}
export function commentSummary(data, teamId, end = data.organization.end_month) {
  const wave = latestSurveys(data, {teamId}, end)[0];
  if (teamId && !eligibleSurvey(wave, data)) return [];
  const allowed = new Set(latestSurveys(data, {}, end).filter(w => eligibleSurvey(w, data)).map(w=>w.team_id));
  const start = monthShift(end, -5);
  return data.comments.filter(c => (!teamId || c.team_id === teamId) && allowed.has(c.team_id) && c.month >= start && c.month <= end);
}
export function correlation(pairs) {
  const valid = pairs.filter(([x,y]) => Number.isFinite(x) && Number.isFinite(y));
  const n=valid.length;
  if(n<3) return {r:null,n};
  const mx=valid.reduce((a,p)=>a+p[0],0)/n, my=valid.reduce((a,p)=>a+p[1],0)/n;
  const cov=valid.reduce((a,[x,y])=>a+(x-mx)*(y-my),0);
  const xx=valid.reduce((a,[x])=>a+(x-mx)**2,0), yy=valid.reduce((a,[,y])=>a+(y-my)**2,0);
  return {r:xx && yy ? cov/Math.sqrt(xx*yy) : null,n};
}
export function driverAnalysis(data, filters = {}) {
  const teams=teamSummaries(data,filters).filter(t=>!t.suppressed && t.months>=12);
  const waves=new Map(latestSurveys(data,filters).map(s=>[s.team_id,s]));
  return data.items.map(i=>({...i,...correlation(teams.map(t=>[waves.get(t.id)[i.code],t.turnover]))})).sort((a,b)=>(a.r??1)-(b.r??1));
}
export function overview(data, filters = {}) {
  const metrics=aggregate(periodRows(data,filters));
  const survey=surveyAggregate(latestSurveys(data,filters),data);
  const priorEnd=monthShift(data.organization.end_month,-(Number(filters.months)||12));
  const previous={...aggregate(periodRows(data,filters,priorEnd)),...surveyAggregate(latestSurveys(data,filters,priorEnd),data)};
  return {...metrics,...survey,previous,teams:teamSummaries(data,filters),trend:trend(data,filters),drivers:driverAnalysis(data,{...filters,months:12})};
}
export function scenario(metrics, assumption) {
  const {reductionPoints, costPerExit, programCost}=assumption;
  if (![reductionPoints,costPerExit,programCost].every(Number.isFinite) || reductionPoints<0 || costPerExit<0 || programCost<0 || reductionPoints>(metrics.turnover??0)*100) throw new Error('Enter non-negative assumptions; reduction cannot exceed baseline turnover.');
  const avoided=metrics.averageHeadcount*reductionPoints/100;
  const gross=avoided*costPerExit;
  return {avoided, gross, net:gross-programCost, roi:programCost>0?(gross-programCost)/programCost:null,
    breakEvenPoints:metrics.averageHeadcount*costPerExit>0?programCost/(metrics.averageHeadcount*costPerExit)*100:null};
}
export const PLAYBOOK = {
  Resources: {title:'Remove resource and coverage barriers',tasks:[['Listen to the team and log recurring coverage, equipment and information barriers','Team manager',7,'Barrier log with owners'],['Review coverage and agree one handoff or resource fix with team leads','Site operations',14,'Coverage plan and weekly resolution time'],['Run a 10-minute weekly review of open barriers','Team leads',21,'Completion log and staff feedback'],['Review overtime, absence and the next engagement wave','Team manager',60,'Hours rates, resources score and response count']]},
  Recognition: {title:'Make recognition consistent across staff groups',tasks:[['Ask every staff group how colleagues prefer to receive recognition','Team manager',7,'Team input recorded'],['Start a weekly specific recognition routine with all team leads','Team leads',14,'Weekly log covering every staff group'],['Review fairness and consistency with the team','Team manager',30,'Staff feedback and participation'],['Review recognition and turnover with staffing context','People partner',60,'Item mean, respondent count and exits']]},
  default: {title:'Build a development and listening routine',tasks:[['Discuss the lowest engagement items and agree one performance goal','Team manager',7,'Team-selected goal and meeting notes'],['Schedule individual progress conversations and one protected learning opportunity','Team manager',14,'Conversation schedule and learning attendance'],['Check action completion and listen to team feedback','Team leads',30,'Completion and feedback log'],['Review engagement, exits and operational context','People partner',60,'Quarterly results and next steps']]},
};
export function createPlan(team, theme, startDate = new Date().toISOString().slice(0,10)) {
  const playbook=PLAYBOOK[theme]||PLAYBOOK.default;
  const planId=`P-${team.id}-${Date.now()}`;
  return {id:planId,teamId:team.id,teamName:team.name,theme,title:playbook.title,
    createdDate:startDate,notes:'',baseline:{engagement:team.engagement,turnover:team.turnover,overtime:team.overtime,respondents:team.respondents,period:`${team.months} months through August 2026`},
    actions:playbook.tasks.map(([task,owner,days,measure],i)=>({id:`${planId}-${i}`,task,owner:owner==='Team manager'?team.manager:owner,
      dueDate:new Date(new Date(startDate+'T12:00:00Z').getTime()+days*86400000).toISOString().slice(0,10),status:'Not started',measure}))};
}

export const schoolYear = m => { const [y, mo] = m.split('-').map(Number), s = mo >= 9 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
// Voluntary exits as a share of average headcount. Schools split into summer (Jun-Aug) and the rest of the
// school year (Sep-May); district units only report a yearly figure, so they count in the total but not the split.
export function schoolYearTurnover(data, filters = {}) {
  const teams = selectTeams(data, filters), ids = new Set(teams.map(t => t.id));
  const schools = new Set(teams.filter(t => t.unit !== 'District-level units').map(t => t.id));
  const byYear = new Map();
  for (const m of [...new Set(data.monthly.map(r => r.month))].sort()) {
    const rows = data.monthly.filter(r => r.month === m && ids.has(r.team_id)), sRows = rows.filter(r => schools.has(r.team_id)), y = schoolYear(m);
    const row = byYear.get(y) || {year: y, months: 0, summerExits: 0, yearExits: 0, exits: 0, headcount: 0, schoolHeadcount: 0};
    row.months++; row.headcount += sum(rows, 'average_headcount'); row.schoolHeadcount += sum(sRows, 'average_headcount');
    row.exits += sum(rows, 'voluntary_exits');
    row[[6, 7, 8].includes(Number(m.slice(5))) ? 'summerExits' : 'yearExits'] += sum(sRows, 'voluntary_exits');
    byYear.set(y, row);
  }
  return [...byYear.values()].filter(r => r.months >= 6).map(r => {
    const avg = r.headcount / r.months, sAvg = r.schoolHeadcount / r.months;
    return {year: r.year, partial: r.months < 12, months: r.months, exits: r.exits, total: round(ratio(r.exits, avg) * 100, 1),
      summer: sAvg ? round(ratio(r.summerExits, sAvg) * 100, 1) : null, schoolYear: sAvg ? round(ratio(r.yearExits, sAvg) * 100, 1) : null};
  });
}
// Respondent-weighted item scores for the selection, grouped by level (Basic needs first); a level's value is its item mean.
export function levelScores(data, filters = {}) {
  const waves = latestSurveys(data, filters).filter(w => eligibleSurvey(w, data));
  const items = data.items.map(i => {
    const w = waves.filter(x => x[i.code] != null), n = sum(w, 'respondents');
    return {...i, value: n ? w.reduce((a, x) => a + x[i.code] * x.respondents, 0) / n : null};
  }).filter(i => i.value != null);
  return [...new Set(items.map(i => i.level))].map(level => {
    const m = items.filter(i => i.level === level);
    return {level, items: m, value: m.reduce((a, i) => a + i.value, 0) / m.length};
  });
}
// Foundation first: the lowest item in the first level with an item below 3.6; growth etc. is the lowest level overall.
export function headline(data, filters = {}) {
  const levels = levelScores(data, filters);
  if (!levels.length) return 'Survey results are withheld for this selection.';
  const focus = focusItem(levels.flatMap(l => l.items).sort((a, b) => a.value - b.value));
  const low = levels.reduce((a, b) => b.value < a.value ? b : a);
  return `${focus.label} is the foundation to fix first; ${low.level.toLowerCase()} scores lowest overall.`;
}
