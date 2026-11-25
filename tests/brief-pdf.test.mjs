import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecisionPlan} from '../lib/interventions.mjs';
import {briefPdf} from '../lib/brief-pdf.mjs';
import {loadData} from '../lib/server-data.mjs';
import {overview} from '../lib/analytics.mjs';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';

test('Leadership brief exports as a real PDF carrying the plan and special characters',async()=>{
  const team={id:'T01',name:'Test team',manager:'Alex',unit:'Emergency',averageHeadcount:20,engagement:3,turnover:.2,overtime:.1,respondents:15,months:12,gaps:[{label:'Resources',value:2.5}]};
  const plan=createDecisionPlan(team,'Resources',{concern:'Equipment is hard to find — again',change:'New manager',goal:'Resolve “barriers” in two shifts',minutes:30,budget:500,authority:'manager',teamAgreed:true},'Q02-2','Staff prefer a checklist','2026-10-16');
  const metrics=overview(loadData());
  const bytes=new Uint8Array(await (await briefPdf({scope:'Meridian',metrics,teams:metrics.teams,plans:[plan]})).arrayBuffer());
  assert.equal(new TextDecoder().decode(bytes.slice(0,5)),'%PDF-');
  const pdf=await getDocument({data:bytes}).promise;let text='';
  for(let i=1;i<=pdf.numPages;i++)text+=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ');
  assert.match(text,/Meridian leadership brief/);assert.match(text,/Equipment is hard to find/);assert.match(text,/Resolve .{0,2}barriers.{0,2} in two shifts/);
});

test('Action plans export as a PDF with every plan in it',async()=>{
  const {plansPdf}=await import('../lib/brief-pdf.mjs');
  const team={id:'T01',name:'Test team',manager:'Alex',unit:'Emergency',averageHeadcount:20,engagement:3,turnover:.2,overtime:.1,respondents:15,months:12,gaps:[{label:'Resources',value:2.5}]};
  const plan=createDecisionPlan(team,'Resources',{concern:'Supplies are hard to find',change:'New manager',goal:'Fix gaps in two days',minutes:30,budget:500,authority:'manager',teamAgreed:true},'Q02-2','Staff prefer a checklist','2026-10-16');
  const bytes=new Uint8Array(await (await plansPdf({scope:'Meridian',plans:[plan]})).arrayBuffer());
  assert.equal(new TextDecoder().decode(bytes.slice(0,5)),'%PDF-');
  const pdf=await getDocument({data:bytes}).promise;let text='';
  for(let i=1;i<=pdf.numPages;i++)text+=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ');
  assert.match(text,/Meridian action plans/);assert.match(text,/Supplies are hard to find/);
});
