import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {transformSync} from 'next/dist/build/swc/index.js';
import {loadData} from '../lib/server-data.mjs';
import {createPlan,teamSummaries} from '../lib/analytics.mjs';
import {recordReview} from '../lib/interventions.mjs';

const componentUrl=new URL('../components/Dashboard.jsx',import.meta.url);
const require=createRequire(componentUrl);
const {code}=transformSync(readFileSync(componentUrl,'utf8'),{filename:componentUrl.pathname,jsc:{target:'es2022',parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const reviewUrl=new URL('../components/PlanFollowThrough.jsx',import.meta.url);
const {code:reviewCode}=transformSync(readFileSync(reviewUrl,'utf8'),{filename:reviewUrl.pathname,jsc:{target:'es2022',parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const data=loadData(),key='groundtruth-education-plans-v1';
const elements=node=>Array.isArray(node)?node.flatMap(elements):node&&typeof node==='object'?[node,...elements(node.props?.children)]:[];
const text=node=>Array.isArray(node)?node.map(text).join(''):node&&typeof node==='object'?text(node.props?.children):String(node??'');

function mount(t,raw,source=code,props={data,knowledge:[]}){
  let stored=raw,writes=0,cursor=0,dirty=true,tree;
  const backups=new Map();
  const sessionStorage={getItem:name=>name==='gt-user'?'super@meridian.demo':null};
  const values=[],dependencies=[],cleanups=[],pending=[],updates=[];
  t.after(()=>cleanups.forEach(cleanup=>cleanup?.()));
  for(const [name,value] of Object.entries({sessionStorage,location:{hash:''},localStorage:{getItem:name=>name===key?stored:(backups.get(name)??null),setItem:(name,value)=>{if(name===key){stored=value;writes++;}else backups.set(name,value);}},window:{addEventListener(){},removeEventListener(){}},document:{querySelector:()=>null}})){
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
    t.after(()=>original?Object.defineProperty(globalThis,name,original):delete globalThis[name]);
  }
  const hooks={
    useState(initial){const i=cursor++;if(!(i in values))values[i]=typeof initial==='function'?initial():initial;return [values[i],value=>{updates.push(()=>{values[i]=typeof value==='function'?value(values[i]):value;});dirty=true;}];},
    useRef(initial){const i=cursor++;return values[i]??={current:initial};},
    useMemo(fn){cursor++;return fn();},
    useEffect(effect,deps){const i=cursor++;if(!dependencies[i]||deps.some((v,j)=>!Object.is(v,dependencies[i][j]))){dependencies[i]=deps;pending.push(()=>{cleanups[i]?.();cleanups[i]=effect();});}},
  };
  const module={exports:{}};
  new Function('require','module','exports',source)(name=>name==='react'?hooks:name.endsWith('.jsx')?()=>null:require(name),module,module.exports);
  const Component=module.exports.default;
  function render(){
    for(let i=0;dirty;i++){
      assert.ok(i<20,'Component effects should settle');
      dirty=false;updates.splice(0).forEach(update=>update());cursor=0;
      tree=Component(props);
      // The session wrapper mounts the dashboard only after restoring the demo account.
      if(source===code && typeof tree?.type==='function') tree=tree.type(tree.props);
      pending.splice(0).forEach(effect=>effect());
    }
    return tree;
  }
  function click(find){const button=elements(render()).find(node=>node.type==='button'&&find(node));assert.ok(button);button.props.onClick();render();}
  render();
  return {render,click,backups,get stored(){return stored;},get writes(){return writes;}};
}

function delayedImport(view,plans){
  let resolve;
  const content=new Promise(done=>{resolve=done;});
  const input=elements(view.render()).find(node=>node.type==='input'&&node.props.accept==='.json');
  assert.ok(input);
  const target={files:[{size:100,text:()=>content}],value:'selected.json'};
  const completed=input.props.onChange({target});
  return async()=>{resolve(JSON.stringify(plans));await completed;assert.equal(target.value,'');view.render();};
}

function addPlan(view,plan){
  view.click(node=>text(node).includes('Create plan'));
  const builder=elements(view.render()).find(node=>typeof node.props?.onSave==='function');
  assert.ok(builder);builder.props.onSave(plan);view.render();
}

test('Dashboard reloads and edits long legacy text without replacing saved plans',t=>{
  const p=createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01'),long='Legacy team discussion. '.repeat(200);
  p.notes=long;p.actions=p.actions.map(a=>({...a,task:long,owner:long,measure:long}));
  const plans=[p,{...p,id:'another-legacy-plan',teamName:'Another team plan'}],view=mount(t,JSON.stringify(plans));
  assert.deepEqual(JSON.parse(view.stored),plans);
  view.click(node=>node.props['aria-label']==='Action Plans');
  view.click(node=>text(node).includes(p.teamName));
  const notes=elements(view.render()).find(node=>node.type==='textarea'&&node.props.value===long);
  assert.ok(notes);notes.props.onChange({target:{value:long+' Added note.'}});view.render();
  const saved=JSON.parse(view.stored);
  assert.equal(saved.length,2);assert.equal(saved[0].notes,long+' Added note.');assert.deepEqual(saved[0].actions,p.actions);assert.deepEqual(saved[1],plans[1]);
});

test('Dashboard retains original saved bytes after parse or validation failure',async t=>{
  for(const raw of ['{broken JSON',' {"saved":"original bytes"}\n',''])await t.test(JSON.stringify(raw),t=>{
    const view=mount(t,raw);
    view.click(node=>node.props['aria-label']==='Action Plans');
    assert.match(text(view.render()),/Browser saving is paused/);
    assert.equal(view.stored,raw);assert.equal(view.writes,0);
  });
});

test('Dashboard seeds and saves plans only when browser storage is empty',t=>{
  const view=mount(t,null),plans=JSON.parse(view.stored);
  assert.equal(plans.length,new Set(data.actions.map(a=>a.plan_id)).size);
  assert.ok(view.writes>0);
});

test('Saved plans load unchanged and no backup is written',t=>{
  const plan={...createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Recognition','2026-03-02'),notes:'Keep my edited discussion notes.'};
  const view=mount(t,JSON.stringify([plan]));
  assert.deepEqual(JSON.parse(view.stored),[plan]);
  assert.equal(view.backups.size,0);
});

test('Delayed and overlapping imports retain intervening edits, reviews and new plans',async t=>{
  const p={...createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01'),id:'original-plan'};
  const incoming={...p,id:'imported-plan'},other={...p,id:'other-import'},created={...p,id:'new-plan'};
  const view=mount(t,JSON.stringify([p]));
  view.click(node=>node.props['aria-label']==='Action Plans');
  const finishFirst=delayedImport(view,[incoming]),finishSecond=delayedImport(view,[other]);
  view.click(node=>text(node).includes(p.teamName));
  elements(view.render()).find(node=>node.type==='input'&&node.props['aria-label']==='Action 1 title').props.onChange({target:{value:'Edited while importing'}});
  view.render();
  elements(view.render()).find(node=>node.type==='textarea').props.onChange({target:{value:'Notes added while importing'}});
  view.render();
  const review=elements(view.render()).find(node=>typeof node.props?.onUpdate==='function');
  const updated=recordReview(review.props.plan,{date:'2026-10-16',nextDate:'2026-11-15',delivered:2,planned:4,feedback:'Delivery is improving',barrier:'Coverage',nextStep:'Adapt'},'2026-10-16');
  review.props.onUpdate(updated);view.render();
  addPlan(view,created);
  await finishSecond();await finishFirst();
  const saved=JSON.parse(view.stored);
  assert.deepEqual(saved.map(p=>p.id),['imported-plan','other-import','new-plan','original-plan']);
  assert.deepEqual(saved.find(p=>p.id==='original-plan'),updated);
  assert.deepEqual(saved.find(p=>p.id==='new-plan'),created);
  assert.match(text(view.render()),/1 plan imported\./);
});

test('Overlapping imports enforce the latest 200-plan limit without losing edits',async t=>{
  const p=createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01');
  const plans=Array.from({length:199},(_,i)=>({...p,id:`plan-${i}`})),view=mount(t,JSON.stringify(plans));
  view.click(node=>node.props['aria-label']==='Action Plans');
  const finishFirst=delayedImport(view,[{...p,id:'first-import'}]),finishSecond=delayedImport(view,[{...p,id:'second-import'}]);
  view.click(node=>text(node).includes(p.teamName));
  elements(view.render()).find(node=>node.type==='textarea').props.onChange({target:{value:'Retain this latest note'}});view.render();
  await finishFirst();
  const saved=view.stored;
  await finishSecond();
  assert.equal(view.stored,saved);assert.equal(JSON.parse(view.stored).length,200);
  assert.equal(JSON.parse(view.stored).find(p=>p.id==='plan-0').notes,'Retain this latest note');
  assert.match(text(view.render()),/200-plan browser limit/);assert.doesNotMatch(text(view.render()),/plans imported/);
});

test('Delayed imports validate the latest edited actions and leave rejected merges intact',async t=>{
  const p=createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01'),view=mount(t,JSON.stringify([p]));
  view.click(node=>node.props['aria-label']==='Action Plans');
  const finish=delayedImport(view,[{...p,id:'imported-plan'}]);
  view.click(node=>text(node).includes(p.teamName));
  elements(view.render()).find(node=>node.type==='input'&&node.props.type==='date').props.onChange({target:{value:''}});view.render();
  const saved=view.stored;
  await finish();
  assert.equal(view.stored,saved);assert.match(text(view.render()),/Invalid action in plan file/);assert.doesNotMatch(text(view.render()),/plans imported/);
});

test('A new plan created during a delayed import is included in capacity validation',async t=>{
  const p=createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01');
  const plans=Array.from({length:199},(_,i)=>({...p,id:`plan-${i}`})),view=mount(t,JSON.stringify(plans));
  view.click(node=>node.props['aria-label']==='Action Plans');
  const finish=delayedImport(view,[{...p,id:'imported-plan'}]);
  addPlan(view,{...p,id:'new-plan'});
  const saved=view.stored;
  await finish();
  assert.equal(view.stored,saved);assert.equal(JSON.parse(view.stored)[0].id,'new-plan');
  assert.match(text(view.render()),/200-plan browser limit/);
});

test('Review rendering tolerates invalid dates and retains native and save-time validation',t=>{
  const plan=createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01'),saved=[];
  const view=mount(t,null,reviewCode,{plan,today:'2026-10-16',onUpdate:p=>saved.push(p),onDownload(){}});
  const dates=()=>elements(view.render()).filter(node=>node.type==='input'&&node.props.type==='date');
  elements(view.render()).find(node=>node.type==='textarea').props.onChange({target:{value:'Employee feedback'}});view.render();
  const submit=()=>{elements(view.render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});view.render();};
  for(const value of ['20260-10-16','2026-13-01','2026-02-30','2026-10','']){
    dates()[0].props.onChange({target:{value}});view.render();
    assert.equal(dates()[0].props.value,value);assert.equal(dates()[0].props.required,true);
    assert.equal(dates()[0].props.min,plan.createdDate);assert.equal(dates()[0].props.max,'2026-10-16');
    assert.equal(dates()[1].props.min,undefined);
    submit();assert.equal(saved.length,0);assert.match(text(view.render()),/Review date must be/);
  }
  dates()[0].props.onChange({target:{value:'2026-10-15'}});view.render();
  assert.equal(dates()[1].props.min,'2026-10-16');assert.equal(dates()[1].props.required,true);
  dates()[1].props.onChange({target:{value:'20260-11-15'}});view.render();submit();
  assert.equal(saved.length,0);assert.match(text(view.render()),/Review date must be/);
  dates()[1].props.onChange({target:{value:'2026-11-15'}});view.render();submit();
  assert.equal(saved.length,1);assert.equal(saved[0].reviews[0].date,'2026-10-15');assert.equal(saved[0].reviewDue,'2026-11-15');
});

test('Plans saved against an older version of the data are backed up and dropped, and saving carries on',t=>{
  const p=createPlan(teamSummaries(data).find(t=>t.id==='T036'),'Resources','2026-03-01');
  const stale={...p,id:'P-old',teamId:'T08'},raw=JSON.stringify([stale,p]);
  const view=mount(t,raw);
  view.click(node=>node.props['aria-label']==='Action Plans');
  assert.doesNotMatch(text(view.render()),/Browser saving is paused/);
  assert.deepEqual(JSON.parse(view.stored).map(x=>x.id),[p.id]);assert.ok(view.writes>0);
  const [name,value]=[...view.backups].find(([k])=>/older-data-backup/.test(k));assert.ok(name);assert.equal(value,raw);
});
