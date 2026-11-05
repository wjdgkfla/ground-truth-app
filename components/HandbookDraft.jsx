'use client';
import {useRef,useState} from 'react';
import {Upload,FileText} from 'lucide-react';
import {handbookTypes,handbookLimits} from '../lib/read-handbook.mjs';
import {matchingPassages} from '../lib/handbook.mjs';

export default function HandbookDraft({documents,onUpload,theme,context,options,onChoose}) {
  const [pending,setPending] = useState(false);
  const [message,setMessage] = useState('');
  const [draft,setDraft] = useState(null);
  const fileInput = useRef(null);
  const titles = [...new Set(documents.map(document => document.title))];
  const feasible = options.filter(option => option.feasible);
  async function generate() {
    setMessage('');
    setDraft(null);
    const query = [theme,context.concern,context.goal,...feasible.map(action=>action.title+' '+action.task)].join(' ');
    const passages = matchingPassages(documents,query);
    if (!passages.length) {
      setMessage('No matching passage found. Add the relevant section of your plan or handbook.');
      return;
    }
    setPending(true);
    try {
      const {minutes,budget,authority} = context;
      const response = await fetch('/api/handbook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        theme,capacity:{minutes,budget,authority},passages:passages.map(p=>p.text)
      })});
      const result = await response.json();
      if (!response.ok || result.notice) {
        setMessage(result.error || result.notice || 'Please try again.');
        return;
      }
      const action = feasible.find(option=>option.id===result.actionId);
      const source = passages[result.index];
      if (!action || !source || !result.quote?.trim() || !source.text.includes(result.quote)) throw new Error();
      setDraft({action,source,quote:result.quote});
    } catch {
      setMessage('Could not verify a handbook draft. Try again or choose an action manually.');
    } finally {
      setPending(false);
    }
  }
  return <section className="option-card handbook-upload">
    <div className="handbook-upload-heading">
      <div><h3>School plan or handbook</h3><p className="small muted">{handbookLimits}</p></div>
      <button type="button" className="button" onClick={()=>fileInput.current?.click()}><Upload size={15}/> Add document</button>
      <input ref={fileInput} hidden type="file" accept={handbookTypes} onChange={onUpload}/>
    </div>
    {titles.map(title=><p key={title} style={{overflowWrap:'anywhere'}}><FileText size={14} aria-hidden="true"/> {title}</p>)}
    <p className="small muted">The file stays in this tab. Drafting sends up to five matching excerpts to your connected model.</p>
    <button type="button" className="button" disabled={pending || !documents.length || !feasible.length} onClick={generate}>{pending?'Checking excerpts…':'Draft a next step'}</button>
    {message && <p role="status">{message}</p>}
    {draft && <article><h4>{draft.action.title}</h4><p>{draft.action.task}</p>
      <blockquote>{draft.quote}</blockquote><p>{draft.source.title} · {draft.source.pdfPage?'page':'passage'} {draft.source.page}</p>
      <details><summary>Read the source passage</summary><p>{draft.source.text}</p></details>
      <button type="button" className="button" onClick={()=>onChoose(draft.action.id)}>Choose this action</button>
    </article>}
  </section>;
}
