'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,CheckCircle2,KeyRound,ShieldCheck,Sparkles,Unplug} from 'lucide-react';
import {SCHOOL_AZURE_ENDPOINT,DEMO_AZURE_DEPLOYMENT,providerName} from '../lib/ai-provider.mjs';

const dateTime=value=>new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
export default function AISettings(){
  const [status,setStatus]=useState(null),[model,setModel]=useState(DEMO_AZURE_DEPLOYMENT),[busy,setBusy]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [provider,setProvider]=useState('azure'),[endpoint,setEndpoint]=useState(SCHOOL_AZURE_ENDPOINT);
  const keyInput=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try{
        const response=await fetch('/api/ai-settings',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw new Error('Could not load AI settings. Reload the page to try again.');
        const result=await response.json();setStatus(result);
        const selectedProvider=result.connected?result.provider:result.defaultProvider;
        setProvider(selectedProvider);setEndpoint(result.endpoint||result.defaultEndpoint);
        setModel(result.connected?result.model:selectedProvider==='openai'?result.defaultModel:DEMO_AZURE_DEPLOYMENT);
      }catch(e){if(!controller.signal.aborted)setError(e.message);}
      finally{if(!controller.signal.aborted)setBusy(false);}
    }
    load();return()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!status?.connected)return;
    const timer=setTimeout(()=>{setStatus(prev=>({...prev,connected:false}));setMessage('Your AI session expired. Enter your key to reconnect.');},Math.max(0,status.expiresAt-Date.now()));
    return()=>clearTimeout(timer);
  },[status?.connected,status?.expiresAt]);
  async function connect(event){
    event.preventDefault();if(busy)return;
    const apiKey=keyInput.current.value.trim();
    keyInput.current.value='';setBusy(true);setError('');setMessage('');
    try{
      const response=await fetch('/api/ai-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey,model:model.trim(),provider,endpoint:provider==='azure'?endpoint.trim():''})});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not connect. Try again.');
      setStatus(prev=>({...prev,...result}));setMessage('Connection tested successfully. You can return to the workspace and ask the analyst.');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function disconnect(){
    setBusy(true);setError('');setMessage('');
    try{
      const response=await fetch('/api/ai-settings',{method:'DELETE'});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not disconnect. Try again.');
      setStatus(prev=>({...prev,connected:false}));setMessage('Your personal key has been removed from this browser session.');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function changeProvider(value){
    setProvider(value);setModel(value==='openai'?status.defaultModel:DEMO_AZURE_DEPLOYMENT);keyInput.current.value='';setError('');setMessage('');
  }
  return <div className="settings-shell">
    <header className="settings-header"><a href="/dashboard" className="brand" aria-label="Ground Truth home"><img className="brand-lockup" src="/brand/gt-lockup-stacked.svg" alt="" width="85" height="104"/><img className="brand-mark-only" src="/brand/gt-mark.svg" alt="" width="52" height="34"/></a><a href="/dashboard" className="button"><ArrowLeft size={16}/> Back to workspace</a></header>
    <main className="settings-main">
      <div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE · CONNECTIONS</div><h1>AI settings</h1><p>Connect your school AI service to the analyst.</p></div></div>
      <section className="panel settings-card" aria-labelledby="connection-heading" aria-busy={busy}>
        <div className="settings-card-heading"><span className="settings-symbol"><KeyRound size={23}/></span><div><h2 id="connection-heading">Your AI connection</h2><p>This connection applies only to this browser session.</p></div></div>
        <div className={`connection-status ${status?.connected?'connected':''}`}>
          {status?.connected?<CheckCircle2 size={19}/>:<Sparkles size={19}/>}
          <div><strong>{status?.connected?'Connected':status?.projectKeyAvailable?'Project connection available':status?'Not connected':'Checking connection…'}</strong>
          <p>{status?.connected?`${providerName(status.provider)} · ${status.model} · Tested ${dateTime(status.verifiedAt)} · Expires ${dateTime(status.expiresAt)}`:status?.projectKeyAvailable?'The analyst can use the project connection. Add your key to use your school account instead.':'The dashboard and action plans work without a key. The AI analyst and AI plan help need a connection.'}</p>{status?.connected&&status.provider==='azure'&&<p>{status.endpoint}</p>}</div>
        </div>
        {status&&!status.configured&&<p className="analyst-notice">Personal AI connections are not available on this deployment yet.</p>}
        <form onSubmit={connect} className="settings-form">
          <label htmlFor="ai-provider">Provider</label>
          <select id="ai-provider" name="provider" value={provider} onChange={e=>changeProvider(e.target.value)} disabled={busy||!status?.configured}><option value="azure">Azure OpenAI · school resource</option>{status?.directOpenAI&&<option value="openai">OpenAI · direct API (developer only)</option>}</select>
          {provider==='azure'&&<><label htmlFor="azure-endpoint">Azure resource endpoint</label><input id="azure-endpoint" name="endpoint" type="url" value={endpoint} onChange={e=>setEndpoint(e.target.value)} required maxLength={200} autoComplete="off" spellCheck={false} disabled={busy||!status?.configured} aria-describedby="endpoint-help"/><p id="endpoint-help">Pre-filled for school resource gw-sb-12. Use the endpoint supplied with your key.</p></>}
          <label htmlFor="openai-key">{provider==='azure'?'Azure API key':'OpenAI API key'}</label>
          <input ref={keyInput} id="openai-key" name="apiKey" type="password" placeholder={provider==='azure'?'Enter your Azure resource key':'sk-…'} autoComplete="off" spellCheck={false} autoCapitalize="none" required minLength={20} maxLength={512} disabled={busy||!status?.configured} aria-describedby="key-help"/>
          <p id="key-help">Your key is hidden and cleared from this field when you connect. To replace it, enter a new key.</p>
          <label htmlFor="openai-model">{provider==='azure'?'Deployment name':'Model'}</label>
          <input id="openai-model" name="model" value={model} onChange={e=>setModel(e.target.value)} required maxLength={100} autoComplete="off" spellCheck={false} disabled={busy||!status?.configured} aria-describedby="model-help"/>
          <p id="model-help">{provider==='azure'?<>Pre-filled with {DEMO_AZURE_DEPLOYMENT}, the deployment this app was evaluated with. Test &amp; connect confirms access; portal access is not required. If your school assigned a different deployment, enter its exact name or ask the person who supplied your key. The deployment must support the Responses API and structured outputs.</>:'Use a model your school allows that supports structured outputs in the Responses API.'}</p>
          <div className="settings-actions"><button className="button primary" type="submit" disabled={busy||!status?.configured}><Sparkles size={16}/>{busy&&status?'Working…':status?.connected?'Test & replace key':'Test & connect'}</button>{status?.connected&&<button className="button" type="button" onClick={disconnect} disabled={busy}><Unplug size={16}/> Disconnect</button>}</div>
        </form>
        {error&&<p className="settings-feedback error" role="alert">{error}</p>}
        {message&&<p className="settings-feedback" role="status">{message}</p>}
      </section>
      <section className="settings-explainer" aria-labelledby="privacy-heading"><ShieldCheck size={22}/><div><h2 id="privacy-heading">Private to your session</h2><p>Your key is encrypted in a secure cookie that page scripts cannot read. It expires after eight hours and is never included in plan exports. Disconnect removes the cookie from this browser.</p><p>Test & connect makes one small request to your selected provider. Analyst questions then use that account’s API allowance. The connected provider receives your questions, school names and guidance text. AI plan help also sends the plan text you wrote, including review notes, and any handbook excerpts you ask it to check. The dataset’s survey scores, turnover figures and staff comments are not sent; the app calculates its figures itself.</p></div></section>
      <p className="settings-footnote">The AI model helps interpret your question and writes the wording. All reported metrics come from the synthetic workforce dataset.</p>
    </main>
  </div>;
}
