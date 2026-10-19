import {monthShift} from './analytics.mjs';
export function compileQuery(kind, filters={}, end='2026-09') {
  const months=Number(filters.months)||12;
  if (![3,6,12,24].includes(months)) throw new Error('Unsupported time window.');
  const start=monthShift(end,-months+1);
  const parts=['m.month >= ?', 'm.month <= ?'], params=[start,end];
  if(filters.siteId){parts.push('t.site_id = ?');params.push(filters.siteId);}
  if(filters.teamId){parts.push('t.id = ?');params.push(filters.teamId);}
  const where=parts.join(' AND ');
  if(kind==='turnover') return {sql:`SELECT t.id, t.name, COUNT(*) AS observed_months, SUM(m.voluntary_exits) AS voluntary_exits, ROUND(AVG(m.average_headcount),2) AS average_headcount, ROUND(100.0 * SUM(m.voluntary_exits) / NULLIF(AVG(m.average_headcount),0) * 12.0 / COUNT(*),2) AS annualized_turnover_pct FROM workforce_monthly m JOIN teams t ON m.team_id=t.id WHERE ${where} GROUP BY t.id, t.name ORDER BY annualized_turnover_pct DESC`,params};
  if(kind==='trends') return {sql:`SELECT m.month, SUM(m.voluntary_exits) AS voluntary_exits, SUM(m.headcount_end) AS headcount, ROUND(100.0*SUM(m.absence_hours)/NULLIF(SUM(m.scheduled_hours),0),2) AS absence_pct, ROUND(100.0*SUM(m.overtime_hours)/NULLIF(SUM(m.scheduled_hours),0),2) AS overtime_pct FROM workforce_monthly m JOIN teams t ON m.team_id=t.id WHERE ${where} GROUP BY m.month ORDER BY m.month`,params};
  if(kind==='engagement') return {sql:`SELECT t.name, m.month, m.respondents, m.engagement_mean, m.Q02 AS resources, m.Q04 AS recognition, m.Q06 AS development FROM survey_waves m JOIN teams t ON m.team_id=t.id WHERE ${where} AND m.respondents>5 ORDER BY m.month DESC, t.name`,params};
  throw new Error('Unknown analytical tool.');
}
export function runQuery(database, kind, filters, end) {
  const compiled=compileQuery(kind,filters,end);
  return {...compiled,rows:database.prepare(compiled.sql).all(...compiled.params)};
}
