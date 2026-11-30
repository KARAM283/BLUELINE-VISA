import { useEffect, useRef, useState } from 'react'
import { Search, X, LoaderCircle, BriefcaseBusiness, FileText, Plane, Building2, Users, ContactRound, ArrowUpRight } from 'lucide-react'
import { supabase } from './lib/supabase'

type AppView = 'overview'|'cases'|'documents'|'travel-operations'|'employees'|'settings'|'pipedrive'
type Result = { id:string; title:string; subtitle:string; category:string; view:AppView; caseId?:string; icon:'visa'|'document'|'flight'|'company'|'person'|'contact' }
const iconFor=(kind:Result['icon'])=>kind==='visa'?BriefcaseBusiness:kind==='document'?FileText:kind==='flight'?Plane:kind==='company'?Building2:kind==='person'?Users:ContactRound

export default function GlobalWorkspaceSearch({isEnglish,onNavigate,onOpenCase}:{isEnglish:boolean;onNavigate:(view:AppView,caseId?:string)=>void}) {
 const inputRef=useRef<HTMLInputElement>(null)
 const [query,setQuery]=useState('')
 const [results,setResults]=useState<Result[]>([])
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 const [searched,setSearched]=useState(false)
 const tr=(ar:string,en:string)=>isEnglish?en:ar
 useEffect(()=>{const shortcut=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();inputRef.current?.focus()}};window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut)},[])

 useEffect(()=>{
  const term=query.trim()
  if(term.length<2){setResults([]);setLoading(false);setError('');setSearched(false);return}
  let active=true
  const timer=window.setTimeout(async()=>{
   const client=supabase
   if(!client)return
   setLoading(true);setError('');setSearched(false)
   const pattern='%'+term.replace(/[,%]/g,'')+'%'
   try{
    const [visa,companies,employees,individuals,documents,flights,contacts]=await Promise.all([
     client.from('visa_cases').select('id,case_number,customer_full_name,customer_phone,passport_number,status').or('case_number.ilike.'+pattern+',customer_full_name.ilike.'+pattern+',customer_phone.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(12),
     client.from('companies').select('id,name,company_number,location').or('name.ilike.'+pattern+',company_number.ilike.'+pattern+',location.ilike.'+pattern).limit(10),
     client.from('company_employees').select('id,company_id,full_name,phone,email,passport_number').or('full_name.ilike.'+pattern+',phone.ilike.'+pattern+',email.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(12),
     client.from('individual_customers').select('id,full_name,phone,passport_number').or('full_name.ilike.'+pattern+',phone.ilike.'+pattern+',passport_number.ilike.'+pattern).limit(12),
     client.from('case_documents').select('id,case_id,original_filename,mime_type').ilike('original_filename',pattern).limit(12),
     client.from('flight_tickets').select('id,passenger_name,ticket_number,booking_reference,airline,origin,destination,company_key').or('passenger_name.ilike.'+pattern+',ticket_number.ilike.'+pattern+',booking_reference.ilike.'+pattern+',airline.ilike.'+pattern+',origin.ilike.'+pattern+',destination.ilike.'+pattern).limit(12),
     client.from('pipedrive_people').select('external_id,name,phone,email,organization_name').or('name.ilike.'+pattern+',phone.ilike.'+pattern+',email.ilike.'+pattern+',organization_name.ilike.'+pattern).limit(10)
    ])
    const errors=[visa,companies,employees,individuals,documents,flights,contacts].filter(x=>x.error)
    const companyIds=[...new Set((employees.data??[]).map(x=>x.company_id).filter(Boolean))]
    const caseIds=[...new Set((documents.data??[]).map(x=>x.case_id).filter(Boolean))]
    const [companyNames,casesForDocs]=await Promise.all([
     companyIds.length?client.from('companies').select('id,name').in('id',companyIds):Promise.resolve({data:[],error:null}),
     caseIds.length?client.from('visa_cases').select('id,case_number,customer_full_name,customer_phone,status').in('id',caseIds):Promise.resolve({data:[],error:null})
    ])
    const companyMap=new Map((companyNames.data??[]).map(x=>[x.id,x.name]))
    const caseMap=new Map((casesForDocs.data??[]).map(x=>[x.id,x]))
    const next:Result[]=[
     ...(visa.data??[]).map(x=>({id:x.id,title:x.customer_full_name,subtitle:[x.case_number,x.customer_phone,x.passport_number,x.status].filter(Boolean).join(' · '),category:'VISA',view:'cases' as const,icon:'visa' as const})),
     ...(companies.data??[]).map(x=>({id:x.id,title:x.name,subtitle:[x.company_number,x.location].filter(Boolean).join(' · '),category:tr('الشركات','Companies'),view:'travel-operations' as const,icon:'company' as const})),
     ...(employees.data??[]).map(x=>({id:x.id,title:x.full_name,subtitle:[companyMap.get(x.company_id),x.phone,x.email,x.passport_number].filter(Boolean).join(' · '),category:tr('موظفو الشركات','Company employees'),view:'travel-operations' as const,icon:'person' as const})),
     ...(individuals.data??[]).map(x=>({id:x.id,title:x.full_name,subtitle:[x.phone,x.passport_number].filter(Boolean).join(' · '),category:tr('العملاء المستقلون','Individual customers'),view:'travel-operations' as const,icon:'person' as const})),
     ...(documents.data??[]).map(x=>{const c=caseMap.get(x.case_id);return {id:x.id,title:x.original_filename,subtitle:[c?.customer_full_name,c?.case_number].filter(Boolean).join(' · '),category:tr('مستندات VISA','VISA documents'),view:'documents' as const,caseId:x.case_id,icon:'document' as const}}),
     ...(flights.data??[]).map(x=>({id:x.id,title:x.passenger_name||x.ticket_number||x.booking_reference||tr('تذكرة طيران','Flight ticket'),subtitle:[x.ticket_number,x.booking_reference,x.airline,[x.origin,x.destination].filter(Boolean).join(' → ')].filter(Boolean).join(' · '),category:tr('تذاكر الطيران','Flight tickets'),view:'travel-operations' as const,icon:'flight' as const})),
     ...(contacts.data??[]).map(x=>({id:x.external_id,title:x.name,subtitle:[x.organization_name,x.phone,x.email].filter(Boolean).join(' · '),category:'Pipedrive',view:'pipedrive' as const,icon:'contact' as const}))
    ]
    if(active){setResults(next);setSearched(true);if(errors.length&&next.length===0)setError(tr('تعذر البحث في بعض أقسام النظام. تحقق من صلاحيات الوصول.','Some workspace sections could not be searched. Check access permissions.'))}
   }catch(e){if(active)setError(e instanceof Error?e.message:tr('تعذر تنفيذ البحث الشامل','Global search failed'))}
   finally{if(active)setLoading(false)}
  },300)
  return()=>{active=false;window.clearTimeout(timer)}
 },[query,isEnglish])

 const open=(item:Result)=>{onNavigate(item.view,item.caseId);setQuery('');setResults([]);setSearched(false)}
 return <section className="workspace-global-search" role="search">
  <div className="workspace-global-search-heading"><span className="workspace-global-search-icon"><Search size={21}/></span><div><b>{tr('البحث الشامل في النظام','Search the entire workspace')}</b><p>{tr('ابحث عن أي معلومة داخل التطبيقات والملفات والعملاء والشركات والرحلات.','Find information across apps, files, customers, companies and flights.')}</p></div><kbd>⌘ K</kbd></div>
  <div className="workspace-global-search-input"><Search size={19}/><input ref={inputRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('ابحث بالاسم، الهاتف، رقم الجواز، المعاملة، المستند، التذكرة أو PNR...','Search names, phone, passport, case, document, ticket or PNR...')} aria-label={tr('البحث الشامل','Global search')}/>{loading&&<LoaderCircle size={18} className="spin"/>}{query&&<button type="button" onClick={()=>setQuery('')} aria-label="Clear search"><X size={17}/></button>}</div>
  {query.trim().length===1&&<small className="workspace-global-search-hint">{tr('اكتب حرفين على الأقل لبدء البحث.','Enter at least 2 characters to search.')}</small>}
  {error&&<div className="error-line">{error}</div>}
  {results.length>0&&<div className="workspace-global-search-results">{results.map(item=>{const Icon=iconFor(item.icon);return <button key={item.icon+item.id} type="button" className="workspace-global-search-result" onClick={()=>open(item)}><span className="workspace-global-search-result-icon"><Icon size={18}/></span><span className="workspace-global-search-result-copy"><b>{item.title}</b><small>{item.category}{item.subtitle?' · '+item.subtitle:''}</small></span><ArrowUpRight size={16}/></button>})}</div>}
  {searched&&query.trim().length>=2&&!results.length&&!error&&<div className="workspace-global-search-empty">{tr('ما لقينا نتائج مطابقة في التطبيقات.','No matching results found across the workspace.')}</div>}
  {results.length>0&&<div className="workspace-global-search-foot">{results.length} {tr('نتيجة مطابقة','matching results')} · {tr('اضغط على أي نتيجة لفتح القسم المرتبط.','Select a result to open its section.')}</div>}
 </section>
}
