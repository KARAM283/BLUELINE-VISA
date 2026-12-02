import { useEffect, useMemo, useState } from 'react'
import { Circle, RefreshCw, Users, UserRound, BriefcaseBusiness } from 'lucide-react'
import { supabase } from './lib/supabase'
import { EmployeeProfileModal } from './EmployeesPanel'

type Staff = {
  id:string
  full_name:string
  phone:string|null
  job_title:string|null
  department:string|null
  avatar_path:string|null
  is_active:boolean
  is_online?:boolean
  last_seen_at:string|null
  current_section:string|null
  current_action:string|null
}

const ONLINE_WINDOW=90000
const sectionLabel:Record<string,string>={overview:'Overview',cases:'VISA',documents:'Documents','travel-operations':'Travel Operations',pipedrive:'Pipedrive',employees:'Employees',settings:'System settings'}

export default function DashboardEmployees(){
  const [staff,setStaff]=useState<Staff[]>([])
  const [avatars,setAvatars]=useState<Record<string,string>>({})
  const [selected,setSelected]=useState<string|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')

  async function load(){
    if(!supabase)return
    setBusy(true);setError('')
    try{
      const [{data:profiles,error:profileError},{data:presence,error:presenceError}]=await Promise.all([
        supabase.from('profiles').select('id,full_name,phone,job_title,department,avatar_path,is_active').eq('is_active',true).order('full_name'),
        supabase.from('employee_presence').select('user_id,is_online,last_seen_at,current_section,current_action')
      ])
      if(profileError)throw profileError
      if(presenceError)throw presenceError
      const byUser=new Map((presence??[]).map(row=>[row.user_id,row]))
      const rows=(profiles??[]).map(p=>{
        const state=byUser.get(p.id)
        return {...p,is_online:Boolean(state?.is_online),last_seen_at:state?.last_seen_at??null,current_section:state?.current_section??null,current_action:state?.current_action??null} as Staff
      })
      setStaff(rows)
      const signed=await Promise.all(rows.filter(p=>p.avatar_path).map(async p=>{
        const result=await supabase!.storage.from('employee-avatars').createSignedUrl(p.avatar_path!,3600)
        return [p.id,result.data?.signedUrl||''] as const
      }))
      setAvatars(Object.fromEntries(signed.filter(item=>item[1])))
    }catch(e){setError(e instanceof Error?e.message:'Could not load employee presence')}
    finally{setBusy(false)}
  }

  useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),20000);return()=>window.clearInterval(timer)},[])

  const online=useMemo(()=>staff.filter(p=>p.is_online&&p.last_seen_at&&Date.now()-new Date(p.last_seen_at).getTime()<ONLINE_WINDOW),[staff])
  const offline=useMemo(()=>staff.filter(p=>!online.some(o=>o.id===p.id)),[staff,online])
  const selectedStaff=staff.find(p=>p.id===selected)

  const groupStyle={border:'1px solid var(--line,#e8edf4)',borderRadius:14,padding:14,minWidth:0,background:'var(--surface,#fbfcfe)'} as const
  const cardStyle={display:'flex',alignItems:'center',gap:10,width:'100%',minWidth:0,padding:'10px 9px',border:'1px solid var(--line,#e8edf4)',borderRadius:11,background:'var(--panel,#fff)',color:'var(--text,#24334a)',textAlign:'left' as const,cursor:'pointer'} 

  function personCard(person:Staff,isOnline:boolean){
    return <button key={person.id} type="button" onClick={()=>setSelected(person.id)} style={cardStyle}>
      {avatars[person.id]?<img src={avatars[person.id]} alt="" style={{width:46,height:46,flex:'0 0 46px',borderRadius:14,objectFit:'cover'}}/>:<span style={{width:46,height:46,flex:'0 0 46px',borderRadius:14,display:'grid',placeItems:'center',background:'var(--accent-soft,#eaf1fa)',color:'var(--accent,#31577f)',fontSize:19,fontWeight:750}}>{person.full_name?.trim().slice(0,1).toUpperCase()||<UserRound size={20}/>}</span>}
      <span style={{display:'block',flex:1,minWidth:0}}><b style={{display:'block',fontSize:12,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{person.full_name||'Unnamed employee'}</b><small style={{display:'block',fontSize:10,color:'var(--muted,#8490a1)',marginTop:4,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{person.job_title||person.department||'Employee'}</small><small style={{display:'block',fontSize:9,color:'var(--muted,#8490a1)',marginTop:3}}>{isOnline?(person.current_action||sectionLabel[person.current_section||'']||'Active in the system'):(person.last_seen_at?'Last seen '+new Date(person.last_seen_at).toLocaleString('en-GB'):'Not signed in yet')}</small></span>
      <span style={{display:'flex',alignItems:'center',gap:5,fontSize:9,fontWeight:700,color:isOnline?'#16a36a':'#8994a5',whiteSpace:'nowrap'}}><Circle size={8} fill="currentColor"/>{isOnline?'Online':'Offline'}</span>
    </button>
  }

  return <section className="panel" style={{marginBottom:20}}>
    <div className="panel-head" style={{marginBottom:15}}><div><h2 style={{display:'flex',alignItems:'center',gap:8}}><Users size={19}/> Team presence</h2><p>See who is online and open any employee profile.</p></div><button className="secondary-btn" type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={14}/> Refresh</button></div>
    {error&&<div className="error-line" style={{marginBottom:12}}>{error}</div>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:14}}>
      <div style={groupStyle}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:11}}><b style={{fontSize:12,color:'#16a36a'}}>Online now</b><span style={{fontSize:11,color:'var(--muted,#8490a1)'}}>{online.length}</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(235px,1fr))',gap:8}}>{online.map(p=>personCard(p,true))}{!online.length&&<div style={{padding:18,textAlign:'center',fontSize:11,color:'var(--muted,#8490a1)'}}>No employees online right now.</div>}</div></div>
      <div style={groupStyle}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:11}}><b style={{fontSize:12,color:'var(--muted,#8490a1)'}}>Offline</b><span style={{fontSize:11,color:'var(--muted,#8490a1)'}}>{offline.length}</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(235px,1fr))',gap:8}}>{offline.map(p=>personCard(p,false))}{!offline.length&&<div style={{padding:18,textAlign:'center',fontSize:11,color:'var(--muted,#8490a1)'}}>Everyone is online.</div>}</div></div>
    </div>
    <div style={{fontSize:9,color:'var(--muted,#8490a1)',marginTop:10,display:'flex',alignItems:'center',gap:6}}><BriefcaseBusiness size={12}/> Presence refreshes automatically every 20 seconds. Online status expires after 90 seconds without a heartbeat.</div>
    {selectedStaff&&<EmployeeProfileModal userId={selectedStaff.id} onClose={()=>setSelected(null)} isEnglish/>}
  </section>
}
