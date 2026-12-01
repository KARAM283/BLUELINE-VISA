import { useEffect, useMemo, useState } from 'react'
import { Building2, RefreshCw, Search, Users, Phone, MapPin, ExternalLink, CheckCircle2, AlertCircle } from 'lucide-react'
import { supabase } from './lib/supabase'

type Person = { external_id: string; name: string; first_name: string | null; last_name: string | null; phone: string | null; email: string | null; organization_name: string | null; synced_at: string }
type Organization = { external_id: string; name: string; phone: string | null; address: string | null; website: string | null; synced_at: string }

export default function PipedriveWorkspace({ isEnglish }: { isEnglish: boolean }) {
  const [tab, setTab] = useState<'people' | 'organizations'>('people')
  const [people, setPeople] = useState<Person[]>([])
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [connected, setConnected] = useState(false)
  const [companyDomain, setCompanyDomain] = useState('')
  const [lastSynced, setLastSynced] = useState<string | null>(null)
  const [counts, setCounts] = useState({ people: 0, organizations: 0 })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const invoke = async (action: string) => {
    if (!supabase) throw new Error('Supabase is not configured')
    const { data, error } = await supabase.functions.invoke('pipedrive-integration', { body: { action } })
    if (error) {
      let message = error.message || 'Request failed'
      const context = (error as { context?: unknown }).context
      if (context instanceof Response) {
        try { const body = await context.clone().json(); if (body?.error) message = String(body.error) } catch {}
      }
      throw new Error(message)
    }
    if (data?.error) throw new Error(data.error)
    return data
  }

  async function loadDirectory() {
    if (!supabase) return
    const [p, o, c] = await Promise.all([
      supabase.from('pipedrive_people').select('external_id,name,first_name,last_name,phone,email,organization_name,synced_at').order('name').limit(10000),
      supabase.from('pipedrive_organizations').select('external_id,name,phone,address,website,synced_at').order('name').limit(10000),
      invoke('config')
    ])
    if (p.error) throw p.error
    if (o.error) throw o.error
    setPeople(p.data ?? [])
    setOrganizations(o.data ?? [])
    setConnected(!!c.connected)
    setCompanyDomain(typeof c.companyDomain === 'string' ? c.companyDomain : '')
    setLastSynced(c.lastSyncedAt || null)
    setCounts({ people: c.peopleCount || p.data?.length || 0, organizations: c.organizationCount || o.data?.length || 0 })
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      try { await loadDirectory() }
      catch (e) { if (active) setError(e instanceof Error ? e.message : 'Unable to load Pipedrive data') }
      finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [])

  async function syncNow() {
    setSyncing(true); setError(''); setNotice('')
    try {
      const result = await invoke('sync')
      await loadDirectory()
      setNotice(isEnglish
        ? `Sync completed: ${result.peopleCount} people and ${result.organizationCount} organizations imported.`
        : `Import complete: ${result.peopleCount} people and ${result.organizationCount} organizations.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not import Pipedrive data') }
    finally { setSyncing(false) }
  }

  const filteredPeople = useMemo(() => people.filter(x => [x.name, x.phone, x.email, x.organization_name].some(v => v?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))), [people, query])
  const filteredOrganizations = useMemo(() => organizations.filter(x => [x.name, x.phone, x.address, x.website].some(v => v?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))), [organizations, query])
  const label = (ar: string, en: string) => isEnglish ? en : ar
  const pipedrivePersonUrl = (externalId: string) => {
    const domain = companyDomain.trim().replace(/^https?:\/\//i, '').replace(/\.pipedrive\.com\/?$/i, '').replace(/\/$/, '')
    if (!/^[a-z0-9-]+$/i.test(domain) || !/^\d+$/.test(externalId)) return null
    return `https://${domain}.pipedrive.com/person/${encodeURIComponent(externalId)}`
  }
  const panel: React.CSSProperties = { background: 'var(--panel, #fff)', border: '1px solid var(--border, #e8edf4)', borderRadius: 14, padding: 20 }
  const muted: React.CSSProperties = { color: 'var(--muted, #8793a5)' }
  const input: React.CSSProperties = { width: '100%', minWidth: 180, border: '1px solid var(--border, #e2e8f0)', borderRadius: 9, padding: '11px 13px', background: 'var(--input-bg, #fff)', color: 'var(--text, #26364c)', font: 'inherit', fontSize: 12 }

  return <div style={{ display: 'grid', gap: 18 }}>
    <section style={{ ...panel, background: 'linear-gradient(125deg,#172943,#24466d)', color: '#fff', border: 0, padding: 25 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: '#ffffff1c', display: 'grid', placeItems: 'center' }}><ExternalLink size={26}/></div>
          <div><span style={{ fontSize: 10, letterSpacing: 1.7, opacity: .7 }}>SALES CRM INTEGRATION</span><h1 style={{ margin: '4px 0', fontSize: 25 }}>Pipedrive</h1><p style={{ margin: 0, fontSize: 12, opacity: .76 }}>{label('Contacts and organizations imported from your Pipedrive account','Contacts and organizations imported from your Pipedrive account')}</p></div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 30, padding: '7px 11px', background: '#ffffff18', fontSize: 11 }}><span style={{ width: 7, height: 7, borderRadius: 10, background: connected ? '#56d69c' : '#e6ad5a' }}/>{connected ? label('Account connected','Connected') : label('Not connected','Not connected')}</span>
          <button type="button" onClick={() => void syncNow()} disabled={!connected || syncing || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, border: 0, borderRadius: 9, padding: '11px 15px', background: '#fff', color: '#172943', fontSize: 12, fontWeight: 700, cursor: 'pointer', opacity: !connected || syncing ? .55 : 1 }}><RefreshCw size={15} style={{ animation: syncing ? 'spin 1s linear infinite' : undefined }}/>{syncing ? label('Importing...','Syncing...') : label('Sync now','Sync now')}</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 26, marginTop: 24, flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: 25, fontWeight: 700 }}>{counts.people.toLocaleString()}</div><div style={{ fontSize: 10, opacity: .7 }}>{label('Contact','People')}</div></div>
        <div><div style={{ fontSize: 25, fontWeight: 700 }}>{counts.organizations.toLocaleString()}</div><div style={{ fontSize: 10, opacity: .7 }}>{label('Company','Organizations')}</div></div>
        <div><div style={{ fontSize: 11, opacity: .7, marginTop: 6 }}>{label('Last sync','Last sync')}</div><div style={{ fontSize: 11, marginTop: 5 }}>{lastSynced ? new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'ar-IQ', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastSynced)) : label('Not synced yet','Not synced yet')}</div></div>
      </div>
    </section>

    {notice && <div style={{ padding: 12, borderRadius: 9, background: '#eaf8f0', color: '#21865e', fontSize: 12, display: 'flex', gap: 8, alignItems: 'center' }}><CheckCircle2 size={16}/>{notice}</div>}
    {error && <div className="error-banner"><AlertCircle size={16}/>{error}</div>}
    {!connected && !loading && <div style={{ ...panel, fontSize: 12, ...muted }}>{label('Connect Pipedrive in System Settings, then return to this app and select Sync now.','Connect Pipedrive in System Settings first, then return here and select Sync now.')}</div>}

    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 17 }}>
        <div><h2 style={{ margin: 0, fontSize: 17, color: 'var(--text, #1e2b40)' }}>{label('Pipedrive directory','Pipedrive directory')}</h2><p style={{ margin: '5px 0 0', fontSize: 11, ...muted }}>{label('Records imported from the company account','Imported records from your company account')}</p></div>
        <div style={{ position: 'relative', minWidth: 240, flex: '0 1 340px' }}><Search size={16} style={{ position: 'absolute', right: isEnglish ? 'auto' : 12, left: isEnglish ? 12 : 'auto', top: 12, ...muted }}/><input style={{ ...input, paddingInlineStart: 35 }} value={query} onChange={e => setQuery(e.target.value)} placeholder={label('Search by name, number, or company...','Search name, phone or company...')}/></div>
      </div>
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border, #e8edf4)', marginBottom: 15 }}>
        <button type="button" onClick={() => setTab('people')} style={{ border: 0, borderBottom: tab === 'people' ? '2px solid #b18a4c' : '2px solid transparent', background: 'transparent', color: tab === 'people' ? 'var(--text, #1e2b40)' : muted.color, padding: '10px 14px', display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700 }}><Users size={16}/>{label('People','People')} ({people.length})</button>
        <button type="button" onClick={() => setTab('organizations')} style={{ border: 0, borderBottom: tab === 'organizations' ? '2px solid #b18a4c' : '2px solid transparent', background: 'transparent', color: tab === 'organizations' ? 'var(--text, #1e2b40)' : muted.color, padding: '10px 14px', display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700 }}><Building2 size={16}/>{label('Companies','Organizations')} ({organizations.length})</button>
      </div>
      {loading ? <div className="loading-card">{label('Loading data...','Loading records...')}</div> : tab === 'people' ? (
        filteredPeople.length ? <div style={{ overflowX: 'auto' }}><table style={{ minWidth: 680 }}><thead><tr><th>{label('Name','Name')}</th><th>{label('Phone number','Phone')}</th><th>Email</th><th>{label('Company','Organization')}</th><th>{label('Open','Open')}</th></tr></thead><tbody>{filteredPeople.map(p => {
          const personUrl = pipedrivePersonUrl(p.external_id)
          return <tr key={p.external_id}><td><b>{p.name}</b><small>PD #{p.external_id}</small></td><td dir="ltr">{p.phone || '—'}</td><td dir="ltr">{p.email || '—'}</td><td>{p.organization_name || '—'}</td><td>{personUrl ? <a href={personUrl} target="_blank" rel="noopener noreferrer" title={label('Open contact in Pipedrive','Open contact in Pipedrive')} aria-label={label(`Open ${p.name}'s contact in Pipedrive`,`Open ${p.name} in Pipedrive`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid var(--border, #dbe3ed)', borderRadius: 8, padding: '7px 10px', color: 'var(--text, #26364c)', textDecoration: 'none', fontSize: 11, fontWeight: 650, whiteSpace: 'nowrap' }}><ExternalLink size={13}/>{label('Open contact','Open contact')}</a> : <span style={{ ...muted, fontSize: 11 }}>{label('Connect your Pipedrive account','Connect Pipedrive domain')}</span>}</td></tr>
        })}</tbody></table></div> : <div className="empty-state"><Users size={25}/><b>{label('No contacts','No people found')}</b><span>{label('Sync to import names and phone numbers.','Run a sync to import names and phone numbers.')}</span></div>
      ) : filteredOrganizations.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 12 }}>{filteredOrganizations.map(o => <article key={o.external_id} style={{ border: '1px solid var(--border, #e8edf4)', borderRadius: 12, padding: 16, minWidth: 0 }}><div style={{ display: 'flex', gap: 9, alignItems: 'center', marginBottom: 12 }}><div style={{ width: 38, height: 38, borderRadius: 10, background: '#eaf1fb', color: '#3768a7', display: 'grid', placeItems: 'center' }}><Building2 size={19}/></div><div style={{ minWidth: 0 }}><b style={{ display: 'block', color: 'var(--text, #24334a)', fontSize: 13 }}>{o.name}</b><small style={muted}>PD #{o.external_id}</small></div></div><div style={{ display: 'grid', gap: 8, fontSize: 11, ...muted }}>{o.phone && <span><Phone size={13} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }}/>{o.phone}</span>}{o.address && <span><MapPin size={13} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }}/>{o.address}</span>}{o.website && <span><ExternalLink size={13} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }}/>{o.website}</span>}</div></article>)}</div> : <div className="empty-state"><Building2 size={25}/><b>{label('No organizations','No organizations found')}</b><span>{label('Sync to import organizations.','Run a sync to import organizations.')}</span></div>}
    </section>
    <div style={{ fontSize: 10, textAlign: 'center', ...muted }}>{label('Records are displayed and searchable in Blue Line Visa. Pipedrive is the source of truth.','Records are mirrored for viewing and search in Blue Line Visa. Pipedrive remains the source of truth.')}</div>
  </div>
}
