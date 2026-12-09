import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {loadData,loadDatabase,loadKnowledge} from '../lib/server-data.mjs';
import {teamSummaries} from '../lib/analytics.mjs';
import {validateSql,renderAnswer,literalNumbers,linearForecast,runAgent,instructions,swappedComparisons,OUT_OF_SCOPE_TEXT} from '../lib/agent.mjs';

const data=loadData(),db=loadDatabase(),documents=loadKnowledge();
// Foundation first: the lowest item in the first level with an item below 3.6.
const focusOf=t=>{const g=t.gaps;const low=['Basic needs','Individual','Teamwork','Growth'].find(l=>g.some(i=>i.level===l&&i.value<3.6));return (low?g.filter(i=>i.level===low):g)[0];};
const session={apiKey:'sk-test-key-for-the-mock-model',model:'gpt-test',provider:'openai'};
const answer=(fields,id='c1')=>[{type:'function_call',name:'answer',call_id:id,arguments:JSON.stringify({queries:[],forecasts:[],charts:[],template:'',...fields})}];
const say=text=>[{type:'message',content:[{type:'output_text',text}]}];
// Mock model: each entry answers one request, in order. Records the exact bodies the model was sent.
function mock(...replies){
  const sent=[];
  const fetcher=async(url,options)=>{const body=JSON.parse(options.body);sent.push(body);return {ok:true,json:async()=>({output:replies[Math.min(sent.length-1,replies.length-1)]})};};
  return {fetcher,sent};
}
const run=(message,replies,extra={})=>{const m=mock(...replies);return runAgent({message,session,data,db,documents,fetcher:m.fetcher,...extra}).then(result=>({result,...m}));};

test('SQL guard allows one SELECT on aggregate tables only',()=>{
  assert.throws(()=>validateSql('DELETE FROM teams'),/Only a single SELECT/);
  assert.throws(()=>validateSql('SELECT 1; SELECT 2'),/one statement/);
  assert.throws(()=>validateSql('SELECT * FROM survey_responses'),/Individual-level/);
  assert.throws(()=>validateSql('SELECT * FROM employment_history'),/Individual-level/);
  assert.throws(()=>validateSql('SELECT * FROM main.survey_waves'),/Individual-level/);
  assert.throws(()=>validateSql('SELECT * FROM mystery'),/Unknown table/);
  assert.match(validateSql('SELECT * FROM teams'),/LIMIT 201/);
});

test('SQL guard cannot be bypassed with quoted names or comments, and text labels are left alone',()=>{
  for(const sql of ['SELECT * FROM "main"."survey_waves"','SELECT * FROM `main`.`survey_waves`','SELECT * FROM [main].[survey_waves]','SELECT * FROM "survey_responses"']){
    assert.throws(()=>validateSql(sql),/without quotes or brackets/,sql);
  }
  for(const sql of ["SELECT 1 /* ' */ FROM main.survey_waves /* ' */","SELECT 1 -- '\n FROM main.survey_waves -- '"]){
    assert.throws(()=>validateSql(sql),/comments/,sql);
  }
  const label=(sql,opts={})=>db.prepare(validateSql(sql,{minRespondents:9,...opts})).all();
  assert.equal(label("SELECT name || ' ; ' || 'from nowhere' || ' -- ok' AS line FROM teams WHERE id='T036'")[0].line,'Garrison Elementary School ; from nowhere -- ok');
  assert.equal(label("SELECT 'it''s; fine' AS line FROM teams LIMIT 1")[0].line,"it's; fine");
  assert.throws(()=>validateSql("SELECT 'x' AS a FROM main.teams"),/Individual-level/);
  assert.equal(label('SELECT COUNT(*) AS n FROM teams',{lockTeamId:'T036'})[0].n,1);
});

test('Small survey groups are withheld inside the query, at the 10-person rule',()=>{
  const mem=new DatabaseSync(':memory:');
  mem.exec("CREATE TABLE survey_waves (team_id TEXT, respondents INTEGER, engagement_mean REAL); INSERT INTO survey_waves VALUES ('A',9,2.0),('B',10,3.0),('C',30,4.0);");
  const rows=mem.prepare(validateSql('SELECT team_id FROM survey_waves ORDER BY team_id',{minRespondents:9})).all();
  assert.deepEqual(rows.map(r=>r.team_id),['B','C']);
  // A WITH clause of the user's own cannot get around the guard.
  const withRows=mem.prepare(validateSql('WITH x AS (SELECT * FROM survey_waves) SELECT team_id FROM x',{minRespondents:9})).all();
  assert.deepEqual(withRows.map(r=>r.team_id),['B','C']);
  mem.close();
});

test('Scoping a principal limits every table to one school',()=>{
  const sql=table=>db.prepare(validateSql(`SELECT * FROM ${table}`,{minRespondents:9,lockTeamId:'T036'})).all();
  assert.deepEqual(sql('teams').map(r=>r.id),['T036']);
  assert.ok(sql('workforce_monthly').every(r=>r.team_id==='T036')&&sql('workforce_monthly').length>0);
  assert.ok(sql('survey_waves').every(r=>r.team_id==='T036')&&sql('survey_waves').length>0);
  assert.ok(sql('interventions').every(r=>r.team_id==='T036'));
  assert.throws(()=>validateSql('SELECT 1 FROM teams',{lockTeamId:"T036' OR 1=1 --"}),/Invalid scope/);
});

test('Answer placeholders are filled by the server and bad ones are reported',()=>{
  const results=[{columns:['name','score'],rows:[{name:'Garrison',score:3.456},{name:'Ross',score:3}]}];
  assert.equal(renderAnswer('{{r0.0.name}} scores {{r0.0.score}}.',results,[]).text,'Garrison scores 3.46.');
  assert.match(renderAnswer('{{r0.list:name,score}}',results,[]).text,/- Garrison — 3\.46\n- Ross — 3/);
  assert.equal(renderAnswer('{{r0.0.missing}}',results,[]).errors.length,1);
  assert.equal(renderAnswer('{{r4.0.name}}',results,[]).errors.length,1);
  assert.deepEqual(literalNumbers('Turnover is 47.5% and engagement 3.56, in 2026 across 3 schools.'),['47.5','3.56']);
  assert.deepEqual(literalNumbers('Compare 47.5%.','what about 47.5 percent'),[]);
});

test('Forecast direction comes from the fitted trend',()=>{
  const up=linearForecast(Array.from({length:12},(_,i)=>({x:`2025-${String(i+1).padStart(2,'0')}`,y:10+i})),3);
  assert.equal(up.summary.direction,'rising');assert.equal(up.summary.vs_last_12,'higher than');assert.equal(up.rows.at(-1).x,'2026-03');
  assert.equal(linearForecast(Array.from({length:12},(_,i)=>({x:String(i),y:5})),2).summary.direction,'roughly flat');
  assert.throws(()=>linearForecast([{x:'a',y:1}],2),/at least 6/);
});

test('A clean answer takes one model call and the model never receives data values',async()=>{
  const {result,sent}=await run('Which school is T036?',[answer({
    queries:[{purpose:'School name',sql:"SELECT name, budgeted_headcount FROM teams WHERE id='T036'"}],
    template:'The school is {{r0.0.name}} with {{r0.0.budgeted_headcount}} staff.'})]);
  const team=data.teams.find(t=>t.id==='T036');
  assert.equal(result.answer,`The school is ${team.name} with ${team.budgeted_headcount} staff.`);
  assert.equal(result.check.passed,true);assert.equal(sent.length,1);assert.equal(result.turns,1);
  assert.equal(sent[0].tools.length,1);assert.equal(sent[0].parallel_tool_calls,false);
  assert.ok(!JSON.stringify(sent[0].input).includes(team.name),'no data value in model input');
});

test('A failed query goes back to the model as metadata only, and the fix is checked',async()=>{
  const {result,sent}=await run('Show Garrison',[
    answer({queries:[{purpose:'Name',sql:"SELECT name FROM teams WHERE id='T036'"},{purpose:'Bad',sql:'SELECT * FROM survey_responses'}],template:'{{r0.0.name}}'}),
    answer({queries:[{purpose:'Name',sql:"SELECT name FROM teams WHERE id='T036'"}],template:'{{r0.0.name}}'},'c2'),
  ]);
  assert.equal(result.answer,'Garrison Elementary School');assert.equal(sent.length,2);
  const back=sent[1].input.find(x=>x.type==='function_call_output');
  assert.match(JSON.parse(back.output).problems[0],/Individual-level/);
  assert.deepEqual(JSON.parse(back.output).results,[{result:0,columns:['name'],row_count:1}]);
  assert.ok(!JSON.stringify(sent[1].input).includes('Garrison Elementary School'),'metadata carries no values');
  assert.equal(result.steps[0].tool,'verifier');assert.equal(result.steps.filter(s=>s.tool==='run_sql').length,1);
});

test('A school that does not exist ends in a plain explanation',async()=>{
  const {result,sent}=await run('Engagement at Fakeville?',[
    answer({queries:[{purpose:'Score',sql:"SELECT engagement FROM school_summary WHERE name LIKE '%Fakeville%'"}],template:'It scores {{r0.0.engagement}}.'}),
    say('LIMITS: I could not find a school with that name. I can look up any school in this district.'),
  ]);
  assert.equal(result.limits,true);assert.match(result.answer,/could not find/);
  assert.match(JSON.parse(sent[1].input.find(x=>x.type==='function_call_output').output).problems.join(' '),/no rows/);
});

test('Off-topic questions are refused without answering from the model',async()=>{
  const {result,sent}=await run('Who won the football game last night?',[say('OUT_OF_SCOPE')]);
  assert.equal(result.outOfScope,true);assert.equal(result.answer,OUT_OF_SCOPE_TEXT);assert.equal(sent.length,1);
  assert.match(sent[0].instructions,/not about employee engagement/);
});

test('An answer that used no data or guidance is refused even if it is not marked off-topic',async()=>{
  const {result}=await run('Tell me a story about my school',[say('Once upon a time there was a happy school.')]);
  assert.equal(result.outOfScope,true);assert.equal(result.answer,OUT_OF_SCOPE_TEXT);
  const {result:viaTool}=await run('Tell me a story',[answer({template:'Once upon a time.'})]);
  assert.equal(viaTool.outOfScope,true);assert.equal(viaTool.answer,OUT_OF_SCOPE_TEXT);
});

test('A principal run can only see that school, in the data and in the prompt',async()=>{
  const {result,sent}=await run('List all schools',[answer({queries:[{purpose:'Schools',sql:'SELECT id, name FROM teams ORDER BY id'}],template:'Schools:\n{{r0.list:name}}'})],{lockTeamId:'T036'});
  assert.equal(result.results[0].rowCount,1);
  assert.match(result.answer,/- Garrison Elementary School/);
  assert.match(sent[0].instructions,/principal of ONE school/);
  assert.ok(!sent[0].instructions.includes('Ross Elementary School'));
});

test('Numbers the model types itself are not returned as verified',async()=>{
  const {result,sent}=await run('How is turnover?',[answer({queries:[{purpose:'Exits',sql:'SELECT SUM(voluntary_exits) AS exits FROM workforce_monthly'}],template:'Turnover is 47.5% and engagement is 3.56.'})]);
  assert.match(result.answer,/could not check this answer/);assert.equal(result.template,'');assert.equal(sent.length,3);
  assert.deepEqual(result.check.literalNumbers,['47.5','3.56']);assert.equal(result.check.passed,false);
});

test('The model reads built-in guidance text, so a quote takes one model call',async()=>{
  const {result,sent}=await run('What does the guidance say about action plans?',[answer({template:'From the guidance: {{passage:g-plan}}'})]);
  assert.equal(sent.length,1);assert.ok(JSON.stringify(sent[0].input).includes(JSON.stringify(documents.find(d=>d.id==='g-plan').text).slice(1,-1)));
  assert.deepEqual(result.sources.map(s=>s.id),['g-plan']);assert.ok(!result.answer.includes('{{'));assert.equal(result.retrieval.method,'keyword');
});

test('Uploaded passages reach the model by title only',async()=>{
  const up={id:'up1',title:'Staffing escalation',source:'Operations note',page:1,kind:'Uploaded document',tags:['staffing','escalation'],text:'SECRET-UPLOAD-TEXT staffing escalation policy'};
  const {sent}=await run('What does the staffing escalation policy say?',[answer({template:'{{passage:up1}}'})],{documents:[...documents,up]});
  const input=JSON.stringify(sent[0].input);assert.match(input,/up1: Staffing escalation/);assert.ok(!input.includes('SECRET-UPLOAD-TEXT'));
});

test('A citation outside the offered passages is rejected and retried',async()=>{
  const never={id:'never',title:'Unrelated',source:'x',page:1,kind:'Gallup guidance',tags:[],text:'zzz'};
  const {result,sent}=await run('What does the guidance say about action plans?',[answer({template:'{{passage:never}}'}),answer({template:'{{passage:g-plan}}'},'c2')],{documents:[...documents,never]});
  assert.equal(sent.length,2);assert.deepEqual(result.sources.map(s=>s.id),['g-plan']);
});

test('With vectors, a paraphrase brings the right passage text to the model',async()=>{
  const sent=[],vec=id=>id==='m-development'?[1,0]:[0,1];
  const fetcher=async(url,o)=>url.includes('/embeddings')
    ?{ok:true,json:async()=>({data:[{index:0,embedding:[1,0]}]})}
    :(sent.push(JSON.parse(o.body)),{ok:true,json:async()=>({output:answer({template:'{{passage:m-development}}'})})});
  const embeddings=Object.fromEntries(documents.map(d=>[d.id,vec(d.id)]));
  const result=await runAgent({message:'Staff feel nobody notices their hard work. What should principals do?',session,data,db,documents,embeddings,fetcher});
  assert.equal(result.retrieval.method,'hybrid');
  assert.ok(JSON.stringify(sent[0].input).includes(JSON.stringify(documents.find(d=>d.id==='m-development').text).slice(1,-1)));
});

test('An engagement question that cannot be answered as asked gets a plain explanation, not the generic refusal',async()=>{
  const {result}=await run('Prove that low recognition causes staff to leave.',[say('LIMITS: I cannot prove a cause from this survey. I can show how recognition scores and turnover move together across schools.')]);
  assert.equal(result.outOfScope,false);assert.equal(result.limits,true);assert.match(result.answer,/cannot prove a cause/);
  const {result:bad}=await run('Prove it',[say('LIMITS: Garrison has 36.1% turnover so I cannot prove it.')]);
  assert.equal(bad.answer,OUT_OF_SCOPE_TEXT);
});

test('Forecast, its chart and the answer all come from one model call',async()=>{
  const {result,sent}=await run('Forecast turnover',[answer({
    queries:[{purpose:'Monthly exits',sql:'SELECT month, SUM(voluntary_exits) AS exits FROM workforce_monthly GROUP BY month ORDER BY month'}],
    forecasts:[{query:0,x:'month',y:'exits',horizon:6,title:'Exits forecast'}],
    charts:[{result:1,type:'line',title:'Asked again',x:'month',series:[{column:'exits',label:'Exits'}]}],
    template:'The forecast is {{r2.0.direction}}.'})]);
  assert.equal(sent.length,1);assert.equal(result.charts.length,1);assert.equal(result.charts[0].title,'Exits forecast');
  assert.deepEqual(result.charts[0].series.map(x=>x.column),['actual','forecast','lower','upper']);
  assert.match(result.answer,/The forecast is (rising|falling|roughly flat)\./);
  assert.ok(!sent[0].instructions.includes('Ross Elementary School'));
});

test('A chart of a query result is drawn, and a bad column is sent back',async()=>{
  const bar=[{result:0,type:'bar',title:'Schools',x:'name',series:[{column:'window_exits',label:'Exits'}]}];
  const q=[{purpose:'Top',sql:'SELECT name, window_exits FROM school_summary ORDER BY window_exits DESC LIMIT 3'}];
  const {result}=await run('Chart it',[answer({queries:q,charts:bar,template:'Top school: {{r0.0.name}}.'})]);
  assert.equal(result.charts.length,1);assert.equal(result.charts[0].rows.length,3);
  const {sent}=await run('Chart it',[answer({queries:q,charts:[{...bar[0],x:'nope'}],template:'{{r0.0.name}}'}),say('OUT_OF_SCOPE')]);
  assert.match(sent[1].input.find(x=>x.type==='function_call_output').output,/no column/);
});

test('school_summary matches the dashboard for turnover, engagement, status and focus, and honors scoping',()=>{
  const guard={minRespondents:data.organization.minimum_respondents,endMonth:data.organization.end_month,items:data.items};
  const q=(sql,lockTeamId='')=>db.prepare(validateSql(sql,{...guard,lockTeamId})).all();
  const rows=q('SELECT * FROM school_summary');
  assert.equal(rows.length,109);
  const team=teamSummaries(data,{months:12}).find(t=>t.name==='Garrison Elementary School'),row=rows.find(r=>r.name==='Garrison Elementary School');
  assert.ok(Math.abs(row.window_turnover_pct-team.turnover*100)<.06);assert.equal(row.engagement,Math.round(team.engagement*100)/100);
  assert.equal(row.status,team.priority);assert.equal(row.focus_label,focusOf(team).label);
  assert.equal(q('SELECT status FROM school_summary ORDER BY rank_value DESC LIMIT 1')[0].status,'Priority');
  assert.deepEqual(q('SELECT name FROM school_summary','T036').map(r=>r.name),['Garrison Elementary School']);
  assert.throws(()=>validateSql('SELECT * FROM school_summary'),/not available/);
});

test('Ready-made views match the dashboard and a principal sees only their school',()=>{
  const guard={minRespondents:data.organization.minimum_respondents,endMonth:data.organization.end_month,items:data.items};
  const q=(sql,lockTeamId='')=>db.prepare(validateSql(sql,{...guard,lockTeamId})).all();
  const teams=teamSummaries(data,{months:12});
  const y=q("SELECT * FROM year_summary WHERE scope='District' ORDER BY school_year");
  assert.deepEqual(y.map(r=>r.school_year),['2021-22','2022-23','2023-24','2024-25','2025-26']);
  assert.deepEqual([y[4].exits,y[4].turnover_pct,y[4].summer_pct,y[4].school_year_pct],[1315,15.3,13.7,1.2]);
  const d=q("SELECT * FROM group_summary WHERE scope='District'")[0];
  assert.deepEqual([d.respondents,d.engagement,d.Q02,d.window_exits,d.window_turnover_pct,d.sites],[8592,3.56,3.55,teams.reduce((n,t)=>n+t.exits,0),15.3,109]);
  assert.equal(q("SELECT COUNT(*) AS n FROM group_summary WHERE level='group'")[0].n,7);
  assert.equal(q("SELECT COUNT(*) AS n FROM monthly_turnover WHERE scope='District'")[0].n,60);
  assert.equal(q("SELECT engagement FROM wave_trend WHERE scope='District' ORDER BY month DESC LIMIT 1")[0].engagement,3.56);
  assert.equal(q("SELECT item FROM item_scores WHERE scope LIKE '%Drew%' ORDER BY score LIMIT 1")[0].item,teams.find(t=>/Drew/.test(t.name)).gaps[0].label);
  for(const view of ['year_summary','wave_trend','item_scores','monthly_turnover'])
    assert.deepEqual([...new Set(q(`SELECT scope FROM ${view}`,'T036').map(r=>r.scope))],['Garrison Elementary School']);
  assert.throws(()=>q('SELECT * FROM group_summary','T036'));
});

test('When no guidance fits, the model is told to reply with LIMITS, so it is not shown the off-topic refusal',()=>{
  assert.ok(instructions(data).includes('If none fits, reply with LIMITS: and say the guidance library has nothing on this.'));
});

test('Guidance is attributed by its listed source, so team-written passages are not called Gallup guidance',()=>{
  const text=instructions(data);
  assert.ok(text.includes('never write the word Gallup in your own words'));
});

test('The action library joins to a school\'s focus so a plan can name real actions, for a district user and a principal',()=>{
  const guard={minRespondents:data.organization.minimum_respondents,endMonth:data.organization.end_month,items:data.items};
  const sql="SELECT s.focus_label, a.option_no, a.title, a.minutes_per_week FROM school_summary s JOIN action_library a ON a.item_code=s.focus_code WHERE s.name LIKE '%Garrison%' AND a.option_no<=2 ORDER BY a.option_no";
  const rows=db.prepare(validateSql(sql,guard)).all();
  assert.equal(rows.length,2);assert.deepEqual(rows.map(r=>r.option_no),[1,2]);assert.equal(rows[0].focus_label,'Resources');assert.equal(rows[0].title,'Barrier resolution huddle');assert.equal(rows[0].minutes_per_week,10);
  assert.equal(db.prepare(validateSql(sql,{...guard,lockTeamId:data.teams.find(t=>/Garrison/.test(t.name)).id})).all().length,2);
  assert.match(instructions(data),/action_library\(item_code/);
});

test('An answer cannot credit Gallup for a passage that is not Gallup’s; it is sent back, then withheld',async()=>{
  const bad=answer({template:'Gallup’s guidance is to agree a fair routine. {{passage:m-development}}'});
  const fixed=answer({template:'The Demo Manager Playbook says to agree a fair routine. {{passage:m-development}}'},'c2');
  const message='What does Gallup guidance say about recognition?';
  const documentsOnly=documents.filter(d=>d.id==='m-development');
  const {result,sent}=await run(message,[bad,fixed],{documents:documentsOnly});
  assert.equal(sent.length,2);assert.match(result.answer,/^The Demo Manager Playbook/);
  const {result:stubborn}=await run(message,[bad],{documents:documentsOnly});
  assert.match(stubborn.answer,/could not check/);assert.equal(stubborn.check.passed,false);
  // A source's exact name stays allowed.
  const only=documents.filter(d=>d.id==='g-plan');
  const {sent:once}=await run(only[0].title,[answer({template:'Team summary of State of the Team Conversation Outline: {{passage:g-plan}}'})],{documents:only});
  assert.equal(once.length,1);
});

test('Quoting a real Gallup passage does not let the model’s own advice be credited to Gallup',async()=>{
  const only=documents.filter(d=>d.id==='gal-sott-q04');
  const {result,sent}=await run(only[0].title,[answer({template:'Gallup’s guidance is to agree a routine. {{passage:gal-sott-q04}}'}),answer({template:'Agree a routine with staff. {{passage:gal-sott-q04}}'},'c2')],{documents:only});
  assert.equal(sent.length,2);assert.match(result.answer,/^Agree a routine/);
});

test('A guidance answer sent as plain text that fails a check gets a rewrite, not the off-topic refusal',async()=>{
  const only=documents.filter(d=>d.id==='m-development');
  const {result,sent}=await run('How should we handle recognition?',[say('Gallup says agree a routine. {{passage:m-development}}'),say('Agree a routine with staff. {{passage:m-development}}')],{documents:only});
  assert.equal(sent.length,2);assert.equal(result.outOfScope,undefined);assert.match(result.answer,/^Agree a routine/);
  assert.match(sent[1].input.at(-1).content,/Gallup/);
});

test('Action tasks have no final period, so a sentence can continue after one',()=>{
  const rows=db.prepare(validateSql('SELECT task FROM action_library',{minRespondents:9,items:data.items,endMonth:data.organization.end_month})).all();
  assert.ok(rows.length>=36&&rows.every(r=>!/[.\s]$/.test(r.task)));
  assert.match(instructions(data),/often NOT the lowest score/);
});

test('The analyst gives every school the same status, focus and attention order as the dashboard',()=>{
  for(const months of [3,6,12]){
    const app=teamSummaries(data,{months}).sort((a,b)=>b.rankValue-a.rankValue||a.id.localeCompare(b.id));
    const sql=db.prepare(validateSql('SELECT team_id,status,focus_label FROM school_summary ORDER BY rank_value DESC, team_id',{minRespondents:data.organization.minimum_respondents,items:data.items,endMonth:data.organization.end_month,months})).all();
    const line=(id,status,focus)=>`${id} ${status} ${focus}`;
    assert.deepEqual(sql.map(r=>line(r.team_id,r.status,r.focus_label)),app.map(t=>line(t.id,t.priority,t.focus?.label??null)),`${months} months`);
  }
});

test('A comparison written with its words swapped is sent back, not shown',async()=>{
  const sql=(low,other)=>`SELECT CASE WHEN s.engagement > d.engagement + 0.05 THEN 'higher than' WHEN s.engagement < d.engagement - 0.05 THEN '${low}' ELSE '${other}' END AS vs_district FROM school_summary s JOIN group_summary d ON d.scope='District' WHERE s.name LIKE '%Drew%'`;
  const reply=(low,other,id)=>answer({queries:[{purpose:'compare',sql:sql(low,other)}],template:'Drew is {{r0.0.vs_district}} the district.'},id);
  const {result,sent}=await run("What is Drew Elementary School's engagement?",[reply('about the same as','lower than'),reply('lower than','about the same as','c2')]);
  assert.equal(sent.length,2);assert.equal(result.answer,'Drew is lower than the district.');
  assert.deepEqual(swappedComparisons(sql('lower than','about the same as')),[]);
  // The same shape written the other way round, with a plain number, and reversed order are checked too.
  assert.equal(swappedComparisons("SELECT CASE WHEN a<b-1.0 THEN 'higher than' WHEN a>b+1.0 THEN 'lower than' ELSE 'about the same as' END").length,1);
  assert.deepEqual(swappedComparisons("SELECT CASE WHEN a<b THEN 'below' WHEN a>b THEN 'above' ELSE 'the same as' END, CASE WHEN x<3.6 THEN 'Watch' ELSE 'Stable' END"),[]);
});
