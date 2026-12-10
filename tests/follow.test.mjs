import test from 'node:test';
import assert from 'node:assert/strict';
import {followTarget} from '../lib/follow.mjs';

const teams=['Garrison','Ross','Drew','Far'].map((name,i)=>({id:`T${i}`,name}));
const top=['Garrison','Ross','Drew'];
const answer=(...names)=>({agent:true,intent:'agent',evidence:{results:[{rows:names.map(name=>({name,turnover:1}))}]}});

test('AI answers move the page to their evidence',()=>{
  assert.deepEqual(followTarget('Which schools need support first?',answer('Garrison','Ross'),teams,top),{view:'focus',names:['Garrison','Ross']});
  assert.deepEqual(followTarget('Which schools are lowest on resources?',answer('Far','Ross'),teams,top),{view:'team',teamId:'T3'});
  assert.deepEqual(followTarget('How is Ross doing?',answer('Ross'),teams,top),{view:'team',teamId:'T1'});
  assert.deepEqual(followTarget('How much could better retention save?',answer(),teams,top),{view:'scenario',teamId:''});
  assert.deepEqual(followTarget('Which engagement items relate to turnover?',answer(),teams,top),{view:'drivers'});
  assert.deepEqual(followTarget('How has turnover changed over time?',answer(),teams,top),{view:'trend'});
  assert.deepEqual(followTarget('Which level has the highest turnover?',answer('Elementary'),teams,top),{view:'focus',names:[]});
  assert.equal(followTarget('What is the weather?',{agent:true,intent:'unsupported'},teams,top),null);
  assert.equal(followTarget('Hello there',answer(),teams,top),null);
});

test('a principal always lands on a screen they can see',()=>{
  const own=q=>followTarget(q,answer('Resources'),teams.slice(1,2),['Ross'],'T1');
  for(const q of ['How much could better retention save?','Which items relate to turnover?','What is my lowest item?'])assert.deepEqual(own(q),{view:'team',teamId:'T1'});
  assert.deepEqual(own('How has turnover changed over time?'),{view:'trend'});
  assert.equal(followTarget('Hello there',answer(),teams.slice(1,2),['Ross'],'T1'),null);
});
