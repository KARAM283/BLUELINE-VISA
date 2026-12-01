import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { CSSProperties } from 'react'
import { Bot, RefreshCw, ShieldCheck, Zap, Link2, Unplug, Download, Upload, Archive, History } from 'lucide-react'
import { supabase } from './lib/supabase'

type Country = { id: string; name: string; iso2: string | null }
type Visa = { id: string; country_id: string; name: string }
type Pipeline = { id: string; name: string }

const launcherApps = [{id:'overview',name:'Overview'},{id:'cases',name:'VISA'},{id:'documents',name:'Documents'},{id:'travel-operations',name:'Travel Operations'},{id:'pipedrive',name:'Pipedrive'},{id:'employees',name:'Employees'},{id:'settings',name:'System settings'}]
type SettingsProps = { canManageIcons: boolean; iconOverrides: Record<string,string>; onSaveAppIcon: (appId:string,dataUrl:string|null)=>Promise<void> }

export default function SettingsPanel({canManageIcons,iconOverrides,onSaveAppIcon}:SettingsProps) {
  const [countries, setCountries] = useState<Country[]>([])
  const [visas, setVisas] = useState<Visa[]>([])
  const [pipelines, setPipelines] = useState<Pipeline[]>([])
  const [countryName, setCountryName] = useState('')
  const [countryCode, setCountryCode] = useState('')
  const [visaName, setVisaName] = useState('')
  const [visaCountry, setVisaCountry] = useState('')
  const [pipelineName, setPipelineName] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function load() {
    if (!supabase) return
    const [c, v, p] = await Promise.all([
      supabase.from('countries').select('id,name,iso2').order('name'),
      supabase.from('visa_types').select('id,country_id,name').order('name'),
      supabase.from('visa_pipelines').select('id,name').eq('is_active', true).order('created_at')
    ])
    const issue = c.error || v.error || p.error
    if (issue) { setError(issue.message); return }
    setCountries(c.data ?? []); setVisas(v.data ?? []); setPipelines(p.data ?? [])
  }
  useEffect(() => { void load() }, [])

  async function save(action: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true); setError(''); setNotice('')
    const result = await action()
    if (result.error) setError(result.error.message)
    else { setNotice('Saved successfully'); await load() }
    setBusy(false)
  }

  const field: CSSProperties = { border: '1px solid #e2e7ef', borderRadius: 8, padding: '10px 11px', minWidth: 0, background: '#fbfcfe', color: '#24334a', font: 'inherit', fontSize: 12 }
  const form: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 9, marginBottom: 16 }
  const card: CSSProperties = { background: '#fff', border: '1px solid #e9edf3', borderRadius: 12, padding: 17, marginBottom: 14 }
  const button: CSSProperties = { border: 0, borderRadius: 8, padding: '10px 14px', background: '#172943', color: '#fff', fontSize: 11, fontWeight: 600 }
  const heading: CSSProperties = { margin: '0 0 12px', fontSize: 14, color: '#1e2b40' }

  return <div>
    <PipedriveSettings />
    <GeminiAISettings />
    <BackupRestorePanel canManage={canManageIcons}/>
    <LauncherIconSettings canManage={canManageIcons} icons={iconOverrides} onSave={onSaveAppIcon}/>
    {notice && <div style={{ ...card, color: '#21865e', background: '#effaf4', fontSize: 11 }}>{notice}</div>}
    {error && <div className="error-banner">{error}</div>}
    <section style={card}>
      <h2 style={heading}>Countries</h2>
      <form style={form} onSubmit={e => { e.preventDefault(); void save(() => supabase!.from('countries').insert({ name: countryName.trim(), iso2: countryCode.trim().toUpperCase() || null })) }}>
        <input style={field} placeholder="Country name" value={countryName} onChange={e => setCountryName(e.target.value)} required />
        <input style={field} placeholder="ISO2 (optional)" maxLength={2} value={countryCode} onChange={e => setCountryCode(e.target.value)} />
        <button style={button} disabled={busy}>Add country</button>
      </form>
      <div style={{ fontSize: 11, color: '#647187' }}>{countries.length ? countries.map(x => x.name).join(' · ') : 'No countries have been added yet'}</div>
    </section>
    <section style={card}>
      <h2 style={heading}>Visa types</h2>
      <form style={form} onSubmit={e => { e.preventDefault(); void save(() => supabase!.from('visa_types').insert({ name: visaName.trim(), country_id: visaCountry })) }}>
        <select style={field} value={visaCountry} onChange={e => setVisaCountry(e.target.value)} required><option value="">Select country</option>{countries.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <input style={field} placeholder="Example: Tourist / Work / Study" value={visaName} onChange={e => setVisaName(e.target.value)} required />
        <button style={button} disabled={busy || !countries.length}>Add type</button>
      </form>
      <div style={{ fontSize: 11, color: '#647187' }}>{visas.length ? visas.map(x => `${countries.find(c => c.id === x.country_id)?.name ?? '—'}: ${x.name}`).join(' · ') : 'No visa types have been added'}</div>
    </section>
    <section style={card}>
      <h2 style={heading}>Pipelines</h2>
      <form style={form} onSubmit={e => { e.preventDefault(); void save(() => supabase!.rpc('create_visa_pipeline', { p_name: pipelineName.trim() })) }}>
        <input style={field} placeholder="Pipeline name" value={pipelineName} onChange={e => setPipelineName(e.target.value)} required />
        <button style={button} disabled={busy}>Add pipeline</button>
      </form>
      <div style={{ fontSize: 11, color: '#647187' }}>{pipelines.length ? pipelines.map(x => x.name).join(' · ') : 'No pipelines'}</div>
    </section>
  </div>
}



function BackupRestorePanel({canManage}:{canManage:boolean}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [events,setEvents]=useState<any[]>([]);
  const [archives,setArchives]=useState<any[]>([]);
  const [restoreFile,setRestoreFile]=useState<File|null>(null);
  const viteEnv = (import.meta as ImportMeta & { readonly env: { readonly VITE_SUPABASE_URL?: string; readonly VITE_SUPABASE_ANON_KEY?: string } }).env;
  const endpoint = viteEnv.VITE_SUPABASE_URL || '';
  const anon = viteEnv.VITE_SUPABASE_ANON_KEY || '';
  async function request(action:string,payload:Record<string,unknown>={},download=false){
    if(!supabase)throw new Error('Supabase is not connected');
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.access_token)throw new Error('Session expired. Please sign in again.');
    const response=await fetch(endpoint+'/functions/v1/backup-manager',{
      method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':anon},
      body:JSON.stringify({action,...payload})
    });
    if(!response.ok){let msg='The operation failed';try{msg=(await response.json()).error||msg}catch{}throw new Error(msg)}
    if(download)return response.blob();
    return response.json();
  }
  async function refresh(){
    setBusy(true);setError('');
    try{const data=await request('history');setEvents(data.events||[]);setArchives(data.archives||[])}
    catch(e){setError(e instanceof Error?e.message:'Could not load backup history')}
    finally{setBusy(false)}
  }
  useEffect(()=>{if(canManage)void refresh()},[canManage]);
  async function makeBackup(){
    setBusy(true);setError('');setMessage('');
    try{
      const blob=await request('snapshot',{},true) as Blob;
      const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='blue-line-visa-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);
      setMessage('Backup created and downloaded. A copy was saved to private backup storage.');
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Could not create backup')}
    finally{setBusy(false)}
  }
  async function restore(){
    if(!restoreFile)return;
    if(!window.confirm('Backup data will be merged with current data and matching records updated. Records not present in the backup will not be deleted. Continue?'))return;
    setBusy(true);setError('');setMessage('');
    try{
      const archive=JSON.parse(await restoreFile.text());
      const result=await request('restore',{archive});
      setMessage('Merge restore completed. Records: '+Object.values(result.restored||{}).reduce((a:any,b:any)=>a+b,0)+' · Files: '+result.files);
      setRestoreFile(null);await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Could not restore backup')}
    finally{setBusy(false)}
  }
  const card:CSSProperties={background:'var(--panel,#fff)',border:'1px solid var(--border,#e2e8f0)',borderRadius:14,padding:18,marginBottom:16,color:'var(--text,#1e2b40)'};
  const btn:CSSProperties={border:0,borderRadius:9,padding:'10px 14px',background:'#172943',color:'#fff',fontSize:11,fontWeight:700,cursor:'pointer',display:'inline-flex',alignItems:'center',gap:7};
  if(!canManage)return <section style={card}><h2 style={{margin:0,fontSize:15}}>Backup & Restore</h2><p style={{fontSize:12,color:'var(--muted)'}}>This feature is available to administrators only.</p></section>;
  return <section style={card}>
    <div style={{display:'flex',alignItems:'center',gap:11,marginBottom:14}}>
      <div style={{width:42,height:42,borderRadius:12,background:'#eaf2ff',color:'#2677cf',display:'grid',placeItems:'center'}}><Archive size={22}/></div>
      <div style={{flex:1}}><h2 style={{margin:0,fontSize:16}}>Backup & Restore</h2><p style={{margin:'4px 0 0',fontSize:11,color:'var(--muted)'}}>Back up and restore system data and attachments</p></div>
      <span style={{fontSize:10,color:'#15945f',fontWeight:700}}>ADMIN ONLY</span>
    </div>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button type="button" style={btn} disabled={busy} onClick={()=>void makeBackup()}><Download size={15}/>{busy?'Working...':'Download Full Backup'}</button>
      <button type="button" style={{...btn,background:'#eef3fa',color:'#24364e'}} disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/>Refresh history</button>
    </div>
    <div style={{display:'grid',gap:8,marginTop:15,padding:13,border:'1px solid var(--border,#e2e8f0)',borderRadius:10}}>
      <b style={{fontSize:12}}>Upload & Restore</b>
      <input type="file" accept=".json,application/json" disabled={busy} onChange={e=>setRestoreFile(e.target.files?.[0]||null)} />
      {restoreFile&&<div style={{fontSize:11,color:'var(--muted)'}}>{restoreFile.name} · {(restoreFile.size/1024/1024).toFixed(2)} MB</div>}
      <button type="button" style={{...btn,background:'#0d7656',width:'fit-content'}} disabled={busy||!restoreFile} onClick={()=>void restore()}><Upload size={15}/>Restore uploaded backup</button>
      <small style={{fontSize:10,color:'var(--muted)',lineHeight:1.7}}>Restore uses merge mode: matching records are updated and missing records are added. Existing extra records are not deleted.</small>
    </div>
    <div style={{marginTop:16}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}><b style={{fontSize:12}}>Full backups stored in the cloud</b><span style={{fontSize:10,color:'var(--muted)'}}>{archives.length} نسخة</span></div>
      {archives.length===0?<p style={{fontSize:11,color:'var(--muted)'}}>No full backups yet. Create the first backup using the button above.</p>:archives.map((x:any)=><div key={x.name} style={{display:'flex',justifyContent:'space-between',gap:8,padding:'9px 0',borderTop:'1px solid var(--border,#e2e8f0)',fontSize:11}}><span>{x.name}</span><span style={{color:'var(--muted)'}}>{x.created_at?new Date(x.created_at).toLocaleString():''}</span></div>)}
    </div>
    <div style={{marginTop:16}}>
      <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:8}}><History size={15}/><b style={{fontSize:12}}>Automatically saved activity log</b></div>
      <p style={{fontSize:10,color:'var(--muted)',margin:'0 0 8px'}}>Every insert, update, or delete in system tables is automatically logged as a traceable change.</p>
      <div style={{maxHeight:220,overflowY:'auto'}}>
        {events.slice(0,50).map((x:any)=><div key={x.id} style={{display:'grid',gridTemplateColumns:'1fr auto',gap:8,padding:'7px 0',borderTop:'1px solid var(--border,#e2e8f0)',fontSize:10}}><span><b>{x.operation}</b> · {x.table_name} · {x.row_id||'—'}</span><span style={{color:'var(--muted)'}}>{new Date(x.changed_at).toLocaleString()}</span></div>)}
        {!events.length&&<p style={{fontSize:11,color:'var(--muted)'}}>No activity recorded yet.</p>}
      </div>
    </div>
    {message&&<div style={{marginTop:12,padding:10,borderRadius:8,background:'#effaf4',color:'#21865e',fontSize:11}}>{message}</div>}
    {error&&<div style={{marginTop:12,padding:10,borderRadius:8,background:'#fff1f0',color:'#b42318',fontSize:11}}>{error}</div>}
  </section>
}

function PipedriveSettings() {
  const [apiToken, setApiToken] = useState('')
  const [configured, setConfigured] = useState(false)
  const [connected, setConnected] = useState(false)
  const [companyName, setCompanyName] = useState('')
  const [companyDomain, setCompanyDomain] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function invoke(action: string, token?: string) {
    if (!supabase) throw new Error('Supabase is not connected')
    const { data, error } = await supabase.functions.invoke('pipedrive-integration', {
      body: { action, ...(token ? { apiToken: token } : {}) }
    })
    if (error) {
      let detail = error.message || 'Service connection failed'
      const context = (error as { context?: unknown }).context
      if (context instanceof Response) {
        try { const result = await context.clone().json(); if (result?.error) detail = String(result.error) } catch {}
      }
      throw new Error(detail)
    }
    if (data?.error) throw new Error(data.error)
    return data
  }

  async function load() {
    try {
      const data = await invoke('config')
      setConfigured(!!data.configured)
      setConnected(!!data.connected)
      setCompanyName(data.companyName || '')
      setCompanyDomain(data.companyDomain || '')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load Pipedrive settings')
    } finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  async function test() {
    setBusy(true); setError(''); setMessage('')
    try {
      const data = await invoke('test', apiToken.trim() || undefined)
      setMessage('Successfully connected to Pipedrive account: ' + (data.account?.company || data.account?.name || 'Verified'))
    } catch (e) { setError(e instanceof Error ? e.message : 'Connection test failed') }
    finally { setBusy(false) }
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      const data = await invoke('save', apiToken.trim() || undefined)
      setConfigured(true); setConnected(true); setApiToken('')
      setCompanyName(data.account?.company || data.account?.name || 'Pipedrive')
      setCompanyDomain(data.account?.domain || '')
      const imported = await invoke('sync')
      setMessage('Account connected. Imported ' + imported.peopleCount + ' people and ' + imported.organizationCount + ' organizations from Pipedrive.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save connection') }
    finally { setBusy(false) }
  }
  async function disconnect() {
    if (!window.confirm('Disconnect Pipedrive and delete the saved connection key?')) return
    setBusy(true); setError(''); setMessage('')
    try {
      await invoke('disconnect')
      setConfigured(false); setConnected(false); setCompanyName(''); setCompanyDomain(''); setApiToken('')
      setMessage('Pipedrive account disconnected.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not disconnect account') }
    finally { setBusy(false) }
  }

  const card: CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18, marginBottom: 16 }
  const field: CSSProperties = { width: '100%', border: '1px solid #dbe2ec', borderRadius: 9, padding: '11px 12px', background: '#fbfcfe', color: '#24334a', font: 'inherit', fontSize: 12, minWidth: 0 }
  const btn: CSSProperties = { border: 0, borderRadius: 9, padding: '10px 14px', background: '#172943', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 }
  return <section style={card}>
    <div style={{display:'flex',alignItems:'center',gap:11,marginBottom:8}}>
      <div style={{width:40,height:40,borderRadius:11,background:'#e8f1ff',color:'#2864b4',display:'grid',placeItems:'center'}}><Link2 size={21}/></div>
      <div style={{flex:1}}><h2 style={{margin:0,fontSize:15,color:'#1e2b40'}}>Pipedrive CRM · System Connection</h2><p style={{margin:'4px 0 0',fontSize:11,color:'#7b8798'}}>Connect Blue Line Visa to your company's Pipedrive account</p></div>
      <span style={{fontSize:10,padding:'5px 9px',borderRadius:20,background:connected?'#eaf8f0':'#fff4e8',color:connected?'#21865e':'#b7791f'}}>{loading?'Checking...':connected?'Connected':'Not connected'}</span>
    </div>
    {loading ? <p style={{fontSize:11,color:'#778399'}}>Loading connection settings...</p> : <>
      {connected && <div style={{padding:12,borderRadius:9,background:'#f3f7fc',marginTop:13,marginBottom:13,fontSize:11,color:'#42536b'}}>
        <strong>{companyName || 'Pipedrive'}</strong>{companyDomain ? <span> · {companyDomain}</span> : null}
        <p style={{margin:'5px 0 0',color:'#718096'}}>Account verified and the API key is securely stored on the server.</p>
      </div>}
      <form onSubmit={save} style={{display:'grid',gap:12,marginTop:14}}>
        <label style={{display:'grid',gap:6,fontSize:11,color:'#526176'}}>Pipedrive API Token
          <input style={field} type="password" value={apiToken} onChange={e=>setApiToken(e.target.value)} placeholder={configured?'Saved key — leave blank or enter a new key':'Paste your Pipedrive API token'} autoComplete="new-password"/>
        </label>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button type="button" style={{...btn,background:'#eef2f8',color:'#34445d'}} disabled={busy||(!apiToken.trim()&&!configured)} onClick={()=>void test()}><ShieldCheck size={14}/>{busy?'Checking...':'Test connection'}</button>
          <button style={btn} disabled={busy||(!apiToken.trim()&&!configured)}><Link2 size={14}/>{busy?'Saving...':'Save and connect account'}</button>
          {configured && <button type="button" style={{...btn,background:'#fff1f0',color:'#b42318'}} disabled={busy} onClick={()=>void disconnect()}><Unplug size={14}/>Disconnect Account</button>}
        </div>
        <span style={{fontSize:10,color:'#8793a5',display:'inline-flex',alignItems:'center',gap:5}}><ShieldCheck size={13}/> The Pipedrive key is never sent to the browser or exposed to employees.</span>
      </form>
    </>}
    {message&&<div style={{marginTop:12,padding:10,borderRadius:8,background:'#effaf4',color:'#21865e',fontSize:11}}>{message}</div>}
    {error&&<div style={{marginTop:12,padding:10,borderRadius:8,background:'#fff1f0',color:'#b42318',fontSize:11}}>{error}</div>}
  </section>
}

function GeminiAISettings() {
  const [apiKey,setApiKey]=useState('')
  const [model,setModel]=useState('gemini-3.5-flash-lite')
  const [models,setModels]=useState<{name:string;displayName:string}[]>([])
  const [configured,setConfigured]=useState(false)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  async function invoke(body:Record<string,unknown>) {
    if(!supabase)throw new Error('Supabase is not connected')
    const {data,error}=await supabase.functions.invoke('passport-ocr',{body})
    if(error){
      let detail=error.message||'Service connection failed'
      const context=(error as {context?:unknown}).context
      if(context instanceof Response){try{const j=await context.clone().json();if(j?.error)detail=String(j.error)}catch{}}
      throw new Error(detail)
    }
    if(data?.error)throw new Error(data.error)
    return data
  }
  useEffect(()=>{let active=true;(async()=>{try{const d=await invoke({action:'config'});if(active){setConfigured(!!d.configured);setModel(d.model||'gemini-3.5-flash-lite')}}catch(e){if(active)setError(e instanceof Error?e.message:'Could not load settings')}finally{if(active)setLoading(false)}})();return()=>{active=false}},[])
  async function refreshModels(){
    setBusy(true);setError('');setMessage('')
    try{const d=await invoke({action:'models',apiKey});setModels(d.models||[]);if(!(d.models||[]).some((x:{name:string})=>x.name===model)&&d.models?.length)setModel(d.models[0].name);setMessage('Connected to Gemini and retrieved '+(d.models?.length||0)+' available models.')}
    catch(e){setError(e instanceof Error?e.message:'Could not retrieve models')}
    finally{setBusy(false)}
  }
  async function save(e:FormEvent){
    e.preventDefault();setBusy(true);setError('');setMessage('')
    try{const d=await invoke({action:'save',apiKey,model});setConfigured(true);setApiKey('');setMessage('Gemini settings saved. Active model: '+d.model)}
    catch(e){setError(e instanceof Error?e.message:'Could not save settings')}
    finally{setBusy(false)}
  }
  const card:CSSProperties={background:'#fff',border:'1px solid #e2e8f0',borderRadius:14,padding:18,marginBottom:16}
  const field:CSSProperties={width:'100%',border:'1px solid #dbe2ec',borderRadius:9,padding:'11px 12px',background:'#fbfcfe',color:'#24334a',font:'inherit',fontSize:12,minWidth:0}
  const btn:CSSProperties={border:0,borderRadius:9,padding:'10px 14px',background:'#172943',color:'#fff',fontSize:11,fontWeight:700,cursor:'pointer',display:'inline-flex',alignItems:'center',gap:7}
  return <section style={card}>
    <div style={{display:'flex',alignItems:'center',gap:11,marginBottom:8}}>
      <div style={{width:40,height:40,borderRadius:11,background:'#f0edff',color:'#6c63ff',display:'grid',placeItems:'center'}}><Bot size={21}/></div>
      <div style={{flex:1}}><h2 style={{margin:0,fontSize:15,color:'#1e2b40'}}>Gemini AI · AI Settings</h2><p style={{margin:'4px 0 0',fontSize:11,color:'#7b8798'}}>Manage the API key and passport recognition model</p></div>
      <span style={{fontSize:10,padding:'5px 9px',borderRadius:20,background:configured?'#eaf8f0':'#fff4e8',color:configured?'#21865e':'#b7791f'}}>{configured?'Connected':'Not configured'}</span>
    </div>
    {loading?<p style={{fontSize:11,color:'#778399'}}>Loading Gemini settings...</p>:<form onSubmit={save} style={{display:'grid',gap:12,marginTop:16}}>
      <label style={{display:'grid',gap:6,fontSize:11,color:'#526176'}}>Gemini API Key
        <input style={field} type="password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder={configured?'Key saved — enter a new key to replace it':'Paste Gemini API key here'} autoComplete="new-password"/>
      </label>
      <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto',gap:8,alignItems:'end'}}>
        <label style={{display:'grid',gap:6,fontSize:11,color:'#526176'}}>Active model
          <select style={field} value={model} onChange={e=>setModel(e.target.value)}>
            {(models.length?models:[{name:model,displayName:model},{name:'gemini-3.5-flash-lite',displayName:'Gemini 3.5 Flash-Lite (Fast and cost-efficient)'},{name:'gemini-3.8-flash',displayName:'Gemini 3.8 Flash'}]).map(x=><option key={x.name} value={x.name}>{x.displayName} · {x.name}</option>)}
          </select>
        </label>
        <button type="button" style={{...btn,background:'#eef2f8',color:'#34445d'}} disabled={busy||(!apiKey&&!configured)} onClick={()=>void refreshModels()}><RefreshCw size={14}/> Fetch models</button>
      </div>
      <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
        <button style={btn} disabled={busy||(!apiKey&&!configured)}><Zap size={14}/>{busy?'Saving and testing...':'Test connection and save settings'}</button>
        <span style={{fontSize:10,color:'#8793a5',display:'inline-flex',alignItems:'center',gap:5}}><ShieldCheck size={13}/> The key is stored on the server and is hidden from staff.</span>
      </div>
    </form>}
    {message&&<div style={{marginTop:12,padding:10,borderRadius:8,background:'#effaf4',color:'#21865e',fontSize:11}}>{message}</div>}
    {error&&<div style={{marginTop:12,padding:10,borderRadius:8,background:'#fff1f0',color:'#b42318',fontSize:11}}>{error}</div>}
  </section>
}


function LauncherIconSettings({canManage,icons,onSave}:{canManage:boolean;icons:Record<string,string>;onSave:(id:string,dataUrl:string|null)=>Promise<void>}) {
  const [busy,setBusy]=useState('')
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  async function handleFile(id:string,file?:File) {
    if(!file)return
    if(!file.type.startsWith('image/')){setError('Please select an image file');return}
    if(file.size>5*1024*1024){setError('Image size must not exceed 5 MB');return}
    setBusy(id);setError('');setMessage('')
    try {
      const dataUrl=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onerror=()=>reject(new Error('Could not read image'))
        reader.onload=()=>{
          const img=new Image()
          img.onerror=()=>reject(new Error('Invalid image file'))
          img.onload=()=>{
            const canvas=document.createElement('canvas');canvas.width=160;canvas.height=160
            const ctx=canvas.getContext('2d');if(!ctx)return reject(new Error('Could not process image'))
            const scale=Math.min(160/img.width,160/img.height);const w=img.width*scale,h=img.height*scale
            ctx.clearRect(0,0,160,160);ctx.drawImage(img,(160-w)/2,(160-h)/2,w,h)
            resolve(canvas.toDataURL('image/webp',0.86))
          }
          img.src=String(reader.result)
        }
        reader.readAsDataURL(file)
      })
      await onSave(id,dataUrl);setMessage('App icon updated successfully')
    } catch(e){setError(e instanceof Error?e.message:'Could not save app icon')}
    finally{setBusy('')}
  }
  async function reset(id:string){setBusy(id);setError('');setMessage('');try{await onSave(id,null);setMessage('Default app icon restored')}catch(e){setError(e instanceof Error?e.message:'Could not restore app icon')}finally{setBusy('')}}
  return <section className="launcher-icon-settings">
    <div className="launcher-icon-settings-heading"><div><h2>App Icons</h2><p>Customize the icon displayed in the app launcher and top bar.</p></div><span>APP LAUNCHER</span></div>
    {!canManage&&<p className="launcher-icon-permission">Only administrators can edit app icons.</p>}
    <div className="launcher-icon-settings-grid">{launcherApps.map(app=><div className="launcher-icon-setting" key={app.id}>
      <div className="launcher-icon-setting-preview">{icons[app.id]?<img src={icons[app.id]} alt=""/>:<span className="launcher-icon-default">{({overview:'◫',cases:'▣',documents:'▤','travel-operations':'✈',pipedrive:'↗',employees:'♙',settings:'⚙'} as Record<string,string>)[app.id]}</span>}</div>
      <b>{app.name}</b>
      {canManage&&<div className="launcher-icon-setting-actions"><label className="launcher-icon-upload">{busy===app.id?'Saving...':'Change photo'}<input type="file" accept="image/*" disabled={!!busy} onChange={e=>{void handleFile(app.id,e.target.files?.[0]);e.currentTarget.value=''}}/></label>{icons[app.id]&&<button type="button" disabled={!!busy} onClick={()=>void reset(app.id)}>استعادة</button>}</div>}
    </div>)}</div>
    {message&&<p className="launcher-icon-message">{message}</p>}{error&&<p className="launcher-icon-error">{error}</p>}
    <small className="launcher-icon-hint">الصور تُضغط تلقائياً إلى WebP بحجم مناسب قبل حفظها، والحد الأعلى للfile الأصلي 5MB.</small>
  </section>
}
