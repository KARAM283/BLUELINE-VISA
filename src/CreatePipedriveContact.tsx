import { useState, type FormEvent } from 'react'
import { CheckCircle2, ContactRound, LoaderCircle, Phone, Plus } from 'lucide-react'
import { supabase } from './lib/supabase'

const PREFIXES = ['TK', 'EGY', 'DXB'] as const

export default function CreatePipedriveContact() {
  const [prefix, setPrefix] = useState<(typeof PREFIXES)[number]>('TK')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<{name:string;id:string;phone:string}|null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true); setError(''); setCreated(null)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('pipedrive-integration', {
        body: { action: 'createShortContact', prefix, phone: phone.trim() }
      })
      if (invokeError) throw invokeError
      if (!data?.success || !data?.externalId) throw new Error(data?.error || 'Could not create the Pipedrive contact.')
      setCreated({ name: data.contactName, id: data.externalId, phone: data.phone || phone.trim() })
      setPhone('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the contact. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel" style={{maxWidth:760,margin:'0 auto',padding:30}}>
    <div className="panel-head" style={{alignItems:'flex-start',marginBottom:26}}>
      <div><span className="eyebrow">PIPEDRIVE / QUICK CONTACT</span><h2 style={{fontSize:28,marginTop:8}}>CREATE PIPEDRIVE CONTACT</h2><p style={{marginTop:8,color:'var(--muted)'}}>Create a new contact in the connected company Pipedrive account.</p></div>
      <div className="metric-icon tone-blue"><ContactRound size={25}/></div>
    </div>
    <form onSubmit={submit} style={{display:'grid',gap:22}}>
      <div>
        <label style={{display:'block',fontWeight:700,marginBottom:12}}>CONTACT PREFIX</label>
        <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:12}}>
          {PREFIXES.map(value=><button key={value} type="button" onClick={()=>{setPrefix(value);setCreated(null)}} aria-pressed={prefix===value} style={{minHeight:76,borderRadius:14,border:prefix===value?'2px solid var(--accent)':'1px solid var(--border)',background:prefix===value?'var(--surface-soft)':'var(--surface)',color:'var(--text)',fontSize:22,fontWeight:800,cursor:'pointer'}}>{value}</button>)}
        </div>
      </div>
      <label style={{display:'grid',gap:9,fontWeight:700}}>PHONE NUMBER
        <span style={{display:'flex',alignItems:'center',gap:10,border:'1px solid var(--border)',borderRadius:12,padding:'0 14px',background:'var(--surface)'}}><Phone size={18} color="var(--muted)"/><input value={phone} onChange={e=>{setPhone(e.target.value);setCreated(null)}} type="tel" inputMode="tel" autoComplete="tel" placeholder="Enter phone number" required style={{flex:1,minWidth:0,border:0,outline:0,background:'transparent',color:'var(--text)',padding:'16px 0',fontSize:17}}/></span>
      </label>
      <div style={{padding:15,borderRadius:12,background:'var(--surface-soft)',color:'var(--muted)',fontSize:13}}>The system automatically assigns the next available name: <strong style={{color:'var(--text)'}}>{prefix}, {prefix}1, {prefix}2...</strong></div>
      {error&&<div className="error-line">{error}</div>}
      {created&&<div className="success-line" style={{display:'flex',alignItems:'center',gap:10}}><CheckCircle2 size={19}/><span>Created <strong>{created.name}</strong> in Pipedrive · ID {created.id} · {created.phone}</span></div>}
      <button className="primary-btn" type="submit" disabled={busy||phone.trim().replace(/\\D/g,'').length<5} style={{justifyContent:'center',minHeight:50}}>{busy?<><LoaderCircle size={18} className="spin"/>Creating contact...</>:<><Plus size={18}/>CREATE CONTACT</>}</button>
    </form>
  </section>
}
