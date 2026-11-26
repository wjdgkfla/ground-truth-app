import test from 'node:test';
process.env.ALLOW_DIRECT_OPENAI='1'; // these tests cover the developer-only direct OpenAI path too
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {setImmediate} from 'node:timers/promises';
import {transformSync} from 'next/dist/build/swc/index.js';
import {createAISession,readAISession,sessionCookie,SESSION_SECONDS} from '../lib/ai-session.mjs';
import {modelInterpret} from '../lib/model.mjs';
import {loadData} from '../lib/server-data.mjs';
import {GET,POST,DELETE} from '../app/api/ai-settings/route.js';
import {POST as analyst} from '../app/api/analyst/route.js';
import {azureEndpoint,SCHOOL_AZURE_ENDPOINT} from '../lib/ai-provider.mjs';

const key='sk-test-school-key-1234567890',secondKey='sk-test-another-browser-1234567890';
const filters={teamId:'',siteId:'',months:12};
let address=0;
function request(method='GET',body,extra={},path='ai-settings'){
  return new Request(`https://demo.example/api/${path}`,{method,headers:{host:'demo.example',origin:'https://demo.example','x-forwarded-for':`test-${++address}`,'Content-Type':'application/json',...extra},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
}
function configure(t){
  const names=['AI_SESSION_SECRET','OPENAI_API_KEY','OPENAI_MODEL','NODE_ENV'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  process.env.AI_SESSION_SECRET=randomBytes(32).toString('hex');
  process.env.NODE_ENV='production';delete process.env.OPENAI_API_KEY;delete process.env.OPENAI_MODEL;
  t.after(()=>{for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}});
}
function output(overrides={}){
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({intent:'overview',teamId:'',siteId:'',months:12,...overrides})}]}]});
}

const componentUrl=new URL('../components/AISettings.jsx',import.meta.url),require=createRequire(componentUrl);
const {code}=transformSync(readFileSync(componentUrl,'utf8'),{filename:componentUrl.pathname,jsc:{target:'es2022',parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const elements=node=>Array.isArray(node)?node.flatMap(elements):node&&typeof node==='object'?[node,...elements(node.props?.children)]:[];
const text=node=>Array.isArray(node)?node.map(text).join(''):node&&typeof node==='object'?text(node.props?.children):String(node??'');
function mountSettings(t){
  let cursor=0,dirty=true,tree;
  const values=[],dependencies=[],cleanups=[],pending=[],keyField={value:''};
  t.after(()=>cleanups.forEach(cleanup=>cleanup?.()));
  const hooks={
    useState(initial){const i=cursor++;if(!(i in values))values[i]=initial;return [values[i],value=>{values[i]=typeof value==='function'?value(values[i]):value;dirty=true;}];},
    useRef(initial){const i=cursor++;return values[i]??={current:initial};},
    useEffect(effect,deps){const i=cursor++;if(!dependencies[i]||deps.some((value,j)=>!Object.is(value,dependencies[i][j]))){dependencies[i]=deps;pending.push(()=>{cleanups[i]?.();cleanups[i]=effect();});}},
  };
  const module={exports:{}};
  new Function('require','module','exports',code)(name=>name==='react'?hooks:require(name),module,module.exports);
  function render(){
    for(let i=0;dirty;i++){
      assert.ok(i<20,'Settings effects should settle');dirty=false;cursor=0;tree=module.exports.default();
      for(const node of elements(tree))if(node.props?.ref)node.props.ref.current=keyField;
      pending.splice(0).forEach(effect=>effect());
    }
    return tree;
  }
  render();
  return {render,keyField,field:id=>elements(render()).find(node=>node.props?.id===id),submit:()=>elements(render()).find(node=>node.type==='form').props.onSubmit({preventDefault(){}})};
}

// With guidance vectors built, an analyst question also embeds the question once on the same resource (lib/retrieval.mjs).
// Check those calls and return only the model calls.
function embeddingCalls(calls,apiKey){
  const embeds=calls.filter(c=>c.url.includes('/embeddings'));
  assert.ok(embeds.length<=1,'at most one embedding call per question');
  for(const c of embeds){
    assert.equal(c.url,'https://gw-sb-12.openai.azure.com/openai/deployments/text-embedding-3-small/embeddings?api-version=2024-02-01');
    assert.equal(c.headers['api-key'],apiKey);assert.equal(c.headers.Authorization,undefined);assert.equal(c.redirect,'error');
  }
  return calls.filter(c=>!c.url.includes('/embeddings'));
}
test('AI session encrypts credentials, enforces expiry, rejects tampering and uses secure cookie flags',t=>{
  configure(t);
  const now=Date.now(),session=createAISession(key,'gpt-4.1-mini',{now});
  const cookie=sessionCookie(session.token),read=readAISession(request('GET',undefined,{cookie}),now);
  assert.equal(read.apiKey,key);assert.equal(read.model,'gpt-4.1-mini');
  assert.equal(read.expiresAt,now+SESSION_SECONDS*1000);
  assert.notEqual(createAISession(key,'gpt-4.1-mini',{now}).token,session.token);
  assert.equal(cookie.includes(key),false);assert.equal(Buffer.from(session.token,'base64url').includes(Buffer.from(key)),false);
  const attributes=cookie.split(';').map(s=>s.trim());
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path=/api',`Max-Age=${SESSION_SECONDS}`])assert.ok(attributes.includes(flag));
  assert.equal(readAISession(request('GET',undefined,{cookie}),read.expiresAt),null);
  const bytes=Buffer.from(session.token,'base64url');bytes[30]^=1;
  assert.equal(readAISession(request('GET',undefined,{cookie:sessionCookie(bytes.toString('base64url'))}),now),null);
  assert.equal(readAISession(request('GET')),null);
  process.env.AI_SESSION_SECRET=randomBytes(32).toString('hex');
  assert.equal(readAISession(request('GET',undefined,{cookie}),now),null);
});

test('Test/connect verifies a Responses call, isolates browser credentials and disconnects without exposing keys',async t=>{
  configure(t);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,...options});return output();});
  const response=await POST(request('POST',{apiKey:key,model:'gpt-4.1-mini'}));
  assert.equal(response.status,200);
  const status=await response.json(),cookie=response.headers.get('set-cookie').split(';')[0];
  assert.equal(status.connected,true);assert.equal(status.model,'gpt-4.1-mini');
  assert.equal(calls.length,1);assert.equal(calls[0].url,'https://api.openai.com/v1/responses');
  assert.equal(calls[0].headers.Authorization,`Bearer ${key}`);
  const sent=JSON.parse(calls[0].body);assert.equal(sent.store,false);assert.equal(sent.text.format.strict,true);
  assert.equal(sent.model,'gpt-4.1-mini');assert.equal(sent.max_output_tokens,250);assert.equal(sent.reasoning,undefined);
  assert.equal(JSON.stringify(status).includes(key),false);
  const reload=await GET(request('GET',undefined,{cookie}));
  assert.equal(reload.headers.get('cache-control'),'no-store');assert.equal((await reload.json()).connected,true);
  assert.equal(calls.length,1,'Reloading settings must not spend another API call');
  assert.equal((await (await GET(request())).json()).connected,false);

  process.env.OPENAI_API_KEY='sk-project-key-1234567890';
  const query=await analyst(request('POST',{message:'Show the workforce overview',filters},{cookie},'analyst'));
  assert.equal(query.status,200);assert.equal((await query.json()).mode,'AI analyst');
  assert.equal(calls.at(-1).headers.Authorization,`Bearer ${key}`);
  const second=await POST(request('POST',{apiKey:secondKey,model:'gpt-4.1-mini'}));
  const secondCookie=second.headers.get('set-cookie').split(';')[0];
  assert.equal(readAISession(request('GET',undefined,{cookie:secondCookie})).apiKey,secondKey);
  assert.equal(readAISession(request('GET',undefined,{cookie})).apiKey,key);
  assert.equal(process.env.OPENAI_API_KEY,'sk-project-key-1234567890');
  const disconnected=await DELETE(request('DELETE',undefined,{cookie}));
  assert.equal(disconnected.status,200);assert.ok(disconnected.headers.get('set-cookie').split(';').map(s=>s.trim()).includes('Max-Age=0'));
  delete process.env.OPENAI_API_KEY;
  const unconnected=await analyst(request('POST',{message:'Show the workforce overview',filters},{},'analyst')),body=await unconnected.json();
  assert.equal(unconnected.status,409);assert.equal(body.needsKey,true);assert.match(body.error,/AI settings/);assert.equal(body.paragraphs,undefined);
});

test('Failed connections do not set a session or leak upstream error bodies; existing sessions survive',async t=>{
  configure(t);
  const working=createAISession(key,'gpt-4.1-mini'),cookie=sessionCookie(working.token);
  for(const [status,expectedCode]of [[401,'invalid_key'],[403,'access_denied'],[404,'model_unavailable'],[429,'quota_or_rate_limit'],[500,'service_unavailable']]){
    const mock=t.mock.method(globalThis,'fetch',async()=>new Response(`Secret upstream debug: ${secondKey}`,{status}));
    const response=await POST(request('POST',{apiKey:secondKey,model:'gpt-4.1-mini'},{cookie}));
    const body=await response.json();
    assert.equal(body.code,expectedCode);assert.equal(body.connected,undefined);assert.equal(response.headers.has('set-cookie'),false);
    assert.equal(JSON.stringify(body).includes(secondKey),false);assert.equal(readAISession(request('GET',undefined,{cookie})).apiKey,key);
    mock.mock.restore();
  }
});

test('Connection boundaries reject cross-site, malformed and oversized input without making API calls',async t=>{
  configure(t);let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return output();});
  assert.equal((await POST(request('POST',{apiKey:key},{origin:'https://other.example'}))).status,403);
  assert.equal((await DELETE(request('DELETE',undefined,{origin:'null'}))).status,403);
  assert.equal((await POST(request('POST',{apiKey:key},{'sec-fetch-site':'cross-site'}))).status,403);
  for(const body of ['{broken',null,{apiKey:'bad'},{apiKey:key,model:'../../evil'},{apiKey:'sk-'+ 'a'.repeat(513)}]){
    assert.equal((await POST(request('POST',body))).status,400);
  }
  assert.equal((await POST(request('POST','a'.repeat(2049)))).status,413);
  const headers={'x-forwarded-for':'one-address'};
  for(let i=0;i<5;i++)assert.equal((await POST(request('POST',{apiKey:'bad'},headers))).status,400);
  assert.equal((await POST(request('POST',{apiKey:key},headers))).status,429);
  process.env.AI_SESSION_SECRET='';
  assert.equal((await POST(request('POST',{apiKey:key}))).status,503);
  assert.equal((await (await GET(request())).json()).configured,false);assert.equal(calls,0);
});

test('Invalid or interrupted model output stays in guided mode and cannot create a verified connection',async t=>{
  configure(t);
  for(const value of [{teamId:'missing'},{siteId:false},{intent:'run_arbitrary_sql'},null]){
    const fetcher=async()=>value===null?Response.json({output:[]}):output(value);
    const result=await modelInterpret('Show overview',loadData(),filters,{apiKey:key,fetcher});
    assert.equal(result.mode,'Guided analyst');assert.equal(result.connectionError.code,'connection_failed');
  }
  t.mock.method(globalThis,'fetch',async()=>{throw new Error(`network error containing ${key}`);});
  const failed=await POST(request('POST',{apiKey:key}));
  assert.equal(failed.status,502);assert.equal(failed.headers.has('set-cookie'),false);
  assert.equal(JSON.stringify(await failed.json()).includes(key),false);
});

test('Azure connection uses the resource endpoint, api-key header and exact deployment through reload and analyst calls',async t=>{
  configure(t);
  const azureKey='a'.repeat(32),calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,...options});return output();});
  const response=await POST(request('POST',{provider:'azure',endpoint:SCHOOL_AZURE_ENDPOINT,apiKey:azureKey,model:'school-analytics-deployment'}));
  assert.equal(response.status,200);
  const body=await response.json(),cookie=response.headers.get('set-cookie').split(';')[0];
  assert.equal(body.provider,'azure');assert.equal(body.endpoint,SCHOOL_AZURE_ENDPOINT);assert.equal(body.model,'school-analytics-deployment');
  assert.equal(JSON.stringify(body).includes(azureKey),false);assert.equal(cookie.includes(azureKey),false);
  const session=readAISession(request('GET',undefined,{cookie}));
  assert.equal(session.apiKey,azureKey);assert.equal(session.provider,'azure');assert.equal(session.endpoint,SCHOOL_AZURE_ENDPOINT);
  assert.equal(readAISession(request('GET',undefined,{cookie}),session.expiresAt),null);
  assert.equal((await (await GET(request('GET',undefined,{cookie}))).json()).provider,'azure');
  assert.equal(calls.length,1);
  process.env.OPENAI_API_KEY=key;
  const analysis=await analyst(request('POST',{message:'Show workforce overview',filters},{cookie},'analyst'));
  assert.equal((await analysis.json()).mode,'AI analyst');
  const modelCalls=embeddingCalls(calls,azureKey);
  assert.equal(modelCalls.length,2);
  for(const call of modelCalls){
    assert.equal(call.url,'https://gw-sb-12.openai.azure.com/openai/responses?api-version=2025-03-01-preview');
    assert.equal(call.headers['api-key'],azureKey);assert.equal(call.headers.Authorization,undefined);
    assert.equal(call.redirect,'error');
    const sent=JSON.parse(call.body),verify=call===modelCalls[0];assert.equal(sent.model,'school-analytics-deployment');assert.equal(sent.store,false);
    if(verify){assert.equal(sent.text.format.strict,true);assert.equal(sent.max_output_tokens,1600);}else{assert.equal(sent.tools.length,1);assert.equal(sent.max_output_tokens,12000);}
    assert.equal(sent.reasoning,undefined);
  }
  assert.equal(process.env.OPENAI_API_KEY,key);
  const direct=await analyst(request('POST',{message:'Show workforce overview',filters},{},'analyst'));
  assert.equal((await direct.json()).mode,'AI analyst');
  assert.equal(calls.at(-1).url,'https://api.openai.com/v1/responses');assert.equal(calls.at(-1).headers.Authorization,`Bearer ${key}`);
  const sent=JSON.parse(calls.at(-1).body);assert.equal(sent.model,'gpt-4.1-mini');assert.equal(sent.max_output_tokens,12000);assert.equal(sent.reasoning,undefined);
});

for(const deployment of ['gpt-5.1','gpt-5.4'])test(`${deployment} connection retains its deployment for analyst requests without mini-only reasoning`,async t=>{
  configure(t);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,...options});return output();});
  const response=await POST(request('POST',{provider:'azure',endpoint:SCHOOL_AZURE_ENDPOINT,apiKey:'a'.repeat(32),model:deployment}));
  assert.equal(response.status,200);
  assert.equal((await response.json()).model,deployment);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  assert.equal(readAISession(request('GET',undefined,{cookie})).model,deployment);
  const result=await analyst(request('POST',{message:'Show workforce overview',filters},{cookie},'analyst'));
  assert.equal((await result.json()).mode,'AI analyst');
  const modelCalls=embeddingCalls(calls,'a'.repeat(32));
  assert.equal(modelCalls.length,2);
  for(const call of modelCalls){
    assert.equal(call.url,'https://gw-sb-12.openai.azure.com/openai/responses?api-version=2025-03-01-preview');
    const body=JSON.parse(call.body),verify=call===modelCalls[0];
    assert.equal(body.model,deployment);
    assert.deepEqual(body.reasoning,verify?undefined:{effort:'low'});
    assert.equal(body.max_output_tokens,verify?1600:12000);
    if(verify)assert.equal(body.text.format.strict,true);
  }
});

test('Azure accepts only HTTPS resource hosts and cannot route credentials to custom hosts or paths',async t=>{
  configure(t);let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return output();});
  assert.equal(azureEndpoint('https://GW-SB-12.openai.azure.com/'),SCHOOL_AZURE_ENDPOINT);
  assert.equal(azureEndpoint(SCHOOL_AZURE_ENDPOINT),SCHOOL_AZURE_ENDPOINT);
  const badEndpoints=['http://gw-sb-12.openai.azure.com/','https://127.0.0.1/','https://169.254.169.254/','https://gw-sb-12.openai.azure.com.evil.example/','https://evil.example/?host=gw-sb-12.openai.azure.com','https://user:password@gw-sb-12.openai.azure.com/','https://gw-sb-12.openai.azure.com:8443/','https://gw-sb-12.openai.azure.com/other-path','https://gw-sb-12.openai.azure.com/?api-key=secret','https://gw-sb-12.openai.azure.com/#fragment','https://gw-sb-12.openai.azure.com./',SCHOOL_AZURE_ENDPOINT+'openai/v1',SCHOOL_AZURE_ENDPOINT+'openai/v1/'];
  for(const endpoint of badEndpoints){
    assert.equal(azureEndpoint(endpoint),'');
    const candidate={provider:'azure',apiKey:'b'.repeat(32),model:'school-deployment',endpoint};
    assert.throws(()=>createAISession(candidate.apiKey,candidate.model,{provider:'azure',endpoint}));
    const response=await POST(request('POST',candidate));assert.equal(response.status,400);assert.equal(response.headers.has('set-cookie'),false);
    const result=await modelInterpret('Show overview',loadData(),filters,candidate);
    assert.equal(result.mode,'Guided analyst');
  }
  for(const candidate of [{provider:'custom',apiKey:key,model:'gpt-4.1-mini'},{provider:'azure',apiKey:'b'.repeat(32),endpoint:SCHOOL_AZURE_ENDPOINT},{provider:'azure',apiKey:'b'.repeat(32),endpoint:SCHOOL_AZURE_ENDPOINT,model:'../invalid'},{provider:'azure',apiKey:'with\nheader-injection'.repeat(3),endpoint:SCHOOL_AZURE_ENDPOINT,model:'school-deployment'}]){
    assert.equal((await POST(request('POST',candidate))).status,400);
  }
  assert.equal(calls,0);
});

test('Course gpt-5-mini deployment uses the approved Azure request for verification and analyst questions',async t=>{
  configure(t);
  const azureKey='d'.repeat(32),calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,...options});return output();});
  const response=await POST(request('POST',{provider:'azure',endpoint:SCHOOL_AZURE_ENDPOINT,apiKey:azureKey,model:'gpt-5-mini'}));
  assert.equal(response.status,200);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const analysis=await analyst(request('POST',{message:'Show workforce overview',filters},{cookie},'analyst'));
  assert.equal((await analysis.json()).mode,'AI analyst');
  const modelCalls=embeddingCalls(calls,azureKey);
  assert.equal(modelCalls.length,2);
  for(const call of modelCalls){
    assert.equal(call.url,'https://gw-sb-12.openai.azure.com/openai/responses?api-version=2025-03-01-preview');
    assert.equal(call.headers['api-key'],azureKey);assert.equal(call.headers.Authorization,undefined);assert.equal(call.redirect,'error');
    const sent=JSON.parse(call.body),verify=call===modelCalls[0];
    assert.equal(sent.model,'gpt-5-mini');assert.equal(sent.max_output_tokens,verify?1600:12000);assert.deepEqual(sent.reasoning,verify?{effort:'minimal'}:{effort:'low'});
    assert.equal(sent.store,false);if(verify)assert.equal(sent.text.format.strict,true);
  }
  calls.length=0;
  const result=await modelInterpret('Show overview',loadData(),filters,{provider:'azure',endpoint:SCHOOL_AZURE_ENDPOINT,apiKey:azureKey,model:'gpt-4.1-mini'});
  assert.equal(result.mode,'AI question interpretation');assert.equal(JSON.parse(calls[0].body).reasoning,undefined);
});

test('Incomplete and empty provider responses cannot verify or replace a session and keep analyst fallback explicit',async t=>{
  configure(t);
  const cookie=sessionCookie(createAISession(key,'gpt-4.1-mini').token),valid=await output().json();
  const responses=[{...valid,status:'incomplete',incomplete_details:{reason:'max_output_tokens'}},{status:'completed',output:[]},{status:'completed',output:[{type:'reasoning',summary:[]}]},{status:'completed',output:[{content:[{type:'output_text',text:''}]}]}];
  for(const provider of ['azure','openai'])for(const responseBody of responses){
    const connection={provider,apiKey:provider==='azure'?'e'.repeat(32):secondKey,model:provider==='azure'?'gpt-5-mini':'gpt-4.1-mini',endpoint:provider==='azure'?SCHOOL_AZURE_ENDPOINT:''};
    const mock=t.mock.method(globalThis,'fetch',async()=>Response.json(responseBody));
    const response=await POST(request('POST',connection,{cookie})),body=await response.json();
    assert.equal(response.status,502);assert.equal(body.code,'connection_failed');assert.equal(body.connected,undefined);assert.equal(response.headers.has('set-cookie'),false);
    assert.equal(JSON.stringify(body).includes(connection.apiKey),false);assert.equal(readAISession(request('GET',undefined,{cookie})).apiKey,key);
    const connectedCookie=sessionCookie(createAISession(connection.apiKey,connection.model,connection).token);
    const analysis=await analyst(request('POST',{message:'Show workforce overview',filters},{cookie:connectedCookie},'analyst')),result=await analysis.json();
    assert.equal(analysis.status,502);assert.match(result.error,/AI settings/);assert.equal(result.paragraphs,undefined);
    mock.mock.restore();
  }
});

test('Settings prefill the editable course deployment and keep provider changes separate from the active connection',async t=>{
  configure(t);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='/api/ai-settings')return options?.method==='POST'?POST(request('POST',options.body)):GET(request());
    calls.push({url,...options});return output();
  });
  const view=mountSettings(t);await setImmediate();
  assert.equal(view.field('ai-provider').props.value,'azure');assert.equal(view.field('azure-endpoint').props.value,'https://gw-sb-12.openai.azure.com/');
  assert.equal(view.field('openai-model').props.value,'gpt-5.4');assert.equal(view.field('openai-model').props.required,true);assert.equal(view.field('openai-model').props.disabled,false);
  assert.match(text(view.field('model-help')),/the deployment this app was evaluated with/);assert.match(text(view.field('model-help')),/Test & connect confirms access; portal access is not required/);
  view.keyField.value='f'.repeat(32);view.field('ai-provider').props.onChange({target:{value:'openai'}});
  assert.equal(view.keyField.value,'');assert.equal(view.field('openai-model').props.value,'gpt-4.1-mini');assert.equal(view.field('azure-endpoint'),undefined);
  view.field('ai-provider').props.onChange({target:{value:'azure'}});
  assert.equal(view.field('openai-model').props.value,'gpt-5.4');assert.equal(calls.length,0);
  view.keyField.value='f'.repeat(32);await view.submit();
  assert.equal(view.keyField.value,'');assert.equal(calls.length,1);assert.equal(JSON.parse(calls[0].body).model,'gpt-5.4');
  assert.match(text(view.render()),/Connected/);
  view.field('ai-provider').props.onChange({target:{value:'openai'}});
  assert.match(text(view.render()),/Azure OpenAI · gpt-5.4/);assert.equal(calls.length,1);
  view.field('ai-provider').props.onChange({target:{value:'azure'}});
  view.field('openai-model').props.onChange({target:{value:'school-custom-deployment'}});
  view.keyField.value='f'.repeat(32);await view.submit();
  assert.equal(JSON.parse(calls[1].body).model,'school-custom-deployment');assert.equal(JSON.parse(calls[1].body).reasoning,undefined);
});

test('Settings reload keeps saved deployments and direct OpenAI defaults independent of the course preset',async t=>{
  configure(t);process.env.OPENAI_MODEL='gpt-4.1';
  for(const [provider,model,endpoint]of [['azure','saved-azure-deployment',SCHOOL_AZURE_ENDPOINT],['openai','saved-openai-model','']]){
    const cookie=sessionCookie(createAISession(provider==='azure'?'f'.repeat(32):key,model,{provider,endpoint}).token);
    const mock=t.mock.method(globalThis,'fetch',async()=>GET(request('GET',undefined,{cookie})));
    const view=mountSettings(t);await setImmediate();
    assert.equal(view.field('ai-provider').props.value,provider);assert.equal(view.field('openai-model').props.value,model);
    view.field('ai-provider').props.onChange({target:{value:'openai'}});
    assert.equal(view.field('openai-model').props.value,'gpt-4.1');
    view.field('ai-provider').props.onChange({target:{value:'azure'}});
    assert.equal(view.field('openai-model').props.value,'gpt-5.4');assert.equal(view.field('azure-endpoint').props.value,SCHOOL_AZURE_ENDPOINT);
    mock.mock.restore();
  }
});

test('Azure failures report safe guidance without replacing a verified session or leaking upstream credentials',async t=>{
  configure(t);
  const cookie=sessionCookie(createAISession(key,'gpt-4.1-mini').token),azureKey='c'.repeat(32);
  for(const [status,code]of [[400,'invalid_request'],[401,'invalid_key'],[403,'access_denied'],[404,'model_unavailable'],[429,'quota_or_rate_limit'],[500,'service_unavailable']]){
    const mock=t.mock.method(globalThis,'fetch',async()=>new Response(azureKey,{status}));
    const response=await POST(request('POST',{provider:'azure',endpoint:SCHOOL_AZURE_ENDPOINT,model:'school-deployment',apiKey:azureKey},{cookie}));
    const body=await response.json();
    assert.equal(body.code,code);assert.equal(JSON.stringify(body).includes(azureKey),false);assert.equal(response.headers.has('set-cookie'),false);
    assert.equal(readAISession(request('GET',undefined,{cookie})).provider,'openai');
    mock.mock.restore();
  }
});

test('Previously issued OpenAI cookies still decrypt as direct connections after adding Azure',t=>{
  configure(t);process.env.AI_SESSION_SECRET='11'.repeat(32);
  // Wire fixture minted by the deployed pre-Azure session module, without provider or endpoint fields.
  const token='nQVLYfZBZEVUyBZVemYL7hvNocyrgSQZu2Kyd0U-7a6Tc0Ls97AJXpFiROcMj2efWrgKziHERno1yNGxaR5XwxwB9-1E1zKRgTgTPz4XmeT2ChFqf5NDlXUfPXGyB_eriNAHA4LCI3FI_qsDnQsz_XukQewo-pY';
  const session=readAISession(request('GET',undefined,{cookie:sessionCookie(token)}),1792176000000);
  assert.equal(session.provider,'openai');assert.equal(session.endpoint,'');assert.equal(session.apiKey,'sk-legacy-test-key-1234567890');assert.equal(session.model,'gpt-4.1-mini');
});
