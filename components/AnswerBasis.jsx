// What stands behind an analyst answer: who wrote which part, and the figures to check it against.
export function AnswerBasis({answer}){
  const b=answer.basis;
  if(!answer.agent||answer.intent==='unsupported')return null;
  return <div className="answer-basis">
    <p><strong>Who made what:</strong> figures are looked up and calculated by the app from synthetic data. The wording is written by the AI model{answer.provider?` (${answer.provider.name} · ${answer.provider.model})`:''}.{answer.sources?.length>0&&' Quoted blocks are copied word for word from the named source; some sources are written by the team. Plain-word steps are the model’s summary.'} Patterns are associations, not proof of cause.</p>
    {b&&<>
      <p><strong>On-screen window:</strong> last {b.months} months ({b.start} to {b.end}); survey wave {b.survey_wave}. {b.lockedTo?`Limited to ${b.lockedTo}.`:b.screenFilter?`Screen filter: ${b.screenFilter}. The AI was asked to use it unless your question named another scope.`:'No site filter on screen.'} A period or school named in your question can differ; check the result rows.</p>
      {b.rows.length>0&&<div className="result-table"><table><thead><tr><th>School or group</th><th>Exits</th><th>Staff (avg.)</th><th>Turnover / yr</th><th>Replies</th><th>Score</th></tr></thead>
        <tbody>{b.rows.map(r=><tr key={r.scope}><td>{r.scope}</td><td>{r.exits??'—'}</td><td>{r.average_headcount??'—'}</td><td>{r.turnover_pct==null?'—':`${r.turnover_pct}%`}</td><td>{r.respondents??'Withheld'}</td><td>{r.engagement??'Withheld'}</td></tr>)}</tbody></table></div>}
      {b.rows.length>0&&<p>Turnover / yr = voluntary exits ÷ average headcount × 12 ÷ {b.months}. Replies and score are from the survey. Headcount is rounded, so a hand calculation can differ slightly.{b.months<12&&' A short window is scaled up to a year, and departures bunch in summer, so this rate can run far above the 12-month rate.'}</p>}
    </>}
  </div>;
}
export function ResultTables({results=[]}){
  return results.map((r,i)=><div className="result-table" key={i}><strong>{r.purpose}</strong>
    <table><thead><tr>{r.columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{r.rows.map((row,j)=><tr key={j}>{r.columns.map(c=><td key={c}>{row[c]??'—'}</td>)}</tr>)}</tbody></table>
    {r.rowCount>r.rows.length&&<small>First {r.rows.length} of {r.rowCount} rows.</small>}</div>);
}
