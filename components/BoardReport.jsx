import {overview,focusItem,FOCUS_THRESHOLD,levelScores,schoolYearTurnover} from '../lib/analytics.mjs';
import {impactStory} from '../lib/exports.mjs';

const n=v=>v.toLocaleString('en-US');
const money=v=>v>=1e6?`$${(v/1e6).toFixed(1)}m`:`$${Math.round(v/1e3)}k`;
const STEPS=[
  ['Choose One Priority','The school talks with its team and picks one area from the survey results.'],
  ['Name an Owner and a Date','The principal agrees one action with staff, with an owner, a due date and a measure.'],
  ['Clear District Barriers','Anything outside a school’s authority goes to the superintendent’s office.'],
  ['Check Within a Quarter','The next survey and quarterly turnover show whether things have changed.'],
];

function Page({title='Board report',scope,number,children}){
  return <section className="rpt-page"><header className="rpt-head"><strong>Ground Truth</strong><span>{title} · {scope}</span><span>Page {number} of 2</span></header>{children}<p className="rpt-foot">Synthetic data, not official district statistics. Survey and turnover patterns are descriptive and do not show cause.</p></section>;
}

function Levels({levels,focus}){
  const lowest=levels.length?levels.reduce((a,b)=>b.value<a.value?b:a):null;
  const order=!focus?'':focus.value>=FOCUS_THRESHOLD?`${lowest.level} scores lowest, and ${focus.label} is the lowest item.`:lowest.level===focus.level?`${lowest.level} scores lowest, so start there with ${focus.label}.`:`${lowest.level} scores lowest, but ${focus.level==='Basic needs'?'basic needs come':`the ${focus.level.toLowerCase()} level comes`} first, starting with ${focus.label}.`;
  return <>
          <h3>Survey Ratings by Level</h3>
          {focus?<><p className="rpt-sub">Each level rests on the one below it. {order}</p>
          {[...levels].reverse().map(l=>{const isFocus=l.level===focus.level,codes=l.items.map(i=>Number(i.code.slice(1)));return <div className={`rpt-level${isFocus?' focus':''}`} key={l.level}><div><strong>{l.level}</strong><span>Questions {codes[0]} {codes.length>2?'to':'and'} {codes.at(-1)}</span></div><div><div className="rpt-bar"><i style={{width:`${l.value/5*100}%`}}/></div><p>{isFocus?`Question ${Number(focus.code.slice(1))}, ${focus.label}, scores ${focus.value.toFixed(2)}${focus.value<FOCUS_THRESHOLD?`, below our ${FOCUS_THRESHOLD} line`:', the lowest item'}, so focus on it first. The level’s ${l.value.toFixed(2)} is the average of its ${l.items.length} questions.`:l.level===lowest.level?'Lowest of the four levels':l.items.map((i,k)=>k?i.label.toLowerCase():i.label).join(', ')}</p></div><b>{l.value.toFixed(2)}</b></div>;})}</>:<p className="rpt-sub">Survey results are withheld for this selection.</p>}
  </>;
}

function Turnover({years,last,districtNote}){
  const totals=years.map(y=>y.total),max=Math.max(...totals,1);
  return <>
          <h3>Turnover by School Year</h3>
          <p className="rpt-sub">{years.every(y=>y.summer!=null&&y.summer>y.schoolYear)?'Most staff leave over the summer, and the rate':'The rate'} {totals.every(t=>t>=18&&t<=23)?'has stayed near one in five.':`has ranged from ${Math.min(...totals).toFixed(1)}% to ${Math.max(...totals).toFixed(1)}%.`}</p>
          <div className="rpt-chart" role="img" aria-label={years.map(y=>`${y.year}: ${y.total}%`).join(', ')}>{years.map(y=><div className={y===last?'current':''} key={y.year}><div className="rpt-plot"><b>{y.total.toFixed(1)}%</b><div style={{height:`${y.total/max*85}%`}}><i className="year" style={{flexGrow:y.summer==null?0:y.schoolYear}}/><i className="summer" style={{flexGrow:y.summer??1}}/></div></div><span>{y.year}</span></div>)}</div>
          <div className="rpt-legend"><span><i className="summer"/>Summer, June to August</span><span><i className="year"/>School year, September to May</span>{districtNote&&<span>Percentages include district units; the split is schools only</span>}</div>
  </>;
}

const focusOf=levels=>focusItem(levels.flatMap(l=>l.items).sort((a,b)=>a.value-b.value));

function commonFocus(teams){
  const counts={};
  for(const t of teams)if(t.focus)counts[t.focus.label]=(counts[t.focus.label]||0)+1;
  return {counts,prevalent:Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0]||'Withheld'};
}

// The headline banners, shared by the reports and the overview pages. Always the 12-month window.
export function DistrictBand({data,siteId}){
  const o=overview(data,{siteId,months:12});
  const years=schoolYearTurnover(data,{siteId});
  const last=years.filter(y=>!y.partial).at(-1)||years.at(-1);
  const {counts,prevalent}=commonFocus(o.teams);
  const cost=o.replacementCost,costText=cost>=1e6?`$${(cost/1e6).toFixed(2)}m`:money(cost);
  const district=o.teams.some(t=>t.unit==='District-level units');
  return <div className="rpt-banner"><div><span>Most Prevalent Area of Focus:</span><strong>{prevalent}</strong>{counts[prevalent]&&<p>First area to focus on in {counts[prevalent]} of {o.teams.length} {district?'schools and district units':o.teams.length===1?'school':'schools'}</p>}</div><h2>{last?.total>=18&&last.total<=22?'One in five':`${last?.total.toFixed(1)}% of`} staff left last year, an estimated {costText} to replace.</h2></div>;
}

export function SchoolBand({data,teamId,school}){
  const o=overview(data,{teamId,months:12});
  const focus=focusOf(levelScores(data,{teamId,months:12}));
  const cost=o.replacementCost,costText=cost>=1e6?`$${(cost/1e6).toFixed(2)}m`:money(cost);
  const staff=n(Math.round(o.averageHeadcount));
  return <div className="rpt-banner"><div><span>Your School’s Area of Focus:</span><strong>{focus?.label||'Withheld'}</strong><p>{school}</p></div><h2>{o.exits} of about {staff} staff left in the last 12 months, an estimated {costText} to replace.</h2></div>;
}

export default function BoardReport({data,siteId,scope,plans}){
  // Always the 12-month window, so cost and turnover describe the same year whatever the dashboard filter says.
  const o=overview(data,{siteId,months:12});
  const years=schoolYearTurnover(data,{siteId});
  const last=years.filter(y=>!y.partial).at(-1)||years.at(-1);
  const levels=levelScores(data,{siteId,months:12});
  const focus=focusOf(levels);
  // Price from deck slide 7 (team assumption); always the whole district, whatever the site filter says.
  const staff=overview(data,{months:12}).averageHeadcount;
  const fee=Math.round(Math.max(5000,6*Math.min(staff,10000)+3*Math.max(staff-10000,0)));
  const onePercent=o.averageHeadcount/100,kept=onePercent<10?onePercent.toFixed(1):String(Math.round(onePercent));
  const {prevalent}=commonFocus(o.teams);
  const cost=o.replacementCost,per=o.costPerExit||0,turnover=(o.turnover||0)*100,perPoint=o.averageHeadcount/100*per;
  const costText=cost>=1e6?`$${(cost/1e6).toFixed(2)}m`:money(cost);
  const change=o.engagement==null||o.previous.engagement==null?null:o.engagement-o.previous.engagement;
  const done=plans.filter(p=>p.actions.every(a=>a.status==='Done')).length;
  const district=o.teams.some(t=>t.unit==='District-level units');
  const flagged=o.teams.filter(t=>t.priority==='Priority').length;
  const inProgress=plans.filter(p=>p.actions.some(a=>a.status!=='Not started')&&p.actions.some(a=>a.status!=='Done')).length;
  const stats=[
    [o.teams.length,district?'schools and district units surveyed':'schools surveyed'],
    // 5 is the cap on the District Overview worklist.
    [flagged,flagged>5?'flagged as priority, 5 to look at first':'flagged as priority'],
    [inProgress,'plans in progress'],
    [done,'plans completed'],
  ];

  // The page margin is padding inside each page, so the print dialog's margin setting cannot clip it.
  // Declared here so other tabs keep their normal print margins.
  return <div className="rpt"><style>{'@page{size:letter;margin:0}'}</style>
    <Page scope={scope} number={1}>
      <DistrictBand data={data} siteId={siteId}/>
      <div className="rpt-cards">
        <div><span>Engagement</span><strong className="green">{o.engagement==null?'—':o.engagement.toFixed(2)}<small> out of 5</small></strong><p>{change==null?'From':`${change>=0?'Up':'Down'} ${Math.abs(change).toFixed(1)} since a year earlier, from`} {n(o.respondents)} respondents</p></div>
        <div><span>Voluntary departures, {last?.year}</span><strong>{last?.total.toFixed(1)}%</strong><p>{last?.summer==null?'Not split by summer and school year':`In schools alone, ${(last.summer+last.schoolYear).toFixed(1)}% left: ${last.summer.toFixed(1)}% over the summer and ${last.schoolYear.toFixed(1)}% during the school year`}</p></div>
        <div><span>Estimated replacement cost</span><strong>{costText}</strong><p>Based on 35% of salary for each person who left</p></div>
      </div>
      <div className="rpt-split">
        <div className="rpt-card">
          <Levels levels={levels} focus={focus}/>
        </div>
        <div className="rpt-card">
          <Turnover years={years} last={last} districtNote={data.teams.some(t=>t.unit==='District-level units'&&(!siteId||t.site_id===siteId))}/>
        </div>
      </div>
      <div className="rpt-card"><h3>Progress on Action Plans</h3>{!inProgress&&!done&&<p className="rpt-sub">No plans started yet</p>}
      <div className="rpt-stats">{stats.map(([v,label])=><div key={label}><strong>{v}</strong><span>{label}</span></div>)}</div></div>
    </Page>
    <Page scope={scope} number={2}>
      <h2 className="rpt-title">Plans, Progress and Projected Savings</h2>
      <div className="rpt-card"><h3>How Improvement Works</h3>
      <ol className="rpt-steps">{STEPS.map(([title,text],i)=><li key={title}><h4><b>{i+1}</b><span>{title}</span></h4><p>{text}</p></li>)}</ol></div>
      <div className="rpt-card"><h3>What Increased Retention Could Save <em>Predicted change, not a result</em></h3>
      <p className="rpt-sub">At the current cost estimate, each point of retention gained is worth about {money(perPoint)} a year.</p>
      <div className="rpt-savings">
        <div className="rpt-today"><span>Replacement cost today</span><strong>{costText}</strong><p>a year, with {(100-turnover).toFixed(1)}% of staff staying</p></div>
        <div>{[1,2,3].map(p=><div className="rpt-row" key={p}><div><strong>Retention rises {p} {p===1?'point':'points'}</strong><span>to {(100-turnover+p).toFixed(1)}%</span></div><div className="rpt-bar"><i style={{width:`${p*31.7}%`}}/></div><b>about {money(perPoint*p)}</b></div>)}</div>
      </div>
      <div className="rpt-box rpt-math">
        <p>1. {turnover.toFixed(1)}% of {n(Math.round(o.averageHeadcount))} staff is about {n(o.exits<100?o.exits:Math.round(o.exits/10)*10)} departures a year.</p>
        <p>2. {costText} ÷ {n(o.exits)} departures is about ${n(Math.round(per/100)*100)} to replace each person who leaves, or 35% of an average salary near ${n(Math.round(per/.35/1000)*1000)}. Spread across all staff, that is about ${n(Math.round(cost/o.averageHeadcount/100)*100)} per person each year.</p>
        <p>3. Each point of retention gained keeps about {kept} staff, and {kept} × ${n(Math.round(per/100)*100)} is about {money(perPoint)} a year.</p>
        <p className="rpt-price">Ground Truth’s proposed price is $6 per staff member a year ($3 above 10,000 staff, $5,000 minimum), about ${n(fee)} for the whole district. The price is our assumption. How much plans could reduce turnover is not yet known.</p>
      </div></div>
      <div className="rpt-box rpt-limits rpt-card"><h3>What This Report Cannot Show</h3>
        <p><strong>Why people left.</strong> Survey and turnover patterns describe what happened, not what caused it.</p>
        <p><strong>Whether plans work.</strong> Ground Truth advises on action plans and helps schools create, run and review them. We have not yet shown that these plans improve engagement, so every saving here is a projection.</p>
        <p><strong>Where funding choices bite.</strong> {prevalent==='Withheld'?'Actions':`${prevalent} actions`} that need district approval are the ones funding decisions affect most.</p>
      </div>
    </Page>
  </div>;
}

// The principal's own school only: no district figures, savings scenario or price.
// ponytail: page 2 is sized for a few plans; a long plan list runs onto a third page.
export function SchoolBrief({data,teamId,school,plans}){
  const o=overview(data,{teamId,months:12});
  const years=schoolYearTurnover(data,{teamId});
  const last=years.filter(y=>!y.partial).at(-1)||years.at(-1);
  const levels=levelScores(data,{teamId,months:12});
  const focus=focusOf(levels);
  const cost=o.replacementCost,costText=cost>=1e6?`$${(cost/1e6).toFixed(2)}m`:money(cost);
  const change=o.engagement==null||o.previous.engagement==null?null:o.engagement-o.previous.engagement;
  const stories=impactStory(plans);
  const page={title:'School brief',scope:school};
  return <div className="rpt"><style>{'@page{size:letter;margin:0}'}</style>
    <Page {...page} number={1}>
      <SchoolBand data={data} teamId={teamId} school={school}/>
      <div className="rpt-cards">
        <div><span>Engagement</span><strong className="green">{o.engagement==null?'—':o.engagement.toFixed(2)}<small> out of 5</small></strong><p>{change==null?'From':`${change>=0?'Up':'Down'} ${Math.abs(change).toFixed(1)} since a year earlier, from`} {n(o.respondents)} respondents</p></div>
        <div><span>Voluntary turnover, last 12 months</span><strong>{o.turnover==null?'—':`${(o.turnover*100).toFixed(1)}%`}</strong><p>{o.exits} voluntary {o.exits===1?'departure':'departures'}</p></div>
        <div><span>Estimated replacement cost</span><strong>{costText}</strong><p>Based on 35% of salary for each person who left</p></div>
      </div>
      <div className="rpt-split">
        <div className="rpt-card"><Levels levels={levels} focus={focus}/></div>
        <div className="rpt-card"><Turnover years={years} last={last}/></div>
      </div>
    </Page>
    <Page {...page} number={2}>
      <h2 className="rpt-title">Plans and Next Steps</h2>
      <div className="rpt-card"><h3>Your Action Plans</h3>
        {!plans.length&&<p className="rpt-sub">No plans yet. Start with {focus?focus.label:'one area'}.</p>}
        {plans.map(p=><div className="rpt-plan" key={p.id}><h4>{p.title}</h4>
          <table><thead><tr><th>Action</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead><tbody>{p.actions.map(a=><tr key={a.id}><td>{a.task}</td><td>{a.owner||'Not set'}</td><td>{a.dueDate||'Not set'}</td><td>{a.status}</td></tr>)}</tbody></table>
          {stories.find(x=>x.id===p.id)?.paragraphs.map((t,i)=><p key={i}>{t}</p>)}
        </div>)}
      </div>
      <div className="rpt-card"><h3>How Improvement Works</h3>
      <ol className="rpt-steps">{STEPS.map(([title,text],i)=><li key={title}><h4><b>{i+1}</b><span>{title}</span></h4><p>{text}</p></li>)}</ol></div>
      <div className="rpt-box rpt-limits rpt-card"><h3>What This Brief Cannot Show</h3>
        <p><strong>Why people left.</strong> Survey and turnover patterns describe what happened, not what caused it.</p>
        <p><strong>Whether plans work.</strong> We have not yet shown that action plans improve engagement.</p>
        <p><strong>A firm trend.</strong> One school is small, so a few departures can move the rate a lot.</p>
      </div>
    </Page>
  </div>;
}
