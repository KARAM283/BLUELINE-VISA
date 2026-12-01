import { useEffect, useRef, useState } from 'react'
import { Search, X, LoaderCircle, BriefcaseBusiness, FileText, Plane, Building2, Users, ArrowUpRight, FolderOpen } from 'lucide-react'
import { supabase } from './lib/supabase'

type Destination='documents'|'visa'|'customers'
type CustomerMatch={id:string;title:string;phone:string|null;passport:string|null;source:'visa'|'employee'|'individual';company:string|null;caseId?:string;employeeId?:string;individualId?:string}
type Result={id:string;title:string;subtitle:string;category:string;kind:'customer'|'company'|'document'|'flight';customer?:CustomerMatch[];icon:'visa'|'document'|'flight'|'company'|'person'}
const iconFor=(kind:Result['icon'])=>kind==='visa'?BriefcaseBusiness:kind==='document'?FileText:kind==='flight'?Plane:kind==='company'?Building2:Users
const normalize=(v:string|null|undefined)=>String(v||'').toLocaleLowerCase().replace(/[\s\-+()]/g,'').trim()
const keyFor=(x:CustomerMatch)=>x.passport? 'passport:'+normalize(x.passport):normalize(x.title)?'name:'+normalize(x.title):'phone:'+normalize(x.phone)
export default function GlobalWorkspaceSearch({isEnglish,onNavigate}:{isEnglish:boolean;onNavigate:(target:Destination,source:CustomerMatch)=>void}) {
 const inputRef=useRef<HTMLInputElement>(null)
 const [query,setQuery]=useState('')
 const [results,setResults]=useState<Result[]>([])
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 const [searched,setSearched]=useState(false)
 const [chosen,setChosen]=useState<CustomerMatch[]|null>(null)
 const tr=(ar:string,en:string)=>isEnglish?en:ar
 useEffect(()=>{const shortcut=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();inputRef.current?.focus()}};window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut)},[])
 useEffect(()=>{
  const term=query.trim()
  if(term.length<2){setResults([]);setLoading(false);setError('');setSearched(false);return}
  let active=true
  const timer=window.setTimeout(async()=>{
   if(!supabase)return
   setLoading(true);setError('');setSearched(false)
   const pattern='%'+term.replace(/[,%]/g,'')+'%'
   try{
    const [visa,companies,employees,individuals,documents,flights]=await Promise.all([
     supabase.from('visa_cases').select('id,case_number,customer_full_name,customer_phone,passport_number,status').or('case_number.ilike.'+pattern+',customer_full_name.ilike.'+pattern+',customer_phone.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(20),
     supabase.from('companies').select('id,name,company_number,location').or('name.ilike.'+pattern+',company_number.ilike.'+pattern+',location.ilike.'+pattern).limit(10),
     supabase.from('company_employees').select('id,company_id,full_name,phone,email,passport_number').or('full_name.ilike.'+pattern+',phone.ilike.'+pattern+',email.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(20),
     supabase.from('individual_customers').select('id,full_name,phone,passport_number,source_employee_id').or('full_name.ilike.'+pattern+',phone.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(20),
     supabase.from('case_documents').select('id,case_id,original_filename,mime_type').ilike('original_filename',pattern).limit(12),
     supabase.from('flight_tickets').select('id,passenger_name,ticket_number,booking_reference,airline,origin,destination,company_key').or('passenger_name.ilike.'+pattern+',ticket_number.ilike.'+pattern+',booking_reference.ilike.'+pattern+',airline.ilike.'+pattern+',origin.ilike.'+pattern+',destination.ilike.'+pattern).limit(12)
    ])
    const failures=[visa,companies,employees,individuals,documents,flights].filter(x=>x.error)
    const companyIds=[...new Set((employees.data??[]).map(x=>x.company_id).filter(Boolean))]
    const caseIds=[...new Set((documents.data??[]).map(x=>x.case_id).filter(Boolean))]
    const [companyNames,casesForDocs]=await Promise.all([
     companyIds.length?supabase.from('companies').select('id,name').in('id',companyIds):Promise.resolve({data:[],error:null}),
     caseIds.length?supabase.from('visa_cases').select('id,case_number,customer_full_name,customer_phone').in('id',caseIds):Promise.resolve({data:[],error:null})
    ])
    const companyMap=new Map((companyNames.data??[]).map(x=>[x.id,x.name]))
    const caseMap=new Map((casesForDocs.data??[]).map(x=>[x.id,x]))
    const matches:CustomerMatch[]=[
     ...(visa.data??[]).map(x=>({id:x.id,title:x.customer_full_name||'VISA customer',phone:x.customer_phone,passport:x.passport_number,source:'visa' as const,company:null,caseId:x.id})),
     ...(employees.data??[]).map(x=>({id:x.id,title:x.full_name,phone:x.phone,passport:x.passport_number,source:'employee' as const,company:companyMap.get(x.company_id)||null,employeeId:x.id})),
     ...(individuals.data??[]).map(x=>({id:x.id,title:x.full_name,phone:x.phone,passport:x.passport_number,source:'individual' as const,company:null,individualId:x.id}))
    ]
    const groups=new Map<string,CustomerMatch[]>()
    for(const item of matches){const key=keyFor(item);const group=groups.get(key)||[];if(!group.some(x=>x.source===item.source&&x.id===item.id))group.push(item);groups.set(key,group)}
    const customerResults:Result[]=[...groups.values()].map(group=>{const primary=group[0];const sourceNames=[...new Set(group.map(x=>x.source==='visa'?'VISA':x.source==='employee'?tr('Company employee','Company employee'):tr('Independent customer','Individual customer')))];return{id:'customer:'+group.map(x=>x.id).join(':'),title:primary.title,subtitle:[...sourceNames,...new Set(group.map(x=>[x.company,x.phone].filter(Boolean).join(' · ')).filter(Boolean))].join(' / '),category:tr('Customer','Customer'),kind:'customer',customer:group,icon:'person'}})
    const next:Result[]=[
     ...customerResults,
     ...(companies.data??[]).map(x=>({id:x.id,title:x.name,subtitle:[x.company_number,x.location].filter(Boolean).join(' · '),category:tr('Companies','Companies'),kind:'company' as const,icon:'company' as const})),
     ...(documents.data??[]).map(x=>{const c=caseMap.get(x.case_id);return{id:x.id,title:x.original_filename,subtitle:[c?.customer_full_name,c?.case_number].filter(Boolean).join(' · '),category:tr('VISA documents','VISA documents'),kind:'document' as const,icon:'document' as const}}),
     ...(flights.data??[]).map(x=>({id:x.id,title:x.passenger_name||x.ticket_number||x.booking_reference||tr('Flight ticket','Flight ticket'),subtitle:[x.ticket_number,x.booking_reference,x.airline,[x.origin,x.destination].filter(Boolean).join(' → ')].filter(Boolean).join(' · '),category:tr('Flight tickets','Flight tickets'),kind:'flight' as const,icon:'flight' as const}))
    ]
    if(active){setResults(next);setSearched(true);if(failures.length&&next.length===0)setError(tr('Some workspace sections could not be searched. Check permissions.','Some sections could not be searched. Check access.'))}
   }catch(e){if(active)setError(e instanceof Error?e.message:tr('Could not perform global search','Global search failed'))}
   finally{if(active)setLoading(false)}
  },300)
  return()=>{active=false;window.clearTimeout(timer)}
 },[query,isEnglish])
 const open=(item:Result)=>{if(item.kind==='customer'&&item.customer){setChosen(item.customer);return}if(item.kind==='company'){onNavigate('customers',{id:item.id,title:item.title,phone:null,passport:null,source:'individual',company:null});return}if(item.kind==='document'){onNavigate('documents',{id:item.id,title:item.title,phone:null,passport:null,source:'visa',company:null});return}}
 const go=(destination:Destination,source:CustomerMatch)=>{setChosen(null);setQuery('');setResults([]);setSearched(false);onNavigate(destination,source)}
 return <section className="workspace-global-search" role="search">
  <div className="workspace-global-search-heading"><span className="workspace-global-search-icon"><Search size={21}/></span><div><b>{tr('Global workspace search','Search the entire workspace')}</b><p>{tr('Search for information across apps, files, customers, companies, and flights.','Find information across apps, files, customers, companies and flights.')}</p></div><kbd>⌘ K</kbd></div>
  <div className="workspace-global-search-input"><Search size={19}/><input ref={inputRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('Search by name, phone, passport number, application, document, or ticket...','Search names, phone, passport, case, document or ticket...')} aria-label={tr('Global search','Global search')}/>{loading&&<LoaderCircle size={18} className="spin"/>}{query&&<button type="button" onClick={()=>setQuery('')} aria-label="Clear search"><X size={17}/></button>}</div>
  {query.trim().length===1&&<small className="workspace-global-search-hint">{tr('Enter at least 2 characters to search.','Enter at least 2 characters to search.')}</small>}
  {error&&<div className="error-line">{error}</div>}
  {results.length>0&&<div className="workspace-global-search-results">{results.map(item=>{const Icon=iconFor(item.icon);return <button key={item.kind+item.id} type="button" className="workspace-global-search-result" onClick={()=>open(item)}><span className="workspace-global-search-result-icon"><Icon size={18}/></span><span className="workspace-global-search-result-copy"><b>{item.title}</b><small>{item.category}{item.subtitle?' · '+item.subtitle:''}</small></span><ArrowUpRight size={16}/></button>})}</div>}
  {searched&&query.trim().length>=2&&!results.length&&!error&&<div className="workspace-global-search-empty">{tr('No matching results found across apps.','No matching results found across the workspace.')}</div>}
  {results.length>0&&<div className="workspace-global-search-foot">{results.length} {tr('Matching result','matching results')} · {tr('Select a result to open the record.','Select a result to open its profile.')}</div>}
  {chosen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setChosen(null)}}><section className="modal-card global-search-destination-modal" role="dialog" aria-modal="true"><div className="modal-head"><div><span className="eyebrow">CUSTOMER / DESTINATION</span><h2>{chosen[0].title}</h2><p>{tr('Where would you like to open the customer profile?','Where would you like to open this customer?')}</p></div><button className="icon-btn" onClick={()=>setChosen(null)}><X size={18}/></button></div><div className="global-search-destination-options"><button onClick={()=>go('documents',chosen[0])}><FolderOpen/><span><b>Documents</b><small>{tr('Customer profile, passports, and documents','Customer files, passports and documents')}</small></span><ArrowUpRight/></button><button onClick={()=>{const c=chosen.find(x=>x.caseId);if(c)go('visa',c);else go('visa',chosen[0])}}><BriefcaseBusiness/><span><b>VISA</b><small>{tr('VISA application linked to this customer','Customer visa application')}</small></span><ArrowUpRight/></button><button onClick={()=>{const c=chosen.find(x=>x.employeeId||x.individualId);go('customers',c||chosen[0])}}><Users/><span><b>Customers</b><small>{tr('Customer or company employee profile','Customer or company employee profile')}</small></span><ArrowUpRight/></button></div></section></div>}
 </section>
}
