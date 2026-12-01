import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertCircle, ArrowDownToLine, File, FileImage, Folder, FolderOpen, RefreshCw, Search, ShieldCheck, Trash2, UploadCloud, Users, X, Pencil, Check } from 'lucide-react'
import type { VisaCase } from './types'
import { supabase } from './lib/supabase'

type Customer = { id:string; source_type:'visa_case'|'company_employee'|'individual_customer'; source_id:string; full_name:string; phone:string|null; company_name:string|null; created_at:string }
type VaultFile = { id:string; customer_id:string; folder:'passports'|'other_documents'; file_name:string; storage_bucket:string; storage_path:string; mime_type:string|null; file_size:number|null; family_member_name:string|null; source_app:string; uploaded_by:string|null; created_at:string; signed_url?:string|null }
type ActivityRow = { id:number; customer_id:string|null; file_id:string|null; action:string; details:Record<string,unknown>; created_at:string; actor_id:string|null }
type Tab = 'customers'|'activity'
const MAX_SIZE=20*1024*1024
const errorText=(value:unknown,fallback:string)=>{
 if(value&&typeof value==='object'&&'message' in value){const e=value as {message?:unknown;code?:unknown;details?:unknown;hint?:unknown};return [e.message,e.code?'('+String(e.code)+')':'',e.details,e.hint].filter(Boolean).map(String).join(' · ')||fallback}
 return value instanceof Error?value.message:fallback
}
const allowed=new Set(['application/pdf','image/jpeg','image/png','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
const sourceLabel=(type:Customer['source_type'])=>type==='visa_case'?'VISA':type==='company_employee'?'Company employee':'Independent customer'
const folderLabel=(folder:VaultFile['folder'])=>folder==='passports'?'Passports':'Other documents'


const demoEscape=(value:string)=>value.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]||c))
function demoSvg(title:string,name:string,number:string,kind:'passport'|'portrait'){
 const safe=demoEscape(name),num=demoEscape(number)
 const body=kind==='passport'?'<rect x="28" y="92" width="116" height="132" rx="8" fill="#d8e7f5"/><circle cx="86" cy="137" r="27" fill="#9bb7d2"/><path d="M42 211c5-37 83-37 88 0" fill="#6e91b4"/><text x="170" y="118" font-size="15">FULL NAME</text><text x="170" y="143" font-size="22" font-weight="bold">'+safe+'</text><text x="170" y="182" font-size="15">PASSPORT NUMBER</text><text x="170" y="207" font-size="20">'+num+'</text><text x="170" y="245" font-size="14">NATIONALITY: FICTIONAL</text>':'<circle cx="210" cy="125" r="66" fill="#d9e6f2"/><circle cx="210" cy="105" r="35" fill="#9bb7d2"/><path d="M132 258c9-84 147-84 156 0" fill="#41688e"/><text x="210" y="300" text-anchor="middle" font-size="18" font-weight="bold">'+safe+'</text>'
 return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" rx="18" fill="#f3f7fc"/><rect x="10" y="10" width="620" height="340" rx="14" fill="none" stroke="#234f80" stroke-width="3"/><text x="32" y="52" font-size="24" font-weight="bold" fill="#173c67">'+demoEscape(title)+'</text><text x="608" y="52" text-anchor="end" font-size="18" fill="#245b91">BLUE LINE SAMPLE</text>'+body+'<g transform="rotate(-20 320 180)"><text x="320" y="195" text-anchor="middle" font-size="58" font-weight="bold" fill="#dc4040" opacity=".62">DEMO — NOT VALID</text></g><text x="320" y="333" text-anchor="middle" font-size="13" fill="#173c67">FICTIONAL SAMPLE · NOT A REAL DOCUMENT</text></svg>'
}
function demoPdf(name:string,title:string,reference:string){
 const clean=(v:string)=>v.replace(/[^\x20-\x7E]/g,' ').replace(/[()\\]/g,' ')
 const lines=['BLUE LINE TRAVEL - DEMO DOCUMENT','DEMO - NOT VALID',title,'Applicant: '+clean(name),'Reference: '+clean(reference),'Document status: FICTIONAL SAMPLE','This file is created only for software demonstration.','It is not an official travel, identity, visa or booking document.','All names and numbers are fictional.']
 const esc=(v:string)=>v.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')
 const stream='BT /F1 18 Tf 54 760 Td ('+esc(lines[0])+') Tj 0 -42 Td /F1 26 Tf ('+esc(lines[1])+') Tj 0 -52 Td /F1 16 Tf ('+esc(lines[2])+') Tj /F1 12 Tf 0 -40 Td ('+esc(lines[3])+') Tj 0 -24 Td ('+esc(lines[4])+') Tj 0 -24 Td ('+esc(lines[5])+') Tj 0 -24 Td ('+esc(lines[6])+') Tj 0 -24 Td ('+esc(lines[7])+') Tj 0 -24 Td ('+esc(lines[8])+') Tj ET'
 const objs=['1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj','2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj','3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj','4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj','5 0 obj << /Length '+stream.length+' >> stream\n'+stream+'\nendstream endobj']
 let pdf='%PDF-1.4\n',offsets=[0]
 for(const obj of objs){offsets.push(pdf.length);pdf+=obj+'\n'}
 const xref=pdf.length
 pdf+='xref\n0 6\n0000000000 65535 f \n'
 for(let i=1;i<offsets.length;i++)pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n'
 pdf+='trailer << /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF'
 return new Blob([pdf],{type:'application/pdf'})
}
async function seedDemoDocuments(client:NonNullable<typeof supabase>,rows:Customer[],userId:string){
 const demos=rows.filter(c=>c.full_name.startsWith('DEMO'))
 let created=0
 for(const customer of demos){
  const {data:existing,error}=await client.from('document_files').select('file_name').eq('customer_id',customer.id).like('file_name','DEMO-%')
  if(error)throw error
  const have=new Set((existing??[]).map((f:{file_name:string})=>f.file_name))
  const compact=customer.full_name.replace(/^DEMO\s*[—·-]\s*/,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'')||'Customer'
  const passportNo='DEMO-'+customer.source_id.slice(0,8).toUpperCase()
  const assets:{folder:VaultFile['folder'];name:string;blob:Blob}[]=[
   {folder:'passports',name:'DEMO-Passport-'+compact+'.svg',blob:new Blob([demoSvg('FICTIONAL PASSPORT',customer.full_name,passportNo,'passport')],{type:'image/svg+xml'})},
   {folder:'passports',name:'DEMO-Portrait-'+compact+'.svg',blob:new Blob([demoSvg('FICTIONAL CUSTOMER PHOTO',customer.full_name,passportNo,'portrait')],{type:'image/svg+xml'})},
   {folder:'other_documents',name:'DEMO-Visa-Application-'+compact+'.pdf',blob:demoPdf(customer.full_name,'VISA APPLICATION FORM',passportNo)},
   {folder:'other_documents',name:'DEMO-Flight-Itinerary-'+compact+'.pdf',blob:demoPdf(customer.full_name,'FLIGHT ITINERARY SAMPLE',passportNo)},
   {folder:'other_documents',name:'DEMO-Hotel-Confirmation-'+compact+'.pdf',blob:demoPdf(customer.full_name,'HOTEL CONFIRMATION SAMPLE',passportNo)}
  ]
  for(const asset of assets){
   if(have.has(asset.name))continue
   const path=customer.id+'/'+asset.folder+'/'+crypto.randomUUID()+'-'+asset.name
   const {error:uploadError}=await client.storage.from('workspace-documents').upload(path,asset.blob,{contentType:asset.blob.type,upsert:false})
   if(uploadError)throw uploadError
   const {data,error:insertError}=await client.from('document_files').insert({customer_id:customer.id,folder:asset.folder,file_name:asset.name,storage_bucket:'workspace-documents',storage_path:path,mime_type:asset.blob.type,file_size:asset.blob.size,source_app:'DEMO Seeder',uploaded_by:userId}).select('id').single()
   if(insertError){await client.storage.from('workspace-documents').remove([path]);throw insertError}
   await client.from('document_activity').insert({customer_id:customer.id,file_id:data.id,actor_id:userId,action:'upload',details:{file_name:asset.name,folder:asset.folder,demo:true}})
   created++
  }
 }
 return {created,customers:demos.length}
}

export default function DocumentsWorkspace({cases,userId,initialCustomer}:{cases:VisaCase[];userId:string;initialCustomer?:{source:'visa'|'employee'|'individual';id:string}|null}) {
 const [tab,setTab]=useState<Tab>('customers')
 const [customers,setCustomers]=useState<Customer[]>([])
 const [files,setFiles]=useState<VaultFile[]>([])
 const [activity,setActivity]=useState<ActivityRow[]>([])
 const [selected,setSelected]=useState<Customer|null>(null)
 const [folder,setFolder]=useState<VaultFile['folder']>('passports')
 const [search,setSearch]=useState('')
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [familyMember,setFamilyMember]=useState('')
 const [editing,setEditing]=useState<VaultFile|null>(null)
 const [editName,setEditName]=useState('')
 const [editFolder,setEditFolder]=useState<VaultFile['folder']>('passports')

 const filtered=useMemo(()=>customers.filter(c=>(!initialCustomer||(c.source_type===(initialCustomer.source==='visa'?'visa_case':initialCustomer.source==='employee'?'company_employee':'individual_customer')&&c.source_id===initialCustomer.id))&&(c.full_name+' '+(c.phone||'')+' '+(c.company_name||'')).toLowerCase().includes(search.toLowerCase())),[customers,search,initialCustomer?.source,initialCustomer?.id])
 const selectedFiles=useMemo(()=>files.filter(f=>f.customer_id===selected?.id&&f.folder===folder),[files,selected,folder])

 async function logAction(customerId:string|null,fileId:string|null,action:string,details:Record<string,unknown>={}) {
  if(!supabase)return
  const {error}=await supabase.from('document_activity').insert({customer_id:customerId,file_id:fileId,actor_id:userId,action,details})
  if(error)console.warn('Document activity log:',error.message)
 }

 async function loadCustomerFiles(customerId:string) {
  if(!supabase)return
  const {data,error}=await supabase.from('document_files')
   .select('id,customer_id,folder,file_name,storage_bucket,storage_path,mime_type,file_size,family_member_name,source_app,uploaded_by,created_at')
   .eq('customer_id',customerId).order('created_at',{ascending:false}).limit(300)
  if(error){setError(error.message);return}
  setFiles((data??[]) as VaultFile[])
 }

 async function loadAll(silent=false) {
  if(!supabase)return
  if(!silent)setLoading(true)
  setError('')
  try {
   const {data,error}=await supabase.from('document_customers')
    .select('id,source_type,source_id,full_name,phone,company_name,created_at')
    .order('full_name').limit(1000)
   if(error)throw error
   const rows=(data??[]) as Customer[]
   setCustomers(rows)
   let target:Customer|null=null
   if(initialCustomer){
    target=rows.find(c=>c.source_type===(initialCustomer.source==='visa'?'visa_case':initialCustomer.source==='employee'?'company_employee':'individual_customer')&&c.source_id===initialCustomer.id)??null
    if(target){setSelected(target);setTab('customers');setFolder('passports')}
   }else if(selected)target=rows.find(c=>c.id===selected.id)??null
   if(target){setSelected(target);await loadCustomerFiles(target.id)}
   else if(!selected)setFiles([])
  }catch(e){setError(errorText(e,'تعذر تحميل Document Center. تأكد من تطبيق Migration 0015 و0016.'))}
  finally{if(!silent)setLoading(false)}
 }

 // Keep the customer directory in step with the three customer sources.
 async function syncCustomers() {
  if(!supabase)return
  const client=supabase
  const [employeeResult,individualResult]=await Promise.all([
   client.from('company_employees').select('id,full_name,phone,company_id'),
   client.from('individual_customers').select('id,full_name,phone')
  ])
  if(employeeResult.error)throw employeeResult.error
  if(individualResult.error)throw individualResult.error
  const employees=employeeResult.data??[]
  const companyIds=[...new Set(employees.map(x=>x.company_id).filter(Boolean))]
  const companyResult=companyIds.length?await client.from('companies').select('id,name').in('id',companyIds):{data:[],error:null}
  if(companyResult.error)throw companyResult.error
  const companyMap=new Map((companyResult.data??[]).map(x=>[x.id,x.name]))
  const entries=[
   ...cases.map(c=>({source_type:'visa_case',source_id:c.id,full_name:c.customer_full_name||'Customer VISA',phone:c.customer_phone||null,company_name:null})),
   ...employees.map(e=>({source_type:'company_employee',source_id:e.id,full_name:e.full_name||'Employee',phone:e.phone||null,company_name:companyMap.get(e.company_id)||null})),
   ...(individualResult.data??[]).map(c=>({source_type:'individual_customer',source_id:c.id,full_name:c.full_name||'Customer مستقل',phone:c.phone||null,company_name:null}))
  ]
  for(let i=0;i<entries.length;i+=100){
   const {error}=await client.from('document_customers').upsert(entries.slice(i,i+100),{onConflict:'source_type,source_id'})
   if(error)throw error
  }
 }

 useEffect(()=>{if(!supabase)return;let active=true;void(async()=>{
  await loadAll()
  if(!active)return
  try{await syncCustomers();if(active)await loadAll(true)}
  catch(e){if(active)setError(errorText(e,'Could not sync customers'))}
 })();return()=>{active=false}},[cases.length,initialCustomer?.source,initialCustomer?.id])

 useEffect(()=>{if(!supabase||tab!=='activity')return;let active=true;void supabase.from('document_activity').select('id,customer_id,file_id,action,details,created_at,actor_id').order('created_at',{ascending:false}).limit(100).then(({data,error})=>{if(!active)return;if(error)setError(error.message);else setActivity((data??[]) as ActivityRow[])});return()=>{active=false}},[tab])

 async function refresh(){if(!supabase)return;setBusy(true);try{await syncCustomers();await loadAll()}catch(e){setError(errorText(e,'Refresh failed'))}finally{setBusy(false)}}

 async function uploadFiles(list:FileList|null) {
  if(!supabase||!selected||!list?.length)return
  setError('');setNotice('')
  const chosen=Array.from(list)
  for(const file of chosen)if(file.size>MAX_SIZE||(!allowed.has(file.type)&&!file.type.startsWith('image/'))){setError('الFile '+file.name+' is not supported or exceeds 20 MB.');return}
  setBusy(true)
  const uploaded:string[]=[]
  try{
   for(const file of chosen){
    const safe=file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/^\.+/,'').slice(-100)||'document'
    const path=selected.id+'/'+folder+'/'+crypto.randomUUID()+'-'+safe
    const {error:upError}=await supabase.storage.from('workspace-documents').upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false})
    if(upError)throw upError
    uploaded.push(path)
    const {data,error:metaError}=await supabase.from('document_files').insert({customer_id:selected.id,folder,file_name:file.name,storage_bucket:'workspace-documents',storage_path:path,mime_type:file.type||null,file_size:file.size,family_member_name:folder==='passports'?(familyMember.trim()||null):null,source_app:'Documents',uploaded_by:userId}).select('id').single()
    if(metaError)throw metaError
    await logAction(selected.id,data.id,'upload',{file_name:file.name,folder,family_member_name:familyMember.trim()||null})
   }
   setNotice('Uploaded '+chosen.length+' File بنجاح.')
   setFamilyMember('')
   await loadCustomerFiles(selected.id)
  }catch(e){setError(errorText(e,'فشل رفع الFile'))}
  finally{setBusy(false)}
 }

 async function downloadFile(file:VaultFile){
  if(!supabase)return
  const result=await supabase.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,120)
  if(result.error||!result.data?.signedUrl){setError(result.error?.message||'تعذر فتح الFile');return}
  window.open(result.data.signedUrl,'_blank','noopener,noreferrer')
  await logAction(file.customer_id,file.id,'download',{file_name:file.file_name})
 }

 async function saveEdit(){
  if(!supabase||!editing||!editName.trim())return
  setBusy(true);setError('')
  const {error}=await supabase.from('document_files').update({file_name:editName.trim(),folder:editFolder,updated_at:new Date().toISOString()}).eq('id',editing.id)
  if(error)setError(error.message)
  else{await logAction(editing.customer_id,editing.id,'edit',{file_name:editName.trim(),folder:editFolder});setEditing(null);await loadCustomerFiles(editing.customer_id)}
  setBusy(false)
 }

 async function deleteFile(file:VaultFile){
  if(!supabase||!window.confirm('حذف الFile «'+file.file_name+'” permanently?'))return
  setBusy(true);setError('')
  const removed=await supabase.storage.from(file.storage_bucket).remove([file.storage_path])
  if(removed.error){setError(removed.error.message);setBusy(false);return}
  const result=await supabase.from('document_files').delete().eq('id',file.id)
  if(result.error)setError(result.error.message)
  else{await logAction(file.customer_id,file.id,'delete',{file_name:file.file_name,folder:file.folder});await loadCustomerFiles(file.customer_id)}
  setBusy(false)
 }

 const customerName=(id:string|null)=>customers.find(c=>c.id===id)?.full_name||'Customer غير معروف'
 const actionLabel=(action:string)=>({upload:'رفع File',edit:'تعديل File',delete:'حذف File',download:'تنزيل File'}[action]||action)
 const passportCount=files.filter(f=>f.customer_id===selected?.id&&f.folder==='passports').length
 const otherCount=files.filter(f=>f.customer_id===selected?.id&&f.folder==='other_documents').length
 if(!supabase)return <section className="panel"><div className="empty-state"><AlertCircle/><b>Supabase is not connected</b></div></section>

 return <section className="panel documents-panel central-documents">
  <div className="documents-hero">
   <div className="documents-hero-copy"><span className="eyebrow">BLUE LINE / DOCUMENT CENTER</span><h2>Document Center</h2><p>All your customers' documents in one place — organized, secure, and easy to access.</p></div>
   <div className="documents-hero-actions"><button className="secondary-btn" onClick={()=>void (async()=>{if(!supabase)return;setBusy(true);setError('');setNotice('');try{await syncCustomers();const {data,error}=await supabase.from('document_customers').select('id,source_type,source_id,full_name,phone,company_name,created_at');if(error)throw error;const result=await seedDemoDocuments(supabase,data as Customer[],userId);setNotice('تم إنشاء '+result.created+' مرفق تجريبي لـ '+result.customers+' Customer.');await loadAll()}catch(e){setError(errorText(e,'تعذر إنشاء مرفقات Demo'))}finally{setBusy(false)}})()} disabled={busy||loading}><UploadCloud size={15}/> Add Demo Attachments</button><button className="secondary-btn" onClick={()=>void refresh()} disabled={busy||loading}><RefreshCw size={15}/> Refresh</button></div>
  </div>
  <div className="documents-overview">
   <article><span className="documents-overview-icon"><Users size={18}/></span><div><small>Total Customers</small><b>{customers.length.toLocaleString('en-US')}</b></div></article>
   <article><span className="documents-overview-icon"><FolderOpen size={18}/></span><div><small>Selected Customer Passports</small><b>{passportCount.toLocaleString('en-US')}</b></div></article>
   <article><span className="documents-overview-icon"><File size={18}/></span><div><small>Other documents</small><b>{otherCount.toLocaleString('en-US')}</b></div></article>
   <article><span className="documents-overview-icon"><ShieldCheck size={18}/></span><div><small>File Security</small><b>Private Storage</b></div></article>
  </div>
  <div className="documents-tabs"><button className={tab==='customers'?'active':''} onClick={()=>setTab('customers')}><Users size={16}/> Customer Files <span>{customers.length}</span></button><button className={tab==='activity'?'active':''} onClick={()=>setTab('activity')}><Activity size={16}/> Recent Activity</button></div>
  {error&&<div className="error-line document-message"><AlertCircle size={15}/>{error}</div>}
  {notice&&<div className="success-line document-message">{notice}</div>}
  {loading?<div className="loading-card">جارٍ تحميل Customer Files والوثائق...</div>:tab==='activity'?<div className="documents-activity-list">{activity.length?activity.map(item=><article key={item.id}><span className="documents-activity-icon"><Activity size={17}/></span><div><b>{actionLabel(item.action)}</b><p>{customerName(item.customer_id)}{item.details?.file_name?' · '+String(item.details.file_name):''}</p><small>{new Intl.DateTimeFormat('ar-IQ',{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.created_at))}</small></div></article>):<div className="empty-state"><Activity/><b>No activity recorded yet</b></div>}</div>:<div className="documents-layout">
   <aside className="documents-customer-list"><div className="documents-sidebar-heading"><div><b>Customer Files</b><small>Select a customer to view their documents</small></div><span>{filtered.length}</span></div><div className="documents-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name or phone..."/></div><div className="documents-customer-count">{filtered.length} Customer</div>
    {filtered.map(customer=><button key={customer.id} className={'documents-customer-row '+(selected?.id===customer.id?'active':'')} onClick={()=>{setSelected(customer);setFolder('passports');void loadCustomerFiles(customer.id)}}><span className="documents-customer-avatar">{customer.full_name.trim().charAt(0).toUpperCase()}</span><span><b>{customer.full_name}</b><small>{sourceLabel(customer.source_type)}{customer.company_name?' · '+customer.company_name:''}{customer.phone?' · '+customer.phone:''}</small></span></button>)}
    {!filtered.length&&<div className="empty-state"><Users/><b>No matching customers</b></div>}
   </aside>
   <div className="documents-customer-detail">
    {selected?<><div className="documents-profile-head"><div className="documents-profile-identity"><span className="documents-profile-avatar">{selected.full_name.trim().charAt(0).toUpperCase()}</span><div><span className="eyebrow">{sourceLabel(selected.source_type)}</span><h3>{selected.full_name}</h3><p>{[selected.company_name,selected.phone].filter(Boolean).join(' · ')||'بيانات الCustomer'}</p></div></div><span className="documents-private-tag"><ShieldCheck size={14}/> Private Files</span></div>
     <div className="documents-folder-tabs"><button className={folder==='passports'?'active':''} onClick={()=>setFolder('passports')}><FolderOpen size={17}/> Passports <small>{files.filter(f=>f.customer_id===selected.id&&f.folder==='passports').length}</small></button><button className={folder==='other_documents'?'active':''} onClick={()=>setFolder('other_documents')}><Folder size={17}/> Other documents <small>{files.filter(f=>f.customer_id===selected.id&&f.folder==='other_documents').length}</small></button></div>
     {folder==='passports'&&<label className="documents-family-field">Passport holder name (optional, for family passports)<input value={familyMember} onChange={e=>setFamilyMember(e.target.value)} placeholder="e.g. John Smith"/></label>}
     <label className="documents-upload-zone"><input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" disabled={busy} onChange={e=>{void uploadFiles(e.target.files);e.currentTarget.value=''}}/><UploadCloud size={24}/><b>{busy?'جارٍ تنفيذ العملية...':'اضغط لاختيار Files أو اسحبها هنا'}</b><small>PDF, images, Word, and Excel · Up to 20 MB per file</small></label>
     <div className="documents-files-head"><b>{folderLabel(folder)}</b><span>{selectedFiles.length} File</span></div>
     {selectedFiles.length?<div className="documents-file-grid">{selectedFiles.map(file=><article key={file.id} className="documents-file-card"><div className="documents-file-icon">{file.mime_type?.startsWith('image/')?<FileImage size={23}/>:<File size={23}/>}</div><div className="documents-file-copy"><b title={file.file_name}>{file.file_name}</b><small>{file.family_member_name?'صاحب الجواز: '+file.family_member_name+' · ':''}{file.source_app} · {file.file_size?Math.max(1,Math.round(file.file_size/1024))+' KB':'—'}</small><small>{new Intl.DateTimeFormat('en-GB').format(new Date(file.created_at))}</small></div><div className="documents-file-actions"><button title="فتح / تنزيل" onClick={()=>void downloadFile(file)}><ArrowDownToLine size={16}/></button><button title="تعديل" onClick={()=>{setEditing(file);setEditName(file.file_name);setEditFolder(file.folder)}}><Pencil size={15}/></button><button title="حذف" onClick={()=>void deleteFile(file)}><Trash2 size={15}/></button></div></article>)}</div>:<div className="empty-state documents-empty"><Folder/><b>This folder is empty</b><span>Upload files to store them in the customer's profile.</span></div>}
    </>:<div className="empty-state documents-empty"><Users size={28}/><b>Select a customer profile</b><span>VISA customers, company employees, and independent customers appear here.</span></div>}
   </div>
  </div>}
  {editing&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null)}}><section className="modal-card documents-edit-modal"><div className="modal-head"><div><span className="eyebrow">EDIT DOCUMENT</span><h2>Edit File Details</h2></div><button className="icon-btn" onClick={()=>setEditing(null)}><X size={18}/></button></div><label>File Name<input value={editName} onChange={e=>setEditName(e.target.value)}/></label><label>Folder<select value={editFolder} onChange={e=>setEditFolder(e.target.value as VaultFile['folder'])}><option value="passports">Passports</option><option value="other_documents">Other documents</option></select></label><div className="modal-actions"><button className="secondary-btn" onClick={()=>setEditing(null)}>Cancel</button><button className="primary-btn" onClick={()=>void saveEdit()} disabled={busy||!editName.trim()}><Check size={15}/> Save</button></div></section></div>}
 </section>
}
