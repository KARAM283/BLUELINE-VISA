import { useEffect, useState } from 'react'
import { Search, UserRound, Building2, FileText, X, ExternalLink, LoaderCircle } from 'lucide-react'
import { supabase } from './lib/supabase'

type Match = { id:string; kind:'individual'|'company_employee'|'pipedrive'; name:string; phone:string|null; passport:string|null; company:string|null; email?:string|null; source:any }
type Detail = { match:Match; record:any; companyName:string|null; attachments:{name:string;url:string;type:string}[]; cases:any[] }

export default function CustomerGlobalSearch({isEnglish}:{isEnglish:boolean}) {
 const [query,setQuery]=useState('')
 const [matches,setMatches]=useState<Match[]>([])
 const [searching,setSearching]=useState(false)
 const [selected,setSelected]=useState<Detail|null>(null)
 const [detailLoading,setDetailLoading]=useState(false)
 const [error,setError]=useState('')
 const label=(ar:string,en:string)=>isEnglish?en:ar

 useEffect(()=>{
  const term=query.trim()
  if(term.length<2){setMatches([]);setSearching(false);setError('');return}
  let alive=true
  const timer=window.setTimeout(async()=>{
   if(!supabase)return
   setSearching(true);setError('')
   try{
    const pattern='%'+term.replace(/[,%]/g,'')+'%'
    const [individuals,employees,pipedrive]=await Promise.all([
     supabase.from('individual_customers').select('id,full_name,phone,nationality,passport_number,passport_issue_date,passport_expiry_date,passport_path,profile_photo_path,parent_customer_id,created_at').or('full_name.ilike.'+pattern+',phone.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(30),
     supabase.from('company_employees').select('id,company_id,full_name,phone,email,nationality,passport_number,passport_issue_date,passport_expiry_date,passport_path,profile_photo_path,created_at').or('full_name.ilike.'+pattern+',phone.ilike.'+pattern+',passport_number.ilike.'+pattern+',email.ilike.'+pattern).limit(30),
     supabase.from('pipedrive_people').select('external_id,name,phone,email,organization_name,raw_data').or('name.ilike.'+pattern+',phone.ilike.'+pattern+',email.ilike.'+pattern).limit(30)
    ])
    const failure=individuals.error||employees.error||pipedrive.error
    if(failure)throw failure
    const employeeRows=employees.data??[]
    const companyIds=[...new Set(employeeRows.map(x=>x.company_id))]
    const companyResult=companyIds.length?await supabase.from('companies').select('id,name').in('id',companyIds):{data:[],error:null}
    if(companyResult.error)throw companyResult.error
    const companyMap=new Map((companyResult.data??[]).map(x=>[x.id,x.name]))
    const results:Match[]=[
     ...(individuals.data??[]).map(x=>({id:x.id,kind:'individual' as const,name:x.full_name,phone:x.phone,passport:x.passport_number,company:null,source:x})),
     ...employeeRows.map(x=>({id:x.id,kind:'company_employee' as const,name:x.full_name,phone:x.phone,passport:x.passport_number,company:companyMap.get(x.company_id)||label('Unknown company','Unknown company'),email:x.email,source:x})),
     ...(pipedrive.data??[]).map(x=>({id:x.external_id,kind:'pipedrive' as const,name:x.name,phone:x.phone,passport:null,company:x.organization_name,email:x.email,source:x}))
    ]
    if(alive)setMatches(results)
   }catch(e){if(alive)setError(e instanceof Error?e.message:label('Could not search customers','Could not search customers'))}
   finally{if(alive)setSearching(false)}
  },280)
  return()=>{alive=false;window.clearTimeout(timer)}
 },[query,isEnglish])

 async function openMatch(match:Match){
  const client=supabase
  if(!client)return
  setSelected(null);setDetailLoading(true);setError('')
  try{
   if(match.kind==='pipedrive'){
    setSelected({match,record:match.source,companyName:match.company,attachments:[],cases:[]})
    return
   }
   const table=match.kind==='individual'?'individual_customers':'company_employees'
   const key=match.kind==='individual'?'customer_id':'employee_id'
   const attachmentTable=match.kind==='individual'?'individual_customer_attachments':'company_employee_attachments'
   const [recordResult,attachmentResult]=await Promise.all([
    client.from(table).select('*').eq('id',match.id).single(),
    client.from(attachmentTable).select('*').eq(key,match.id).order('created_at',{ascending:false})
   ])
   if(recordResult.error)throw recordResult.error
   if(attachmentResult.error)throw attachmentResult.error
   const record=recordResult.data
   let companyName:string|null=null
   if(match.kind==='company_employee'&&record.company_id){
    const company=await client.from('companies').select('name').eq('id',record.company_id).maybeSingle()
    companyName=company.data?.name??match.company
   }
   const paths=[record.passport_path,...(attachmentResult.data??[]).map((x:any)=>x.file_path)].filter((x):x is string=>Boolean(x))
   const signed=paths.length?await client.storage.from('employee-passports').createSignedUrls(paths,3600):{data:[]}
   const urlMap=new Map((signed.data??[]).map(x=>[x.path,x.signedUrl]))
   const attachments:{name:string;url:string;type:string}[]=[]
   if(record.passport_path&&urlMap.get(record.passport_path))attachments.push({name:label('Passport','Passport'),url:urlMap.get(record.passport_path)!,type:'passport'})
   for(const item of attachmentResult.data??[]){const url=urlMap.get(item.file_path);if(url)attachments.push({name:item.file_name,url,type:item.mime_type||'file'})}
   const phone=record.phone
   const casesQuery=client.from('visa_cases').select('id,case_number,customer_full_name,customer_phone,date_of_birth,expire_date,status,created_at').order('created_at',{ascending:false}).limit(50)
   const caseResult=phone?await casesQuery.eq('customer_phone',phone):await casesQuery.ilike('customer_full_name',record.full_name)
   if(caseResult.error)throw caseResult.error
   const cases=caseResult.data??[]
   const caseIds=cases.map(x=>x.id)
   const docs=caseIds.length?await client.from('case_documents').select('id,case_id,storage_path,original_filename,mime_type,uploaded_at').in('case_id',caseIds).order('uploaded_at',{ascending:false}):{data:[],error:null}
   if(docs.error)throw docs.error
   if(docs.data?.length){
    const signedCases=await Promise.all(docs.data.map(async(doc:any)=>{const result=await client.storage.from('visa-case-documents').createSignedUrl(doc.storage_path,3600);return result.data?.signedUrl?{name:doc.original_filename,url:result.data.signedUrl,type:doc.mime_type||'file',caseId:doc.case_id}:null}))
    for(const item of signedCases)if(item)attachments.push(item)
   }
   setSelected({match,record,companyName,attachments,cases})
  }catch(e){setError(e instanceof Error?e.message:label('Could not open customer profile','Could not open customer profile'))}
  finally{setDetailLoading(false)}
 }

 return <section style={{margin:'18px 0 24px',padding:20,border:'1px solid var(--border)',borderRadius:16,background:'var(--panel)'}}>
  <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:12}}><div style={{width:42,height:42,borderRadius:12,display:'grid',placeItems:'center',background:'var(--accent-soft,#eaf1fb)',color:'var(--accent,#2864a5)'}}><Search size={20}/></div><div><b style={{fontSize:16}}>{label('Global customer search','Global customer search')}</b><p style={{margin:'4px 0 0',fontSize:11,color:'var(--muted)'}}>{label('Find an independent customer or company employee and open their complete profile and documents.','Find an individual or a company employee, then open their full profile and documents.')}</p></div></div>
  <div style={{position:'relative'}}><Search size={17} style={{position:'absolute',insetInlineStart:14,top:14,color:'var(--muted)'}}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={label('Enter a customer name, phone number, or passport number...','Type a name, phone number or passport number...')} style={{width:'100%',boxSizing:'border-box',padding:'13px 42px',borderRadius:11,border:'1px solid var(--border)',background:'var(--input-bg)',color:'var(--text)',font:'inherit',fontSize:13}}/>{searching&&<LoaderCircle size={17} className="spin" style={{position:'absolute',insetInlineEnd:14,top:14}}/>}</div>
  {query.trim().length>0&&query.trim().length<2&&<small style={{display:'block',marginTop:9,color:'var(--muted)'}}>{label('Enter at least 2 characters to search.','Enter at least 2 characters to search.')}</small>}
  {error&&<div className="error-line" style={{marginTop:10}}>{error}</div>}
  {matches.length>0&&<div style={{display:'grid',gap:8,marginTop:12}}>{matches.map(match=><button key={match.kind+match.id} type="button" onClick={()=>void openMatch(match)} style={{display:'flex',alignItems:'center',gap:12,padding:12,border:'1px solid var(--border)',borderRadius:11,background:'var(--panel)',color:'var(--text)',textAlign:'start',cursor:'pointer'}}>
   <span style={{width:38,height:38,borderRadius:11,display:'grid',placeItems:'center',background:'var(--accent-soft,#edf3fa)',color:'var(--accent,#3268a5)',flexShrink:0}}>{match.kind==='company_employee'?<Building2 size={18}/>:match.kind==='individual'?<UserRound size={18}/>:<ExternalLink size={18}/>}</span>
   <span style={{flex:1,minWidth:0}}><b style={{display:'block',fontSize:13}}>{match.name}</b><small style={{display:'block',marginTop:4,color:'var(--muted)'}}>{match.company?label('Company: ','Company: ')+match.company:match.kind==='individual'?label('Independent customer','Independent customer'):label('Pipedrive contact','Pipedrive contact')} {match.phone?' · '+match.phone:''}</small></span><span style={{fontSize:10,color:'var(--muted)'}}>{label('Open profile','Open profile')} <ExternalLink size={12}/></span>
  </button>)}</div>}
  {query.trim().length>=2&&!searching&&!matches.length&&!error&&<div style={{padding:16,textAlign:'center',color:'var(--muted)',fontSize:12}}>{label('No matching results.','No matching customers found.')}</div>}
  {detailLoading&&<div className="loading-card" style={{marginTop:12}}>{label('Loading customer profile and documents...','Loading customer profile and documents...')}</div>}
  {selected&&<div style={{marginTop:16,padding:18,border:'1px solid var(--border)',borderRadius:14,background:'var(--surface,var(--panel))'}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start'}}><div><span className="eyebrow">{selected.match.kind==='company_employee'?'COMPANY EMPLOYEE':selected.match.kind==='individual'?'INDIVIDUAL CUSTOMER':'PIPEDRIVE CONTACT'}</span><h3 style={{margin:'5px 0',fontSize:20}}>{selected.match.name}</h3><p style={{margin:0,color:'var(--muted)',fontSize:12}}>{selected.companyName||selected.match.company||label('Independent customer','Independent customer')}</p></div><button type="button" className="icon-btn" onClick={()=>setSelected(null)} aria-label="Close"><X size={18}/></button></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(155px,1fr))',gap:10,marginTop:16}}>
    {[[label('Phone number','Phone'),selected.record.phone],[label('Email','Email'),selected.record.email],[label('Date of birth','Date of birth'),selected.record.date_of_birth],[label('Nationality','Nationality'),selected.record.nationality],[label('Passport number','Passport number'),selected.record.passport_number],[label('Issue date','Issue date'),selected.record.passport_issue_date],[label('Passport expiry date','Passport expiry'),selected.record.passport_expiry_date]].map(([name,value])=><div key={String(name)} style={{padding:11,border:'1px solid var(--border)',borderRadius:10}}><small style={{display:'block',color:'var(--muted)',marginBottom:5}}>{name}</small><b style={{fontSize:12,overflowWrap:'anywhere'}}>{value||'—'}</b></div>)}
   </div>
   <div style={{marginTop:16}}><b style={{fontSize:13}}>{label('Documents and files','Documents & files')} ({selected.attachments.length})</b>{selected.attachments.length?<div style={{display:'grid',gap:7,marginTop:9}}>{selected.attachments.map((file,index)=><a key={index} href={file.url} target="_blank" rel="noreferrer" style={{display:'flex',alignItems:'center',gap:9,padding:10,border:'1px solid var(--border)',borderRadius:9,color:'var(--text)',textDecoration:'none',fontSize:12}}><FileText size={16}/><span style={{flex:1}}>{file.name}</span><ExternalLink size={13}/></a>)}</div>:<p style={{fontSize:12,color:'var(--muted)'}}>{label('No documents uploaded for this customer.','No documents uploaded for this customer.')}</p>}</div>
   {selected.cases.length>0&&<div style={{marginTop:16}}><b style={{fontSize:13}}>{label('Linked VISA applications','Related visa applications')} ({selected.cases.length})</b><div style={{display:'grid',gap:7,marginTop:9}}>{selected.cases.map(item=><div key={item.id} style={{padding:10,border:'1px solid var(--border)',borderRadius:9,fontSize:12,display:'flex',justifyContent:'space-between',gap:10}}><span><b>{item.case_number||'—'}</b> · {item.customer_full_name}</span><span>{item.status}</span></div>)}</div></div>}
  </div>}
 </section>
}
