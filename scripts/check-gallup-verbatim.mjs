// Checks that every gal-* passage in data/knowledge.json appears unaltered in its Gallup PDF.
// usage: node scripts/check-gallup-verbatim.mjs <dir with pdftotext -enc UTF-8 output of the four numbered PDFs>
import fs from 'node:fs';
import path from 'node:path';

const dir=process.argv[2];
if(!dir)throw new Error('Pass the folder holding the pdftotext output.');
const FILES={'Gallup Employee Engagement Hierarchy':'01_Gallup_Employee_Engagement_Hierarchy','Interpreting Your Engagement Results':'02_Interpreting_Your_Engagement_Results',
  'State of the Team Conversation Outline':'03_State_of_the_Team_Conversation_Outline','Five Signs of an Effective State of the Team Conversation':'04_Five_Signs_of_an_Effective_Team_Conversation'};
// Layout only: whitespace, bullet and check-mark glyphs, soft hyphens, curly quotes. Words and punctuation must match.
const norm=s=>s.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[­•✓-]/g,'').replace(/\s+/g,'');
const pdf=Object.fromEntries(Object.entries(FILES).map(([src,f])=>[src,norm(fs.readFileSync(path.join(dir,f+'.txt'),'utf8'))]));
const docs=JSON.parse(fs.readFileSync(new URL('../data/knowledge.json',import.meta.url),'utf8')).filter(d=>d.id.startsWith('gal-'));
const bad=docs.filter(d=>!pdf[d.source]?.includes(norm(d.text)));
for(const d of bad)console.log('not verbatim:',d.id);
console.log(`${docs.length-bad.length}/${docs.length} passages verbatim`);
process.exit(bad.length?1:0);
