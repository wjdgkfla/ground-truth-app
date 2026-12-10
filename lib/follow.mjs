// AI analyst answers carry no screen instructions, so pick the evidence to show
// from the question and the schools in the query results.
// ponytail: keyword match on the question; have the agent return a target if this misses often.
export function followTarget(question, result, teams, focusNames, ownId = '') {
  if (result.intent === 'unsupported') return null;
  const q = question.toLowerCase();
  const cells = new Set((result.evidence?.results || []).flatMap(r => r.rows.flatMap(Object.values)));
  const named = teams.filter(t => cells.has(t.name));
  // A principal has no district screens: everything but a trend is their own school's detail.
  if (ownId) {
    if (/trend|over time|chang|improv/.test(q)) return {view: 'trend'};
    return cells.size || /turnover|retention|sav|cost|support|engagement|school/.test(q) ? {view: 'team', teamId: ownId} : null;
  }
  if (/cost|sav|roi\b|budget|money|replace/.test(q)) return {view: 'scenario', teamId: named.length === 1 ? named[0].id : ''};
  if (/correlat|driver|relationship|associat|relate/.test(q)) return {view: 'drivers'};
  if (named.length) {
    if (named.length > 1 && named.every(t => focusNames.includes(t.name))) return {view: 'focus', names: named.map(t => t.name)};
    const first = [...cells].find(c => named.some(t => t.name === c));
    return {view: 'team', teamId: named.find(t => t.name === first).id};
  }
  if (/trend|over time|chang|improv/.test(q)) return {view: 'trend'};
  if (/turnover|retention|priorit|support|attention|engagement|school/.test(q)) return {view: 'focus', names: []};
  return null;
}
