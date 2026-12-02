import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { FormEvent, ReactNode } from 'react'
import { Activity, ArrowLeft, ArrowUpRight, Bell, BriefcaseBusiness, CalendarClock, CheckCircle2, CircleAlert, FileText, FileImage, Upload, ExternalLink, LayoutDashboard, LogOut, Plus, Search, Settings2, ShieldCheck, Trash2, Users, X, Plane, Trees, Luggage, Compass, MapPin, Globe2, Building2, MessageCircle, Moon, Sun } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { AppRole, Profile, VisaCase } from './types'
import SettingsPanel from './SettingsPanel'
import DocumentsWorkspace from './DocumentsWorkspace'
import FlightDesk from './FlightDesk'
import FlightSearch from './FlightSearch'
import EmployeesPanel, { EmployeeProfileModal } from './EmployeesPanel'
import DashboardEmployees from './DashboardEmployees'
import { useLanguage } from './i18n'
import InstallAppButton from './InstallAppButton'
import PipedriveWorkspace from './PipedriveWorkspace'
import CreatePipedriveContact from './CreatePipedriveContact'
import CustomerGlobalSearch from './CustomerGlobalSearch'
import GlobalWorkspaceSearch from './GlobalWorkspaceSearch'
import { cleanupDemoData } from './cleanupDemoData'

const pipelineColors = ['#64748b', '#2563eb', '#8b5cf6', '#d97706', '#059669', '#0d9488', '#be123c']
const money = (n: number) => new Intl.NumberFormat('en-US').format(n)
const CASE_COLUMNS = 'id,case_number,customer_full_name,customer_phone,date_of_birth,expire_date,country_id,visa_type_id,pipeline_id,status,priority,due_at,created_at,created_by,assigned_to'

function appConfirm(message:string):Promise<boolean>{
 return new Promise(resolve=>{
  const backdrop=document.createElement('div');backdrop.className='modal-backdrop'
  const card=document.createElement('section');card.className='modal-card global-confirm-modal';card.setAttribute('role','alertdialog');card.setAttribute('aria-modal','true')
  const head=document.createElement('div');head.className='modal-head'
  const copy=document.createElement('div');const eyebrow=document.createElement('span');eyebrow.className='eyebrow';eyebrow.textContent='CONFIRM ACTION'
  const title=document.createElement('h2');title.textContent='Confirm action'
  const description=document.createElement('p');description.textContent=message;copy.append(eyebrow,title,description)
  const close=document.createElement('button');close.type='button';close.className='icon-btn';close.setAttribute('aria-label','Close');close.textContent='×';head.append(copy,close)
  const actions=document.createElement('div');actions.className='modal-actions'
  const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary-btn';cancel.textContent='Cancel'
  const accept=document.createElement('button');accept.type='button';accept.className='primary-btn';accept.textContent='Confirm deletion'
  actions.append(cancel,accept);card.append(head,actions);backdrop.append(card);document.body.append(backdrop)
  const finish=(value:boolean)=>{document.removeEventListener('keydown',onKey);backdrop.remove();resolve(value)}
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')finish(false)}
  close.addEventListener('click',()=>finish(false));cancel.addEventListener('click',()=>finish(false));accept.addEventListener('click',()=>finish(true))
  backdrop.addEventListener('mousedown',event=>{if(event.target===backdrop)finish(false)})
  document.addEventListener('keydown',onKey);accept.focus()
 })
}

export default function App() {
  const { isEnglish } = useLanguage()
  const [session, setSession] = useState<Session | null>(null)
  const [authInitializing, setAuthInitializing] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [role, setRole] = useState<AppRole>('employee')
  const [cases, setCases] = useState<VisaCase[]>([])
  const [pipelines, setPipelines] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [view, setView] = useState<'overview' | 'cases' | 'documents' | 'travel-operations' | 'employees' | 'settings' | 'pipedrive' | 'create-contact'>('overview')
  const [showNew, setShowNew] = useState(false)
  const [selectedCase, setSelectedCase] = useState<VisaCase | null>(null)
  const [query, setQuery] = useState('')
  const [showAppLauncher, setShowAppLauncher] = useState(true)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('blue-line-theme') === 'dark')
  const [appIcons, setAppIcons] = useState<Record<string, string>>({})
  const [showMyProfile, setShowMyProfile] = useState(false)
  const [globalCustomerTarget,setGlobalCustomerTarget] = useState<{source:'visa'|'employee'|'individual';id:string}|null>(null)

  useEffect(() => {
    localStorage.setItem('blue-line-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])
  useEffect(() => {
    if (!session?.user || !supabase || role !== 'admin') return
    void cleanupDemoData().catch(error => console.error('Demo data cleanup failed:', error))
  }, [session?.user?.id, role])

  useEffect(() => {
    if (!session || !supabase) { setAppIcons({}); return }
    let active = true
    void supabase.from('app_launcher_settings').select('icons').eq('id', true).maybeSingle().then(({ data }) => {
      if (active && data?.icons && typeof data.icons === 'object') setAppIcons(data.icons as Record<string, string>)
    })
    return () => { active = false }
  }, [session?.user.id])

  async function saveAppIcon(appId: string, dataUrl: string | null) {
    if (role !== 'admin' || !supabase) throw new Error('You are not authorized to edit app icons.')
    const next = { ...appIcons }
    if (dataUrl) next[appId] = dataUrl
    else delete next[appId]
    const { error } = await supabase.from('app_launcher_settings').upsert({ id: true, icons: next, updated_at: new Date().toISOString() })
    if (error) throw error
    setAppIcons(next)
  }

  const themeToggle = <button className="theme-toggle" type="button" onClick={() => setDarkMode(value => !value)} aria-label={darkMode ? (isEnglish ? 'Switch to light mode' : 'Switch to light mode') : (isEnglish ? 'Switch to dark mode' : 'Switch to dark mode')} title={darkMode ? (isEnglish ? 'Light mode' : 'Light mode') : (isEnglish ? 'Dark mode' : 'Dark mode')}>{darkMode ? <Sun size={17}/> : <Moon size={17}/>}</button>

  useEffect(() => {
    if (!supabase) { setLoading(false); setAuthInitializing(false); return }
    let active = true
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if (active) setSession(next)
    })
    void supabase.auth.getSession().then(async ({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) {
        setError('Could not verify your session. Please sign in again.')
        setSession(null)
      } else if (data.session) {
        const { data: verified, error: verifyError } = await supabase!.auth.getUser()
        if (!active) return
        if (verifyError || !verified.user) {
          await supabase!.auth.signOut()
          if (!active) return
          setSession(null)
          setError('Your session has expired. Please sign in again.')
        } else {
          setSession(data.session)
        }
      } else {
        setSession(null)
      }
      if (active) setAuthInitializing(false)
    }).catch(() => {
      if (active) {
        setSession(null)
        setError('Could not verify your session. Please sign in again.')
        setAuthInitializing(false)
      }
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) { setProfile(null); setCases([]); setLoading(false); return }
    let active = true
    const load = async () => {
      setError('')
      const [{ data: p, error: pe }, { data: roles, error: re }] = await Promise.all([
        supabase!.from('profiles').select('id,full_name,is_active').eq('id', session.user.id).maybeSingle(),
        supabase!.from('user_roles').select('role').eq('user_id', session.user.id)
      ])
      if (!active) return
      if (pe || re) setError([pe?.message, re?.message].filter(Boolean).join(' · '))
      if (pe || !p || !p.is_active) {
        await supabase!.auth.signOut()
        if (!active) return
        setProfile(null)
        setCases([])
        setError(pe ? 'Could not verify account permissions.' : p ? 'This account has been disabled. Contact your administrator.' : 'This account is not configured in the system. Contact your administrator.')
        setLoading(false)
        return
      }
      setProfile(p as Profile)
      const found = (roles ?? []).map(x => x.role as AppRole)
      const resolvedRole: AppRole = found.includes('admin') ? 'admin' : found.includes('manager') ? 'manager' : found.includes('visa_creator') ? 'visa_creator' : 'employee'
      setRole(resolvedRole)
      if (resolvedRole === 'visa_creator') setView('cases')
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [session])

  // Load VISA records independently so every other app can open immediately.
  useEffect(() => {
    if (!supabase || !session?.user) { setCases([]); return }
    let active = true
    void supabase.from('visa_cases').select(CASE_COLUMNS).order('created_at', { ascending: false }).limit(100)
      .then(({ data, error: casesError }) => {
        if (!active) return
        if (casesError) setError(casesError.message)
        else setCases((data ?? []) as VisaCase[])
      })
    return () => { active = false }
  }, [session?.user?.id])

  useEffect(() => {
    if (!supabase || !session?.user) { setPipelines([]); return }
    let active = true
    supabase.from('visa_pipelines').select('id,name').eq('is_active', true).order('created_at')
      .then(({ data, error: pipelineError }) => {
        if (!active) return
        if (pipelineError) setError(pipelineError.message)
        else setPipelines(data ?? [])
      })
    return () => { active = false }
  }, [session])

  useEffect(() => {
    if (!supabase || !session?.user?.id) return
    const userId = session.user.id
    const updatePresence = async () => {
      const section = view
      const action = section === 'cases' ? 'Track VISA applications' : section === 'travel-operations' ? 'Travel, customer, and company operations' : section === 'documents' ? 'Document management' : section === 'pipedrive' || section === 'create-contact' ? 'Create Pipedrive contacts' : section === 'employees' ? 'Manage employees' : section === 'settings' ? 'System settings' : 'Overview'
      await supabase!.from('employee_presence').upsert({ user_id:userId, is_online:true, last_seen_at:new Date().toISOString(), current_section:section, current_action:action, updated_at:new Date().toISOString() })
    }
    void updatePresence()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void updatePresence() }, 30000)
    return () => window.clearInterval(timer)
  }, [session?.user?.id, view])

  async function createPipeline(name: string) {
    if (!supabase) throw new Error('Supabase is not configured')
    setError('')
    const { data, error: createError } = await supabase.rpc('create_visa_pipeline', { p_name: name })
    if (createError) { setError(createError.message); throw createError }
    setPipelines(current => [...current, { id: data as string, name }])
    return data as string
  }

  async function deletePipeline(pipelineId: string) {
    if (!supabase) throw new Error('Supabase is not configured')
    const pipeline = pipelines.find(item => item.id === pipelineId)
    if (!pipeline) return
    const { count, error: countError } = await supabase.from('visa_cases').select('id', { count: 'exact', head: true }).eq('pipeline_id', pipelineId)
    if (countError) throw countError
    if ((count ?? 0) > 0) throw new Error('This pipeline contains applications and cannot be deleted. Move the applications first.')
    const { error: deleteError } = await supabase.from('visa_pipelines').update({ is_active: false }).eq('id', pipelineId).eq('is_active', true)
    if (deleteError) throw deleteError
    setPipelines(current => current.filter(item => item.id !== pipelineId))
  }

  async function moveCaseToPipeline(caseId: string, pipelineId: string) {
    if (!supabase) return
    setError('')
    const previousCase = cases.find(item => item.id === caseId)
    if (!previousCase || previousCase.pipeline_id === pipelineId) return

    // Optimistic update: move the card immediately while Supabase persists it.
    setCases(current => current.map(item => item.id === caseId ? { ...item, pipeline_id: pipelineId } : item))

    const { data, error: moveError } = await supabase.rpc('move_case_to_pipeline', { p_case_id: caseId, p_pipeline_id: pipelineId })
    if (moveError) {
      setCases(current => current.map(item =>
        item.id === caseId && item.pipeline_id === pipelineId
          ? { ...item, pipeline_id: previousCase.pipeline_id }
          : item
      ))
      setError(moveError.message)
      throw moveError
    }
    if (data) setCases(current => current.map(item => item.id === caseId ? data as VisaCase : item))
  }

  async function setCaseOutcome(caseId: string, outcome: 'won' | 'lost') {
    if (!supabase) return
    const previousCase = cases.find(item => item.id === caseId)
    if (!previousCase || previousCase.status === outcome) return
    setCases(current => current.map(item => item.id === caseId ? { ...item, status: outcome } : item))
    const { error: updateError } = await supabase.from('visa_cases').update({ status: outcome }).eq('id', caseId)
    if (updateError) {
      setCases(current => current.map(item => item.id === caseId ? { ...item, status: previousCase.status } : item))
      setError(updateError.message)
      throw updateError
    }
  }

  const filteredCases = useMemo(() => cases.filter(c => [c.case_number, c.customer_full_name, c.customer_phone].some(v => v?.toLowerCase().includes(query.toLowerCase()))), [cases, query])
  const openCases = cases.filter(c => c.status === 'open' || c.status === 'on_hold')
  const overdue = openCases.filter(c => c.due_at && new Date(c.due_at) < new Date()).length
  const displayName = profile?.full_name || session?.user.email?.split('@')[0] || 'User'

  async function signIn(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setAuthBusy(true); setError('')
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (signInError) setError('Incorrect email address or password.')
    } catch {
      setError('Unable to sign in. Check your connection and try again.')
    } finally {
      setAuthBusy(false)
    }
  }
  async function signOut() { if (supabase && session?.user.id) await supabase.from('employee_presence').upsert({user_id:session.user.id,is_online:false,last_seen_at:new Date().toISOString(),updated_at:new Date().toISOString(),current_section:view,current_action:'Signed out'}); await supabase?.auth.signOut() }

  if (!isSupabaseConfigured) return <SetupScreen />
  if (authInitializing) return <main className={`auth-page${darkMode ? " dark-mode" : ""}`}><div className="auth-card"><div className="loading-card">Verifying your session...</div></div></main>
  if (!session) return <main className={`auth-page${darkMode ? " dark-mode" : ""}`} lang="en" dir="ltr"><div className="auth-card"><div className="auth-language">{themeToggle}<InstallAppButton isEnglish={isEnglish}/></div><div className="auth-copy"><span className="eyebrow">BLUE LINE TRAVEL</span><h1>Visa case management,<br/><em>made clearer.</em></h1><p>منصة داخلية لمتابعة معاملات التأشيرات والوثائق والمراحل التشغيلية.</p></div><form onSubmit={signIn} className="auth-form"><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="name@blueline-iq.com" /></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="••••••••" /></label>{error && <div className="error-line">{error}</div>}<button className="primary-btn" disabled={authBusy}>{authBusy?'Signing in...':'Sign in'}<ArrowLeft size={18}/></button></form><div className="auth-foot"><ShieldCheck size={15}/> For Blue Line Travel staff only</div></div><div className="auth-aside" onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty("--mx",`${((e.clientX-r.left)/r.width-.5)*22}px`);e.currentTarget.style.setProperty("--my",`${((e.clientY-r.top)/r.height-.5)*22}px`)}} onPointerLeave={e=>{e.currentTarget.style.setProperty("--mx","0px");e.currentTarget.style.setProperty("--my","0px")}}><div className="orb orb-one"/><div className="orb orb-two"/><div className="travel-scene" aria-hidden="true"><div className="travel-grid"/><div className="travel-moon"/><div className="travel-route"><svg viewBox="0 0 700 420" preserveAspectRatio="none"><path d="M40 330 C145 255 180 365 285 260 S430 100 545 170 S610 80 665 45"/></svg><span className="route-dot route-dot-one"/><span className="route-dot route-dot-two"/></div><div className="neon-plane"><Plane size={62} strokeWidth={1.35}/></div><div className="neon-palm palm-one"><Trees size={100} strokeWidth={1.1}/></div><div className="neon-palm palm-two"><Trees size={72} strokeWidth={1.1}/></div><div className="neon-luggage"><Luggage size={39} strokeWidth={1.3}/></div><div className="neon-compass"><Compass size={35} strokeWidth={1.25}/></div><div className="neon-pin"><MapPin size={25}/></div><div className="neon-globe"><Globe2 size={30}/></div><div className="travel-horizon"/></div><div className={`aside-content ${isEnglish ? "aside-content-en" : "aside-content-ar"}`} lang={isEnglish ? "en" : "ar"} dir={isEnglish ? "ltr" : "rtl"}><span>{isEnglish ? "VISA OPERATIONS / 01" : "VISA OPERATIONS / 01"}</span><h2>{isEnglish ? <>Every journey<br/><em>starts with a clear path.</em></> : <>Every journey<br/><em>starts with a clear path.</em></>}</h2><p>{isEnglish ? "Seamless visa operations, from the first conversation to the final decision." : "Seamless visa operations, from first contact to final decision."}</p><div className="aside-stats"><div><b>01</b><small>{isEnglish ? "One file per application" : "A separate file for every application"}</small></div><div><b>02</b><small>{isEnglish ? "Track every stage" : "Track every stage"}</small></div><div><b>03</b><small>{isEnglish ? "Role-based access" : "Role-based access"}</small></div></div></div></div></main>

  const appItems = [
    { view: 'overview' as const, label: isEnglish ? 'Overview' : 'Overview', icon: <LayoutDashboard size={22}/>, description: isEnglish ? 'Operations overview and activity' : 'Operations overview and performance metrics', visible: true },
    { view: 'cases' as const, label: 'VISA', icon: <BriefcaseBusiness size={22}/>, description: isEnglish ? 'Visa applications and pipelines' : 'Visa applications and processing stages', visible: true, count: cases.length },
    { view: 'documents' as const, label: isEnglish ? 'Documents' : 'Documents', icon: <FileText size={22}/>, description: isEnglish ? 'Manage files and documents' : 'Manage files and documents', visible: role !== 'visa_creator' },
    { view: 'travel-operations' as const, label: 'Travel Operations', icon: <Plane size={22}/>, description: isEnglish ? 'Travel operations workspace' : 'Travel operations workspace', visible: role !== 'visa_creator' },
    { view: 'pipedrive' as const, label: 'Pipedrive', icon: <ExternalLink size={22}/>, description: isEnglish ? 'Contacts and organizations' : 'Contacts and organizations', visible: role === 'admin' },
    { view: 'create-contact' as const, label: 'CREATE PIPEDRIVE CONTACT', icon: <Users size={22}/>, description: 'Create a short contact directly in Pipedrive', visible: true },
    { view: 'employees' as const, label: isEnglish ? 'Employees' : 'Employees', icon: <Users size={22}/>, description: isEnglish ? 'Employee accounts and access' : 'Employee accounts and permissions', visible: role === 'admin' },
    { view: 'settings' as const, label: isEnglish ? 'System Settings' : 'System settings', icon: <Settings2 size={22}/>, description: isEnglish ? 'Configure your workspace' : 'Manage system settings', visible: role === 'manager' || role === 'admin' },
  ].filter(item => item.visible)

  return <div className={`app-shell${darkMode ? " dark-mode" : ""}`} lang="en" dir="ltr">
    <main className="main-area">
      <header className="topbar app-topbar">
        {!showAppLauncher && (() => {
          const currentApp = appItems.find(item => item.view === view)
          if (!currentApp) return null
          return <div className="app-current-identity" aria-label={currentApp.label}>
            <span className="app-current-identity-icon">{appIcons[currentApp.view] ? <img src={appIcons[currentApp.view]} alt=""/> : currentApp.icon}</span>
            <strong>{currentApp.label}</strong>
          </div>
        })()}
        <div className="app-topbar-navigation">
          <button className={`app-launcher-trigger${showAppLauncher ? ' active' : ''}`} type="button" onClick={() => setShowAppLauncher(true)} aria-label={isEnglish ? 'Open apps' : 'Open apps'}>
            <LayoutDashboard size={18}/><span>{isEnglish ? 'Apps' : 'Apps'}</span>
          </button>
          <div className="app-topbar-divider"/>
          <nav className="app-quick-nav" aria-label={isEnglish ? 'Application navigation' : 'App navigation'}>
            {appItems.map(item => <button key={item.view} type="button" className={`app-quick-link${!showAppLauncher && view === item.view ? ' active' : ''}`} onClick={() => { setView(item.view); setShowAppLauncher(false) }} title={item.label}>
              {appIcons[item.view] ? <img className="app-quick-custom-icon" src={appIcons[item.view]} alt=""/> : item.icon}<span>{item.label}</span>
            </button>)}
          </nav>
        </div>
        <div className="top-actions app-top-actions">{themeToggle}<InstallAppButton isEnglish={isEnglish}/><span className="today">{new Intl.DateTimeFormat('en-GB',{dateStyle:'full'}).format(new Date())}</span><button className="icon-btn" title={isEnglish ? 'Notifications' : 'Notifications'}><Bell size={18}/><i/></button><button type="button" className="top-avatar" onClick={()=>setShowMyProfile(true)} title={isEnglish ? "My profile" : "My Profile"}>{displayName.slice(0,1)}</button><button className="icon-btn app-signout" onClick={signOut} title={isEnglish ? 'Sign out' : 'Sign out'}><LogOut size={17}/></button></div>
      </header>
      {showMyProfile && <EmployeeProfileModal userId={session.user.id} onClose={()=>setShowMyProfile(false)} isEnglish={isEnglish}/>}
      {showAppLauncher ? <section className="app-launcher-page">
        <GlobalWorkspaceSearch isEnglish={isEnglish} onNavigate={(target,source)=>{setShowAppLauncher(false);setGlobalCustomerTarget({source:source.source,id:source.id});if(target==='visa'){setView('cases');const found=cases.find(item=>item.id===source.caseId);if(found)setSelectedCase(found)}else if(target==='documents'){setView('documents')}else{setView('travel-operations')}}}/>
        <div className="app-launcher-grid">
          {appItems.map((item,index) => <button key={item.view} type="button" className={`app-launcher-card app-launcher-tone-${index % 6}`} onClick={() => { setView(item.view); setShowAppLauncher(false) }}>
            <span className="app-launcher-icon">{appIcons[item.view] ? <img src={appIcons[item.view]} alt=""/> : item.icon}</span><span className="app-launcher-card-copy"><b>{item.label}</b></span>
          </button>)}
        </div>
        <div className="app-launcher-watermark" aria-label="Discover — Blue Line — The Beyond"><span className="app-launcher-wordmark app-launcher-wordmark-left">DISCOVER</span><img src="/blue-line-mark.svg" alt="Blue Line"/><span className="app-launcher-wordmark app-launcher-wordmark-right">THE BEYOND</span></div><footer className="app-launcher-footer"><Brand/><span>BLUE LINE TRAVEL · INTERNAL WORKSPACE</span></footer>
      </section> : <div className="page-content" key={view}>
      {error && <div className="error-banner"><CircleAlert size={17}/>{error}</div>}
      {loading ? <div className="loading-card">Loading system data...</div> : <>
        {view==='overview' && <><section className="metrics-grid"><Metric icon={<BriefcaseBusiness/>} label="Total applications" value={cases.length} note="All registered files" tone="blue"/><Metric icon={<Activity/>} label="In progress" value={openCases.length} note="Currently open cases" tone="violet"/><Metric icon={<CalendarClock/>} label="Overdue" value={overdue} note="Need follow-up" tone="orange"/><Metric icon={<CheckCircle2/>} label="Completed" value={cases.filter(c=>c.status==='completed').length} note="Successfully processed" tone="green"/></section><DashboardEmployees/></>}
        {view==='create-contact' ? <CreatePipedriveContact/> : view==='pipedrive' ? <PipedriveWorkspace isEnglish={isEnglish}/> : view==='employees' ? <EmployeesPanel currentUserId={session.user.id}/> : view==='settings' ? <SettingsPanel canManageIcons={role==='admin'} iconOverrides={appIcons} onSaveAppIcon={saveAppIcon}/> : view==='documents' ? <DocumentsWorkspace cases={cases} userId={session.user.id} initialCustomer={globalCustomerTarget}/> : view==='travel-operations' ? <TravelOperationsWorkspace isEnglish={isEnglish} initialCustomer={globalCustomerTarget}/> : view==='overview' ? <section className="content-grid"><div className="panel"><div className="panel-head"><div><h2>Recent cases</h2><p>Latest created files</p></div><button className="text-btn" onClick={()=>setView('cases')}>View all <ArrowLeft size={15}/></button></div><CaseTable rows={cases.slice(0,6)}/></div><div className="panel stages-panel"><div className="panel-head"><div><h2>{isEnglish ? 'Cases distribution' : 'Application distribution'}</h2><p>{isEnglish ? 'Number of cases in each pipeline' : 'Number of applications in each pipeline'}</p></div><BriefcaseBusiness size={19}/></div>{pipelines.length ? pipelines.map((pipeline,i)=><div className="pipeline-summary-row" key={pipeline.id}><span className="pipeline-summary-dot" style={{background:pipelineColors[i % pipelineColors.length]}}/><span>{pipeline.name}</span><b>{cases.filter(c=>c.pipeline_id===pipeline.id).length}</b></div>) : <div className="pipeline-summary-note">Add a pipeline to see it here.</div>}</div></section> : <PipelineBoard pipelines={pipelines} rows={filteredCases} query={query} onQueryChange={setQuery} canManage={role==='manager'||role==='admin'} canCreate={role==='visa_creator'||role==='manager'||role==='admin'} canMove={role!=='visa_creator'} onCreate={createPipeline} onMove={moveCaseToPipeline} onDelete={deletePipeline} onOpen={setSelectedCase} onAddCase={()=>setShowNew(true)} onSetOutcome={setCaseOutcome}/>}
      </>}
      <footer className="page-footer"><span>Blue Line Travel</span><span>Visa case tracking system · Initial release</span></footer></div>}
    </main>
    {selectedCase && <CaseDetailsModal item={selectedCase} userId={session.user.id} canDelete={role==='manager'||role==='admin'} onClose={()=>setSelectedCase(null)} onDeleted={()=>{setSelectedCase(null);setCases(current=>current.filter(row=>row.id!==selectedCase.id))}} onUpdated={()=>{}}/>}
    {showNew && <NewCaseModal onClose={()=>setShowNew(false)} onCreated={created=>{setShowNew(false);if(created)setCases(current=>[created,...current.filter(row=>row.id!==created.id)].slice(0,100))}} userId={session.user.id}/>}
  </div>
}

function Brand(){return <div className="brand brand-logo-wrap"><img className="brand-logo" src="/blue-line-watermark.png" alt="Blue Line — Discover the Beyond" /></div>}
function SetupScreen(){return <main className="setup-page"><div className="setup-card"><Brand/><div className="setup-icon"><Settings2/></div><h1>Finish connecting sign-in settings</h1><p>The application is ready. Add your public Supabase environment values to enable sign-in.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code><small>Use only the anon / publishable key. Never put the service role key in the frontend.</small></div></main>}
function Metric({icon,label,value,note,tone}:{icon:ReactNode;label:string;value:number;note:string;tone:string}){return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span>{label}</span><strong>{money(value)}</strong><small>{note}</small></div>}
function PipelineBoard({pipelines,rows,query,onQueryChange,canManage,canCreate,canMove,onCreate,onMove,onDelete,onOpen,onAddCase,onSetOutcome}:{pipelines:{id:string;name:string}[];rows:VisaCase[];query:string;onQueryChange:(value:string)=>void;canManage:boolean;canCreate:boolean;canMove:boolean;onCreate:(name:string)=>Promise<string>;onMove:(caseId:string,pipelineId:string)=>Promise<void>;onDelete:(pipelineId:string)=>Promise<void>;onOpen:(item:VisaCase)=>void;onAddCase:()=>void;onSetOutcome:(caseId:string,outcome:'won'|'lost')=>Promise<void>}){
  const { isEnglish } = useLanguage()
  const [newName,setNewName]=useState('')
  const [creating,setCreating]=useState(false)
  const [moving,setMoving]=useState<string|null>(null)
  const [localError,setLocalError]=useState('')
  async function create(e:FormEvent){
    e.preventDefault()
    if(!newName.trim()||creating)return
    setCreating(true);setLocalError('')
    try{await onCreate(newName.trim());setNewName('')}catch(err){setLocalError(err instanceof Error?err.message:'Could not create pipeline')}
    finally{setCreating(false)}
  }
  async function removePipeline(pipelineId:string,pipelineName:string){
    if(!canManage)return
    if(!(await appConfirm(`Delete pipeline "${pipelineName}"? Pipelines containing applications cannot be deleted.`)))return
    setLocalError('')
    try{await onDelete(pipelineId)}catch(err){setLocalError(err instanceof Error?err.message:'Could not delete pipeline')}
  }
  async function move(caseId:string,pipelineId:string){
    if(!pipelineId)return
    setMoving(caseId);setLocalError('')
    try{await onMove(caseId,pipelineId)}catch(err){setLocalError(err instanceof Error?err.message:'Could not move application')}
    finally{setMoving(null)}
  }
  async function setOutcome(caseId:string,outcome:'won'|'lost'){
    setMoving(caseId);setLocalError('')
    try{await onSetOutcome(caseId,outcome)}catch(err){setLocalError(err instanceof Error?err.message:'Could not update application outcome')}
    finally{setMoving(null)}
  }
  return <section className="panel pipelines-panel">
    <div className="panel-head pipelines-heading"><div><span className="eyebrow">VISA / PIPELINES</span><h2>PIPELINES</h2><p>{rows.length} file · {pipelines.length} Pipeline</p></div>
      <div className="pipeline-tools"><div className="search-box"><Search size={16}/><input value={query} onChange={e=>onQueryChange(e.target.value)} placeholder="Search by name or case number..."/></div>
      {canCreate&&<button type="button" className="primary-btn compact" onClick={onAddCase}><Plus size={16}/>{isEnglish ? "ADD CASE" : "Add application"}</button>}{canManage&&<form className="pipeline-create" onSubmit={create}><input aria-label="Pipeline name" placeholder="New pipeline name" value={newName} onChange={e=>setNewName(e.target.value)} required/><button className="primary-btn compact" disabled={creating||!newName.trim()}><Plus size={16}/>{creating?'Creating...':'Add pipeline'}</button></form>}
      </div>
    </div>
    {localError&&<div className="error-banner">{localError}</div>}
    {!pipelines.length?<div className="empty-state"><BriefcaseBusiness size={25}/><b>No pipelines yet</b><span>{canManage?'Create the first pipeline to start organizing visa applications.':'Pipelines have not been created yet.'}</span></div>:
      <div className="pipeline-board">{pipelines.map((pipeline,index)=>{
        const items=rows.filter(item=>item.pipeline_id===pipeline.id)
        return <section className="pipeline-column" key={pipeline.id} onDragOver={e=>{if(canMove)e.preventDefault()}} onDrop={e=>{if(!canMove)return;e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(id)void move(id,pipeline.id)}}>
          <div className="pipeline-column-head"><span className="pipeline-color" style={{background:pipelineColors[index%pipelineColors.length]}}/><div><b>{pipeline.name}</b><small>Applications</small></div><span className="pipeline-count">{items.length}</span>{canManage&&<button type="button" className="icon-btn pipeline-delete-btn" title="Delete pipeline" aria-label={`Delete ${pipeline.name}`} onClick={()=>void removePipeline(pipeline.id,pipeline.name)}><Trash2 size={15}/></button>}</div>
          <div className="pipeline-cards">{items.length?items.map(item=><article className="pipeline-case-card" key={item.id} draggable={canMove&&moving!==item.id} onDragStart={e=>{if(!canMove)return;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',item.id)}}>
            <div className="pipeline-case-top"><span className="case-id">{item.case_number||'—'}</span><span className={`priority priority-${item.priority}`}>{item.priority==='urgent'?'Urgent':item.priority==='high'?'High':item.priority==='low'?'Low':'Normal'}</span></div>
            <b>{item.customer_full_name}</b><small>{item.customer_phone||'No phone number'}</small>
            <div className="pipeline-case-meta"><span className={`status status-${item.status}`}>{item.status==='won'?'WON':item.status==='lost'?'LOST':item.status==='completed'?'Completed':item.status==='on_hold'?'On hold':item.status==='cancelled'?'Cancelled':'In progress'}</span><span>{new Intl.DateTimeFormat('en-GB').format(new Date(item.created_at))}</span></div>
            <div className="pipeline-outcome-actions"><button type="button" className={`outcome-btn outcome-won${item.status==='won'?' is-active':''}`} disabled={moving===item.id} aria-pressed={item.status==='won'} onClick={()=>void setOutcome(item.id,'won')}>WON</button><button type="button" className={`outcome-btn outcome-lost${item.status==='lost'?' is-active':''}`} disabled={moving===item.id} aria-pressed={item.status==='lost'} onClick={()=>void setOutcome(item.id,'lost')}>LOST</button></div>{canMove&&<label className="pipeline-move-select">Move to pipeline<select value={pipeline.id} disabled={moving===item.id} onChange={e=>void move(item.id,e.target.value)}><option value={pipeline.id}>{pipeline.name}</option>{pipelines.filter(target=>target.id!==pipeline.id).map(target=><option key={target.id} value={target.id}>{target.name}</option>)}</select></label>}<button type="button" className="case-open-btn" onClick={()=>onOpen(item)}>فتح file المعاملة <ArrowLeft size={13}/></button>
          </article>):<div className="pipeline-drop-empty">{isEnglish ? 'Drag a case here' : 'Drag an application here'}</div>}</div>
        </section>
      })}</div>}
  </section>
}

function CaseTable({rows}:{rows:VisaCase[]}){if(!rows.length)return <div className="empty-state"><FileText size={25}/><b>No cases yet</b><span>Create the first case to start tracking.</span></div>;return <div className="table-wrap"><table><thead><tr><th>Case number</th><th>Customer name</th><th>Priority</th><th>Status</th><th>Created date</th></tr></thead><tbody>{rows.map(c=><tr key={c.id}><td className="case-id">{c.case_number||'—'}</td><td><b>{c.customer_full_name}</b><small>{c.customer_phone||'No number'}</small></td><td><span className={`priority priority-${c.priority}`}>{c.priority==='urgent'?'Urgent':c.priority==='high'?'High':c.priority==='low'?'Low':'Normal'}</span></td><td><span className={`status status-${c.status}`}>{c.status==='won'?'WON':c.status==='lost'?'LOST':c.status==='completed'?'Completed':c.status==='on_hold'?'On hold':c.status==='cancelled'?'Cancelled':'In progress'}</span></td><td>{new Intl.DateTimeFormat('en-GB').format(new Date(c.created_at))}</td></tr>)}</tbody></table></div>}
function NewCaseModal({onClose,onCreated,userId}:{onClose:()=>void;onCreated:(created?:VisaCase)=>void;userId:string}){
 const { isEnglish } = useLanguage()
 const [firstName,setFirstName]=useState('');const [lastName,setLastName]=useState('');const [passportNumber,setPassportNumber]=useState('');const [nationality,setNationality]=useState('');const [passportIssueDate,setPassportIssueDate]=useState('');const [phone,setPhone]=useState('');const [dateOfBirth,setDateOfBirth]=useState('');const [expireDate,setExpireDate]=useState('');const [country,setCountry]=useState('');const [visa,setVisa]=useState('');const [pipeline,setPipeline]=useState('');const [passportFile,setPassportFile]=useState<File|null>(null);const [files,setFiles]=useState<File[]>([]);const [busy,setBusy]=useState(false);const [ocrBusy,setOcrBusy]=useState(false);const [dragging,setDragging]=useState(false);const [ocrNote,setOcrNote]=useState('');const [error,setError]=useState('');
 const [countries,setCountries]=useState<{id:string;name:string}[]>([]);const [visas,setVisas]=useState<{id:string;name:string;country_id:string}[]>([]);const [pipelines,setPipelines]=useState<{id:string;name:string}[]>([])
 useEffect(()=>{const load=async()=>{const [a,b,c]=await Promise.all([supabase!.from('countries').select('id,name').eq('is_active',true).order('name'),supabase!.from('visa_types').select('id,name,country_id').eq('is_active',true).order('name'),supabase!.from('visa_pipelines').select('id,name').eq('is_active',true).order('created_at')]);setCountries(a.data??[]);setVisas(b.data??[]);setPipelines(c.data??[]) };void load()},[])
 const filteredVisas=visas.filter(v=>v.country_id===country)
 const acceptedTypes=['application/pdf','image/jpeg','image/png','image/webp']
 async function readPassport(file:File){
  setError('');setOcrNote('');
  if(!acceptedTypes.includes(file.type)){setError('Upload a JPG, PNG, WEBP, or PDF file only.');return}
  if(file.size>4*1024*1024){setError('For Gemini to read the passport, keep the scan under 4 MB. You can upload regular attachments up to 20 MB.');return}
  setPassportFile(file);
  if(!supabase)return;
  setOcrBusy(true);
  try{
   const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{const result=String(reader.result||'');resolve(result.slice(result.indexOf(',')+1))};reader.onerror=()=>reject(new Error('Could not read file'));reader.readAsDataURL(file)});
   const {data,error:invokeError}=await supabase.functions.invoke('passport-ocr',{body:{fileName:file.name,mimeType:file.type,base64}});
   if(invokeError){
     let detail=invokeError.message||'Could not connect to the passport recognition service.';
     const context=(invokeError as {context?:unknown}).context;
     if(context instanceof Response){try{const body=await context.clone().json();if(body?.error)detail=String(body.error)}catch{try{const body=await context.clone().text();if(body)detail=body.slice(0,500)}catch{}}}
     throw new Error(detail);
    }
   if(data?.error)throw new Error(data.error);
   const extracted=data?.data;
   if(!extracted)throw new Error('No data could be extracted from the file.');
   if(extracted.first_name)setFirstName(extracted.first_name);
   if(extracted.last_name)setLastName(extracted.last_name);
   if(extracted.passport_number)setPassportNumber(extracted.passport_number);
   if(extracted.nationality)setNationality(extracted.nationality);
   if(extracted.date_of_birth)setDateOfBirth(extracted.date_of_birth);
   if(extracted.issue_date)setPassportIssueDate(extracted.issue_date);
   if(extracted.expiry_date)setExpireDate(extracted.expiry_date);
   setOcrNote('Gemini extracted the data. Review the fields and correct any details before saving.'+(extracted.notes?' '+extracted.notes:''));
  }catch(e){setError(e instanceof Error?e.message:'Gemini could not read the passport.');}
  finally{setOcrBusy(false)}
 }
 async function submit(e:FormEvent){
  e.preventDefault();const client=supabase;if(!client)return;setBusy(true);setError('')
  const fullName=[firstName.trim(),lastName.trim()].filter(Boolean).join(' ')
  if(!fullName){setError('Enter the first and last name.');setBusy(false);return}
  const uploadFiles=[...(passportFile?[passportFile]:[]),...files]
  const invalid=uploadFiles.find(file=>file.size>20*1024*1024||!acceptedTypes.includes(file.type))
  if(invalid){setError(invalid.size>20*1024*1024?'File '+invalid.name+' exceeds 20 MB.':'File type '+invalid.name+' is not supported. Upload a PDF or image.');setBusy(false);return}
  const result=await client.from('visa_cases').insert({created_by:userId,customer_full_name:fullName,customer_first_name:firstName.trim()||null,customer_last_name:lastName.trim()||null,customer_phone:phone.trim()||null,passport_number:passportNumber.trim()||null,nationality:nationality.trim()||null,passport_issue_date:passportIssueDate||null,date_of_birth:dateOfBirth||null,expire_date:expireDate||null,country_id:country,visa_type_id:visa,pipeline_id:pipeline}).select(CASE_COLUMNS).single()
  if(result.error||!result.data){setError(result.error?.message||'Could not create application');setBusy(false);return}
  const uploadItems=uploadFiles.map(file=>{const safeName=file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/^\\.+/,'').slice(-100)||'attachment';return {file,path:result.data.id+'/'+crypto.randomUUID()+'-'+safeName}})
  const uploadedPaths:string[]=[]
  let vaultPath:string|null=null
  let vaultFileId:string|null=null
  try{
   const uploadResults=await Promise.allSettled(uploadItems.map(async item=>{const uploaded=await client.storage.from('visa-case-documents').upload(item.path,item.file,{contentType:item.file.type,upsert:false});if(uploaded.error)throw new Error(item.file.name+': '+uploaded.error.message);uploadedPaths.push(item.path)}));const failedUpload=uploadResults.find(result=>result.status==='rejected');if(failedUpload?.status==='rejected')throw failedUpload.reason
   if(uploadItems.length){const saved=await client.from('case_documents').insert(uploadItems.map(item=>({case_id:result.data.id,document_type_id:null,storage_path:item.path,original_filename:item.file.name,mime_type:item.file.type,uploaded_by:userId})));if(saved.error)throw saved.error}
   if(passportFile){
    const customer=await client.from('document_customers').upsert({source_type:'visa_case',source_id:result.data.id,full_name:fullName,phone:phone.trim()||null,company_name:null},{onConflict:'source_type,source_id'}).select('id').single()
    if(customer.error||!customer.data)throw customer.error||new Error('Could not create the customer Documents profile.')
    const safePassportName=passportFile.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/^\\.+/,'').slice(-100)||'passport'
    vaultPath=customer.data.id+'/passports/'+crypto.randomUUID()+'-'+safePassportName
    const vaultUpload=await client.storage.from('workspace-documents').upload(vaultPath,passportFile,{contentType:passportFile.type,upsert:false})
    if(vaultUpload.error)throw vaultUpload.error
    const vaultMeta=await client.from('document_files').insert({customer_id:customer.data.id,folder:'passports',file_name:passportFile.name,storage_bucket:'workspace-documents',storage_path:vaultPath,mime_type:passportFile.type,file_size:passportFile.size,source_app:'VISA',source_record_id:result.data.id,uploaded_by:userId}).select('id').single()
    if(vaultMeta.error||!vaultMeta.data)throw vaultMeta.error||new Error('Could not register the passport in Documents.')
    vaultFileId=vaultMeta.data.id
    await client.from('document_activity').insert({customer_id:customer.data.id,file_id:vaultFileId,actor_id:userId,action:'upload',details:{file_name:passportFile.name,folder:'passports',source_app:'VISA'}})
   }
   setBusy(false);onCreated(result.data as VisaCase)
  }catch(err){
   if(vaultFileId)await client.from('document_files').delete().eq('id',vaultFileId)
   if(vaultPath)await client.storage.from('workspace-documents').remove([vaultPath])
   if(uploadedPaths.length)await client.storage.from('visa-case-documents').remove(uploadedPaths)
   await client.from('case_documents').delete().eq('case_id',result.data.id)
   await client.from('visa_cases').delete().eq('id',result.data.id)
   setError('The application could not be created.'+(err instanceof Error?': '+err.message:''))
   setBusy(false)
  }
 }
 return createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy&&!ocrBusy)onClose()}}><form className="modal-card case-create-modal" onSubmit={submit}>
 <div className="modal-head"><div><span className="eyebrow">NEW APPLICATION</span><h2>Create a new case</h2><p>{isEnglish ? 'Upload a passport image or PDF and Gemini will extract the details automatically. Review the image and extracted information before saving.' : 'Upload a passport image or PDF. Gemini will extract the details automatically. Review the image and details before saving.'}</p></div><button type="button" className="icon-btn" onClick={onClose} disabled={busy||ocrBusy}><X/></button></div>
 <div className="case-create-layout">
  <aside className="case-preview-column">
   <div className="case-preview-heading"><div><b>PASSPORT PREVIEW</b><small>{passportFile?passportFile.name:'Passport preview'}</small></div><span>{passportFile?'READY':'NO FILE'}</span></div>
   <div className={dragging?'passport-dropzone is-dragging':'passport-dropzone'} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={e=>{e.preventDefault();setDragging(false)}} onDrop={e=>{e.preventDefault();setDragging(false);const file=e.dataTransfer.files?.[0];if(file)void readPassport(file)}}>
    {passportFile?<FilePreview file={passportFile} large/>:<><div className="passport-drop-icon"><FileText size={23}/></div><b>Drop a passport image or PDF here</b><span>A large preview will appear here so you can visually verify the details</span></>}
    <label className="passport-browse">{passportFile?'Change passport file':'Choose passport image'}<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" disabled={ocrBusy||busy} onChange={e=>{const file=e.target.files?.[0];if(file)void readPassport(file);e.currentTarget.value=''}}/></label>
    {ocrBusy&&<small className="passport-reading">Gemini is analyzing the passport...</small>}{ocrNote&&<small className="passport-success">{ocrNote}</small>}
   </div>
   <div className="case-preview-attachments"><div className="case-preview-heading"><div><b>ATTACHMENTS PREVIEW</b><small>{files.length} file مرفق</small></div></div>
    {files.length?<div className="case-preview-file-list">{files.map((file,index)=><div className="case-preview-file" key={file.name+'-'+file.size+'-'+index}><FilePreview file={file}/><span><b>{file.name}</b><small>{file.type.includes('pdf')?'PDF':'Image'} · {(file.size/1024/1024).toFixed(2)} MB</small></span><button type="button" aria-label="Remove attachment" disabled={busy} onClick={()=>setFiles(current=>current.filter((_,i)=>i!==index))}><X size={15}/></button></div>)}</div>:<div className="case-preview-empty">Any image or PDF attachment you add will be previewed here.</div>}
   </div>
  </aside>
  <section className="case-create-fields">
   <div className="form-row"><label>FIRST NAME<input value={firstName} onChange={e=>setFirstName(e.target.value)} required placeholder="Given name(s)"/></label><label>LAST NAME<input value={lastName} onChange={e=>setLastName(e.target.value)} required placeholder="Surname"/></label></div>
   <div className="form-row"><label>PASSPORT NUMBER<input value={passportNumber} onChange={e=>setPassportNumber(e.target.value)} placeholder="Passport number"/></label><label>NATIONALITY<input value={nationality} onChange={e=>setNationality(e.target.value)} placeholder="Nationality"/></label></div>
   <label>PHONE<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+964..."/></label>
   <div className="form-row"><label>DATE OF BIRTH<input type="date" value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)}/></label><label>ISSUE DATE<input type="date" value={passportIssueDate} onChange={e=>setPassportIssueDate(e.target.value)}/></label></div>
   <label>EXPIRE DATE<input type="date" value={expireDate} onChange={e=>setExpireDate(e.target.value)}/></label>
   <div className="form-row"><label>Country<select value={country} onChange={e=>{setCountry(e.target.value);setVisa('');setPipeline('')}} required><option value="">Select country</option>{countries.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Visa type<select value={visa} onChange={e=>{setVisa(e.target.value);setPipeline('')}} required disabled={!country}><option value="">Select type</option>{filteredVisas.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label></div>
   <label>Pipeline<select value={pipeline} onChange={e=>setPipeline(e.target.value)} required disabled={!visa}><option value="">Select pipeline</option>{pipelines.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label className="case-attachment-picker">ATTACHMENTS <span>Images or PDFs · 20 MB maximum per file</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>{setFiles(current=>[...current,...Array.from(e.target.files??[])]);e.currentTarget.value=''}}/></label>
  </section>
 </div>
 {error&&<div className="error-line">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose} disabled={busy||ocrBusy}>Cancel</button><button className="primary-btn" disabled={busy||ocrBusy||!pipeline}>{busy?'Saving and uploading...':ocrBusy?'Reading passport...':'Save case'}<Plus size={17}/></button></div>
 </form></div>,document.body)
}

function FilePreview({file,large=false}:{file:File;large?:boolean}){
 const [url,setUrl]=useState('');
 useEffect(()=>{const next=URL.createObjectURL(file);setUrl(next);return()=>URL.revokeObjectURL(next)},[file]);
 if(!url)return <div className={large?'file-preview-large file-preview-loading':'file-preview-thumb'}/>;
 if(file.type==='application/pdf')return large?<iframe className="file-preview-large file-preview-pdf" src={url} title={file.name}/>:<div className="file-preview-thumb file-preview-pdf-thumb"><FileText size={25}/><small>PDF</small></div>;
 return <img className={large?'file-preview-large':'file-preview-thumb'} src={url} alt={file.name}/>;
}

type CaseAttachment={id:string;storage_path:string;original_filename:string;mime_type:string|null;uploaded_at:string}
function CaseDetailsModal({item,userId,canDelete,onClose,onDeleted,onUpdated}:{item:VisaCase;userId:string;canDelete:boolean;onClose:()=>void;onDeleted:()=>void;onUpdated:()=>void}){
 const [attachments,setAttachments]=useState<CaseAttachment[]>([]);const [busy,setBusy]=useState(false);const [deleting,setDeleting]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('')
 async function load(){if(!supabase)return;const result=await supabase.from('case_documents').select('id,storage_path,original_filename,mime_type,uploaded_at').eq('case_id',item.id).is('document_type_id',null).order('uploaded_at',{ascending:false});if(result.error)setError(result.error.message);setAttachments((result.data??[]) as CaseAttachment[])}
 useEffect(()=>{void load()},[item.id])
 async function addFiles(files:FileList|null){if(!supabase||!files?.length)return;setBusy(true);setError('');setNotice('')
  for(const file of Array.from(files)){
   if(file.size>20*1024*1024){setError('File '+file.name+' exceeds 20 MB.');continue}
   if(!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type)){setError('File type '+file.name+' is not supported.');continue}
   const safeName=file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/^\.+/,'').slice(-100)||'attachment';const path=item.id+'/'+crypto.randomUUID()+'-'+safeName
   const up=await supabase.storage.from('visa-case-documents').upload(path,file,{contentType:file.type,upsert:false});if(up.error){setError(up.error.message);continue}
   const meta=await supabase.from('case_documents').insert({case_id:item.id,document_type_id:null,storage_path:path,original_filename:file.name,mime_type:file.type,uploaded_by:userId})
   if(meta.error){await supabase.storage.from('visa-case-documents').remove([path]);setError(meta.error.message)}
  }
  await load();onUpdated();setBusy(false);if(!error)setNotice('Application attachments updated.')
 }
 async function deleteCase(){if(!supabase||!canDelete||deleting||busy)return;if(!(await appConfirm(`Delete application "${item.customer_full_name}"? Its data and attachments will be permanently deleted.`)))return;setDeleting(true);setError('');setNotice('');try{const docs=await supabase.from('case_documents').select('storage_path').eq('case_id',item.id);if(docs.error)throw docs.error;const paths=(docs.data??[]).map(doc=>doc.storage_path);if(paths.length){const removed=await supabase.storage.from('visa-case-documents').remove(paths);if(removed.error)throw removed.error}const result=await supabase.from('visa_cases').delete().eq('id',item.id).select('id').maybeSingle();if(result.error)throw result.error;if(!result.data)throw new Error('The application was not deleted. Check your permissions.');onDeleted()}catch(err){setError(err instanceof Error?err.message:'Could not delete application')}finally{setDeleting(false)}}
 async function openAttachment(file:CaseAttachment){if(!supabase)return;const tab=window.open('about:blank','_blank');const result=await supabase.storage.from('visa-case-documents').createSignedUrl(file.storage_path,120);if(result.error||!result.data?.signedUrl){tab?.close();setError(result.error?.message||'Could not open file');return}if(tab)tab.location.href=result.data.signedUrl;else window.location.href=result.data.signedUrl}
 return createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal-card case-details-modal"><div className="modal-head"><div><span className="eyebrow">VISA / CASE FILE</span><h2>{item.customer_full_name}</h2><p>{item.case_number||'Application number unavailable'}</p></div><button type="button" className="icon-btn" onClick={onClose}><X/></button></div>
 <div className="case-details-grid"><div><small>NAME</small><b>{item.customer_full_name}</b></div><div><small>PHONE</small><b>{item.customer_phone||'—'}</b></div><div><small>DATE OF BIRTH</small><b>{item.date_of_birth||'—'}</b></div><div><small>EXPIRE DATE</small><b>{item.expire_date||'—'}</b></div></div>
 <div className="case-attachments-section"><div className="case-attachments-head"><div><b>ATTACHMENTS</b><small>{attachments.length} file مرفق</small></div><label className="secondary-btn case-add-attachment"><Plus size={15}/> Add attachments<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>{void addFiles(e.target.files);e.currentTarget.value=''}}/></label></div>
 {attachments.length?<div className="case-attachment-list">{attachments.map(file=><button type="button" className="case-attachment-item" key={file.id} onClick={()=>void openAttachment(file)}><FileText size={18}/><span><b>{file.original_filename}</b><small>{file.mime_type?.includes('pdf')?'PDF':'Image'} · {new Intl.DateTimeFormat('en-GB').format(new Date(file.uploaded_at))}</small></span><ArrowLeft size={15}/></button>)}</div>:<div className="empty-state case-attachments-empty">There are no attachments for this application yet.</div>}</div>
 {error&&<div className="error-line">{error}</div>}{notice&&<div className="success-line">{notice}</div>}{busy&&<div className="loading-card">Uploading attachments...</div>}
 <div className="modal-actions">{canDelete&&<button type="button" className="case-delete-btn" onClick={()=>void deleteCase()} disabled={busy||deleting}>{deleting?'Deleting...':'Delete application'}<Trash2 size={16}/></button>}<button type="button" className="secondary-btn" onClick={onClose} disabled={deleting}>Close</button></div></section></div>,document.body)
}


type CompanyRecord={id:string;name:string;company_number:string;location:string;logo_path:string|null;created_at:string}
type CompanyDisplay=CompanyRecord & {logo_url:string|null}
type CompanyEmployee={id:string;company_id:string;full_name:string;employee_number:string|null;job_title:string|null;department:string|null;phone:string|null;email:string|null;date_of_birth:string|null;nationality:string|null;passport_number:string|null;passport_issue_date:string|null;passport_expiry_date:string|null;passport_path:string|null;profile_photo_path:string|null;created_at:string}
type EmployeeDisplay=CompanyEmployee & {passport_url:string|null;profile_photo_url:string|null}
type EmployeeAttachment={id:string;employee_id:string;file_name:string;file_path:string;mime_type:string|null;file_size:number|null;file_url:string|null;created_at:string}
type IndividualCustomer={id:string;full_name:string;job_title:string|null;department:string|null;phone:string|null;date_of_birth:string|null;nationality:string|null;passport_number:string|null;passport_issue_date:string|null;passport_expiry_date:string|null;passport_path:string|null;profile_photo_path:string|null;parent_customer_id:string|null;source_employee_id:string|null;created_at:string}
type IndividualCustomerDisplay=IndividualCustomer & {passport_url:string|null;profile_photo_url:string|null}

function TravelOperationsWorkspace({isEnglish,initialCustomer}:{isEnglish:boolean;initialCustomer?:{source:'visa'|'employee'|'individual';id:string}|null}){
 const [activeApp,setActiveApp]=useState<string|null>(null)
 const [customerSection,setCustomerSection]=useState<'companies'|'individuals'|null>(null)
 const [companies,setCompanies]=useState<CompanyDisplay[]>([])
 const [companySearch,setCompanySearch]=useState('')
 const [showCompanyForm,setShowCompanyForm]=useState(false)
 const [editingCompany,setEditingCompany]=useState<CompanyDisplay|null>(null)
 const [openedCompany,setOpenedCompany]=useState<CompanyDisplay|null>(null)
 const [companyName,setCompanyName]=useState('')
 const [companyNumber,setCompanyNumber]=useState('')
 const [companyLocation,setCompanyLocation]=useState('')
 const [companyLogo,setCompanyLogo]=useState<File|null>(null)
 const [companyLogoPreview,setCompanyLogoPreview]=useState('')
 const [companiesLoading,setCompaniesLoading]=useState(false)
 const [companySaving,setCompanySaving]=useState(false)
 const [companyError,setCompanyError]=useState('')
 const [companyNotice,setCompanyNotice]=useState('')
 const [pipedriveNotice,setPipedriveNotice]=useState('')
 const [pipedriveNoticeError,setPipedriveNoticeError]=useState(false)
 const [employees,setEmployees]=useState<EmployeeDisplay[]>([])
 const [employeesLoading,setEmployeesLoading]=useState(false)
 const [employeeFormOpen,setEmployeeFormOpen]=useState(false)
 const [individualCustomers,setIndividualCustomers]=useState<IndividualCustomerDisplay[]>([])
 const [individualCustomersLoading,setIndividualCustomersLoading]=useState(false)
 const [individualCustomerSearch,setIndividualCustomerSearch]=useState('')
 const [selectedIndividualCustomer,setSelectedIndividualCustomer]=useState<IndividualCustomerDisplay|null>(null)
 const [customerFormOpen,setCustomerFormOpen]=useState(false)
 const [editingIndividualCustomer,setEditingIndividualCustomer]=useState<IndividualCustomerDisplay|null>(null)
 const [customerFamilyParentId,setCustomerFamilyParentId]=useState<string|null>(null)
 const [customerProfileBusy,setCustomerProfileBusy]=useState(false)
 const [employeesSectionOpen,setEmployeesSectionOpen]=useState(false)
 const [editingEmployee,setEditingEmployee]=useState<EmployeeDisplay|null>(null)
 const [employeeDepartment,setEmployeeDepartment]=useState('')
 const [employeeBirth,setEmployeeBirth]=useState('')
 const [employeeNationality,setEmployeeNationality]=useState('')
 const [employeePassportNumber,setEmployeePassportNumber]=useState('')
 const [employeePassportIssue,setEmployeePassportIssue]=useState('')
 const [employeePassportExpiry,setEmployeePassportExpiry]=useState('')
 const [employeePassport,setEmployeePassport]=useState<File|null>(null)
 const [employeePassportPreview,setEmployeePassportPreview]=useState('')
 const [employeeProfilePhoto,setEmployeeProfilePhoto]=useState<File|null>(null)
 const [employeeProfilePhotoPreview,setEmployeeProfilePhotoPreview]=useState('')
 const [employeeAttachments,setEmployeeAttachments]=useState<EmployeeAttachment[]>([])
 const [newEmployeeAttachments,setNewEmployeeAttachments]=useState<File[]>([])
 const [attachmentsLoading,setAttachmentsLoading]=useState(false)
 const [employeeSaving,setEmployeeSaving]=useState(false)
 const [employeeOcrBusy,setEmployeeOcrBusy]=useState(false)
 const [employeeError,setEmployeeError]=useState('')
 const [employeeName,setEmployeeName]=useState('')
 const [employeeTitle,setEmployeeTitle]=useState('')
 const [employeePhone,setEmployeePhone]=useState('')
 const apps=[
  {id:'customers',title:'Customers - Organization',description:'Manage customers, companies, organizations, and contact details.',icon:<Building2 size={27}/>,code:'CUSTOMERS / ORGANIZATION'},
  {id:'flights',title:'Flights',description:'Manage trips, flight information, and bookings.',icon:<Plane size={27}/>,code:'FLIGHT OPERATIONS'},
  {id:'flight-search',title:'Flight Search',description:'Search flights and compare fares against the customer\'s budget.',icon:<Search size={27}/>,code:'FLIGHT SEARCH / SERPAPI'},
 ]
 const selected=apps.find(app=>app.id===activeApp)

 useEffect(()=>{if(initialCustomer){setActiveApp('customers');setCustomerSection('individuals');setIndividualCustomerSearch('');setSelectedIndividualCustomer(null);setOpenedCompany(null)}},[initialCustomer?.source,initialCustomer?.id])

 async function loadCompanies(){
  const client=supabase
  if(!client)return
  setCompaniesLoading(true);setCompanyError('')
  const {data,error}=await client.from('companies').select('id,name,company_number,location,logo_path,created_at').order('name')
  if(error){setCompanyError(error.message);setCompaniesLoading(false);return}
  const rows=(data??[]) as CompanyRecord[]
  const logoPaths=rows.flatMap(company=>company.logo_path?[company.logo_path]:[])
  const logoResult=logoPaths.length?await client.storage.from('company-logos').createSignedUrls(logoPaths,3600):{data:[]}
  const logoUrls=new Map((logoResult.data??[]).map(item=>[item.path,item.signedUrl]))
  const withLogos=rows.map(company=>({...company,logo_url:company.logo_path?logoUrls.get(company.logo_path)??null:null}))
  setCompanies(withLogos);setCompaniesLoading(false)
 }

 useEffect(()=>{
  if(customerSection==='companies')void loadCompanies()
 },[customerSection,initialCustomer?.source,initialCustomer?.id])

 useEffect(()=>{const client=supabase;if(customerSection!=='individuals'||!client)return;let alive=true;const load=async()=>{setIndividualCustomersLoading(individualCustomers.length===0);const {data,error}=await client.from('individual_customers').select('id,full_name,job_title,department,phone,date_of_birth,nationality,passport_number,passport_issue_date,passport_expiry_date,passport_path,profile_photo_path,parent_customer_id,source_employee_id,created_at').order('full_name');if(!alive)return;if(error){setEmployeeError(error.message);setIndividualCustomersLoading(false);return}const rows=(data??[]) as IndividualCustomer[];const paths=[...new Set(rows.flatMap(row=>[row.passport_path,row.profile_photo_path].filter((path):path is string=>Boolean(path))))];const signed=paths.length?await client.storage.from('employee-passports').createSignedUrls(paths,3600):{data:[]};const urls=new Map((signed.data??[]).map(item=>[item.path,item.signedUrl]));if(alive){const hydrated=rows.map(row=>({...row,passport_url:row.passport_path?urls.get(row.passport_path)??null:null,profile_photo_url:row.profile_photo_path?urls.get(row.profile_photo_path)??null:null}));setIndividualCustomers(hydrated);if(initialCustomer){const match=hydrated.find(row=>initialCustomer.source==='individual'?row.id===initialCustomer.id:row.source_employee_id===initialCustomer.id);if(match)setSelectedIndividualCustomer(match)}}setIndividualCustomersLoading(false)};void load();return()=>{alive=false}},[customerSection])

 useEffect(()=>{
  if(!companyLogo){setCompanyLogoPreview('');return}
  const url=URL.createObjectURL(companyLogo);setCompanyLogoPreview(url)
  return()=>URL.revokeObjectURL(url)
 },[companyLogo])

 useEffect(()=>{
  const client=supabase
  if(!openedCompany||!client)return
  let alive=true
  const load=async()=>{
   setEmployeesLoading(true);setEmployeeError('')
   const {data,error}=await client.from('company_employees').select('id,company_id,full_name,employee_number,job_title,department,phone,email,date_of_birth,nationality,passport_number,passport_issue_date,passport_expiry_date,passport_path,profile_photo_path,created_at').eq('company_id',openedCompany.id).order('full_name')
   if(!alive)return
   if(error)setEmployeeError(error.message)
   else {const rows=(data??[]) as CompanyEmployee[];const paths=[...new Set(rows.flatMap(row=>[row.passport_path,row.profile_photo_path].filter((path):path is string=>Boolean(path))))];const signed=paths.length?await client.storage.from('employee-passports').createSignedUrls(paths,3600):{data:[]};const urls=new Map((signed.data??[]).map(item=>[item.path,item.signedUrl]));if(alive)setEmployees(rows.map(row=>({...row,passport_url:row.passport_path?urls.get(row.passport_path)??null:null,profile_photo_url:row.profile_photo_path?urls.get(row.profile_photo_path)??null:null})))}
   setEmployeesLoading(false)
  }
  void load()
  return()=>{alive=false}
 },[openedCompany?.id])

 useEffect(()=>{if(!employeePassport){setEmployeePassportPreview('');return}const url=URL.createObjectURL(employeePassport);setEmployeePassportPreview(url);return()=>URL.revokeObjectURL(url)},[employeePassport])
 useEffect(()=>{if(!employeeProfilePhoto){setEmployeeProfilePhotoPreview('');return}const url=URL.createObjectURL(employeeProfilePhoto);setEmployeeProfilePhotoPreview(url);return()=>URL.revokeObjectURL(url)},[employeeProfilePhoto])

 useEffect(()=>{const client=supabase;if((!employeeFormOpen||!editingEmployee)&&(!customerFormOpen||!editingIndividualCustomer)||!client){if(!employeeFormOpen&&!customerFormOpen)setEmployeeAttachments([]);return}let alive=true;const load=async()=>{setAttachmentsLoading(true);const isCustomer=customerFormOpen;const table=isCustomer?'individual_customer_attachments':'company_employee_attachments';const id=isCustomer?editingIndividualCustomer?.id:editingEmployee?.id;const key=isCustomer?'customer_id':'employee_id';const columns=isCustomer?'id,customer_id,file_name,file_path,mime_type,file_size,created_at':'id,employee_id,file_name,file_path,mime_type,file_size,created_at';const {data,error}=await client.from(table).select(columns).eq(key,id).order('created_at');if(error){if(alive)setEmployeeError(error.message);setAttachmentsLoading(false);return}const rows=(data??[]) as Omit<EmployeeAttachment,'file_url'>[];const paths=rows.map(row=>row.file_path);const signed=paths.length?await client.storage.from('employee-passports').createSignedUrls(paths,3600):{data:[]};const urls=new Map((signed.data??[]).map(item=>[item.path,item.signedUrl]));if(alive){setEmployeeAttachments(rows.map(row=>({...row,file_url:urls.get(row.file_path)??null})));setAttachmentsLoading(false)}};void load();return()=>{alive=false}},[employeeFormOpen,editingEmployee?.id,customerFormOpen,editingIndividualCustomer?.id])

 function startCompanyForm(company:CompanyDisplay|null){
  setEditingCompany(company)
  setCompanyName(company?.name??'')
  setCompanyNumber(company?.company_number??'')
  setCompanyLocation(company?.location??'')
  setCompanyLogo(null)
  setCompanyError('')
  setCompanyNotice('')
  setShowCompanyForm(true)
 }

 async function saveCompany(e:FormEvent){
  e.preventDefault()
  const client=supabase
  if(!client||companySaving)return
  setCompanySaving(true);setCompanyError('');setCompanyNotice('')
  let uploadedPath:string|null=null
  try{
   let companyId=editingCompany?.id
   if(editingCompany){
    const updated=await client.from('companies').update({name:companyName.trim(),company_number:companyNumber.trim(),location:companyLocation.trim()}).eq('id',editingCompany.id)
    if(updated.error)throw updated.error
   }else{
    const created=await client.from('companies').insert({name:companyName.trim(),company_number:companyNumber.trim(),location:companyLocation.trim()}).select('id').single()
    if(created.error)throw created.error
    companyId=created.data.id
   }
   if(companyLogo&&companyId){
    const ext=companyLogo.name.split('.').pop()?.toLowerCase()||'png'
    uploadedPath=companyId+'/'+crypto.randomUUID()+'.'+ext
    const uploaded=await client.storage.from('company-logos').upload(uploadedPath,companyLogo,{contentType:companyLogo.type,upsert:false})
    if(uploaded.error)throw uploaded.error
    const logoUpdate=await client.from('companies').update({logo_path:uploadedPath}).eq('id',companyId)
    if(logoUpdate.error)throw logoUpdate.error
    if(editingCompany?.logo_path)await client.storage.from('company-logos').remove([editingCompany.logo_path])
   }
   if(!editingCompany&&companyId){
    try{
     const {data:pushData,error:pushError}=await client.functions.invoke('pipedrive-integration',{body:{action:'createOrganization',name:companyName.trim(),phone:companyNumber.trim(),address:companyLocation.trim()}})
     if(pushError)throw pushError
     if(pushData?.error)throw new Error(pushData.error)
     setPipedriveNoticeError(false)
     setPipedriveNotice(pushData?.skipped?(isEnglish?'Saved in Blue Line. Connect Pipedrive to enable automatic sync.':'Saved in Blue Line. Connect Pipedrive to enable automatic syncing.'):(isEnglish?'Company was also created in Pipedrive.':'The company was also added to Pipedrive.'))
    }catch(pushErr){
     const detail=pushErr instanceof Error?pushErr.message:(isEnglish?'Unknown Pipedrive error':'Unknown Pipedrive error')
     setPipedriveNoticeError(true)
     setPipedriveNotice(isEnglish?'Saved in Blue Line, but Pipedrive sync failed: '+detail:'Saved in Blue Line, but could not add to Pipedrive: '+detail)
    }
   }
   setShowCompanyForm(false);setEditingCompany(null);setCompanyLogo(null)
   setCompanyNotice(editingCompany?'Company details updated.':'Company added successfully.')
   await loadCompanies()
   if(companyId&&openedCompany?.id===companyId){
    const fresh=await client.from('companies').select('id,name,company_number,location,logo_path,created_at').eq('id',companyId).single()
    if(!fresh.error&&fresh.data){
     let logo_url:string|null=null
     if(fresh.data.logo_path){const signed=await client.storage.from('company-logos').createSignedUrl(fresh.data.logo_path,3600);logo_url=signed.data?.signedUrl??null}
     setOpenedCompany({...fresh.data,logo_url})
    }
   }
  }catch(err){
   if(uploadedPath)await client.storage.from('company-logos').remove([uploadedPath])
   setCompanyError(err instanceof Error?err.message:'Could not save company details')
  }finally{setCompanySaving(false)}
 }

 async function deleteCompany(company:CompanyDisplay){
  const client=supabase
  if(!client||companySaving)return
  const confirmed=await appConfirm('Delete company "'+company.name+'" and all employees registered under it? Their company passports, profile photos, attachments, and company logo will also be removed.')
  if(!confirmed)return
  setCompanySaving(true);setCompanyError('');setCompanyNotice('')
  try{
   const employeesResult=await client.from('company_employees').select('id,passport_path,profile_photo_path').eq('company_id',company.id)
   if(employeesResult.error)throw employeesResult.error
   const employeeRows=employeesResult.data??[]
   const employeeIds=employeeRows.map(row=>row.id)
   let attachmentPaths:string[]=[]
   if(employeeIds.length){
    const attachments=await client.from('company_employee_attachments').select('file_path').in('employee_id',employeeIds)
    if(attachments.error)throw attachments.error
    attachmentPaths=(attachments.data??[]).map(row=>row.file_path).filter(Boolean)
   }
   const employeePaths=employeeRows.flatMap(row=>[row.passport_path,row.profile_photo_path].filter((path):path is string=>Boolean(path)))
   const storagePaths=[...new Set([...employeePaths,...attachmentPaths].filter(Boolean))]
   const removedCompany=await client.from('companies').delete().eq('id',company.id).select('id').maybeSingle()
   if(removedCompany.error)throw removedCompany.error
   if(!removedCompany.data)throw new Error('Company was not deleted. Check your permissions.')
   setCompanies(current=>current.filter(item=>item.id!==company.id))
   if(openedCompany?.id===company.id){setOpenedCompany(null);setEmployees([])}
   const cleanupWarnings:string[]=[]
   if(employeeIds.length){
    const cleanup=await client.from('document_customers').delete().eq('source_type','company_employee').in('source_id',employeeIds)
    if(cleanup.error)cleanupWarnings.push('Document index cleanup failed: '+cleanup.error.message)
   }
   const storageResults=await Promise.all([
    storagePaths.length?client.storage.from('employee-passports').remove(storagePaths):Promise.resolve({error:null}),
    company.logo_path?client.storage.from('company-logos').remove([company.logo_path]):Promise.resolve({error:null})
   ])
   const storageError=storageResults.find(result=>result.error)?.error
   if(storageError)cleanupWarnings.push('Some stored files could not be removed: '+storageError.message)
   setCompanyNotice(cleanupWarnings.length?'Company deleted. '+cleanupWarnings.join(' · '):'Company and its employees were deleted successfully.')
  }catch(err){
   setCompanyError(err instanceof Error?err.message:'Could not delete company')
  }finally{setCompanySaving(false)}
 }

 async function cropPassportPortrait(file:File,bbox:any):Promise<File|null>{
  if(!file.type.startsWith('image/'))return null
  const values=[Number(bbox?.x),Number(bbox?.y),Number(bbox?.width),Number(bbox?.height)]
  if(values.some(value=>!Number.isFinite(value))||values[2]<=0||values[3]<=0)return null
  const [x,y,w,h]=values
  if(x<0||y<0||x+w>1000||y+h>1000)return null
  const sourceUrl=URL.createObjectURL(file)
  try{
   const image=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not decode passport image'));img.src=sourceUrl})
   const sx=x/1000*image.naturalWidth,sy=y/1000*image.naturalHeight,sw=w/1000*image.naturalWidth,sh=h/1000*image.naturalHeight
   const pad=Math.max(sw,sh)*0.08,left=Math.max(0,sx-pad),top=Math.max(0,sy-pad),right=Math.min(image.naturalWidth,sx+sw+pad),bottom=Math.min(image.naturalHeight,sy+sh+pad)
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(right-left));canvas.height=Math.max(1,Math.round(bottom-top))
   const context=canvas.getContext('2d');if(!context)return null
   context.drawImage(image,left,top,canvas.width,canvas.height,0,0,canvas.width,canvas.height)
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92))
   return blob?new File([blob],'employee-profile.jpg',{type:'image/jpeg'}):null
  }finally{URL.revokeObjectURL(sourceUrl)}
 }
 async function readEmployeePassport(file:File){
  const client=supabase
  if(!client)return
  const supported=['application/pdf','image/jpeg','image/png','image/webp']
  if(!supported.includes(file.type)){setEmployeeError(isEnglish?'Use a PDF, JPG, PNG or WEBP passport.':'Upload a passport as PDF, JPG, PNG, or WEBP.');return}
  if(file.size>4*1024*1024){setEmployeeError(isEnglish?'Gemini reading is limited to 4 MB. The passport can still be saved up to 10 MB.':'Gemini requires a file smaller than 4 MB. You can save the passport as an attachment up to 10 MB.');return}
  setEmployeeOcrBusy(true);setEmployeeError('')
  try{
   const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{const result=String(reader.result||'');resolve(result.slice(result.indexOf(',')+1))};reader.onerror=()=>reject(new Error(isEnglish?'Could not read the file':'Could not read the file'));reader.readAsDataURL(file)})
   const {data,error:invokeError}=await client.functions.invoke('passport-ocr',{body:{fileName:file.name,mimeType:file.type,base64}})
   if(invokeError){let detail=invokeError.message||'Gemini OCR failed';const context=(invokeError as {context?:unknown}).context;if(context instanceof Response){try{const body=await context.clone().json();if(body?.error)detail=String(body.error)}catch{}}throw new Error(detail)}
   if(data?.error)throw new Error(data.error)
   const extracted=data?.data
   if(!extracted)throw new Error(isEnglish?'No passport data was detected':'No passport details could be extracted')
   if(extracted.portrait_bbox&&file.type.startsWith('image/')){const portrait=await cropPassportPortrait(file,extracted.portrait_bbox);if(portrait)setEmployeeProfilePhoto(portrait)}
   const fullName=String(extracted.full_name||[extracted.first_name,extracted.last_name].filter(Boolean).join(' ')).trim()
   if(fullName)setEmployeeName(fullName)
   if(extracted.passport_number)setEmployeePassportNumber(String(extracted.passport_number))
   if(extracted.nationality)setEmployeeNationality(String(extracted.nationality))
   if(extracted.date_of_birth)setEmployeeBirth(String(extracted.date_of_birth))
   if(extracted.issue_date)setEmployeePassportIssue(String(extracted.issue_date))
   if(extracted.expiry_date)setEmployeePassportExpiry(String(extracted.expiry_date))
  }catch(error){setEmployeeError((error instanceof Error?error.message:'Gemini OCR failed')+(isEnglish?' — You can enter the details manually.':' — You can enter the details manually.'))}
  finally{setEmployeeOcrBusy(false)}
 }
 function startEmployeeForm(employee:EmployeeDisplay|null){setEditingEmployee(employee);setEmployeeName(employee?.full_name??'');setEmployeeTitle(employee?.job_title??'');setEmployeeDepartment(employee?.department??'');setEmployeePhone(employee?.phone??'');setEmployeeBirth(employee?.date_of_birth??'');setEmployeeNationality(employee?.nationality??'');setEmployeePassportNumber(employee?.passport_number??'');setEmployeePassportIssue(employee?.passport_issue_date??'');setEmployeePassportExpiry(employee?.passport_expiry_date??'');setEmployeePassport(null);setEmployeeProfilePhoto(null);setNewEmployeeAttachments([]);setEmployeeAttachments([]);setEmployeeError('');setEmployeeFormOpen(true)}
 async function addEmployee(e:FormEvent){
  e.preventDefault();const client=supabase;if(!client||!openedCompany||employeeSaving||employeeOcrBusy)return
  if(!employeeName.trim()){setEmployeeError(isEnglish?'Read a passport or enter the employee name.':'Scan the passport or enter the employee\'s name.');return}
  setEmployeeSaving(true);setEmployeeError('')
  const uploadedPaths:string[]=[]
  try{
   const payload={full_name:employeeName.trim(),job_title:employeeTitle.trim()||null,department:employeeDepartment.trim()||null,phone:employeePhone.trim()||null,date_of_birth:employeeBirth||null,nationality:employeeNationality.trim()||null,passport_number:employeePassportNumber.trim()||null,passport_issue_date:employeePassportIssue||null,passport_expiry_date:employeePassportExpiry||null}
   let employeeId=editingEmployee?.id
   if(editingEmployee){const updated=await client.from('company_employees').update(payload).eq('id',editingEmployee.id);if(updated.error)throw updated.error}
   else{const created=await client.from('company_employees').insert({...payload,company_id:openedCompany.id}).select('id').single();if(created.error)throw created.error;employeeId=created.data.id}
   if(!employeeId)throw new Error('Employee record was not created')
   const uploadTasks:Promise<void>[]=[]
   let nextPassportPath:string|null=null
   let nextProfilePhotoPath:string|null=null
   if(employeeProfilePhoto){const ext=employeeProfilePhoto.type==='image/png'?'png':'jpg';nextProfilePhotoPath=openedCompany.id+'/'+employeeId+'/profile/'+crypto.randomUUID()+'.'+ext;const path=nextProfilePhotoPath;uploadTasks.push((async()=>{const result=await client.storage.from('employee-passports').upload(path,employeeProfilePhoto,{contentType:employeeProfilePhoto.type,upsert:false});if(result.error)throw result.error;uploadedPaths.push(path)})())}
   if(employeePassport){
    const ext=employeePassport.name.split('.').pop()?.toLowerCase()||(employeePassport.type==='application/pdf'?'pdf':'jpg')
    nextPassportPath=openedCompany.id+'/'+employeeId+'/'+crypto.randomUUID()+'.'+ext
    const path=nextPassportPath
    uploadTasks.push((async()=>{const result=await client.storage.from('employee-passports').upload(path,employeePassport,{contentType:employeePassport.type,upsert:false});if(result.error)throw result.error;uploadedPaths.push(path)})())
   }
   const attachmentRows=newEmployeeAttachments.map(file=>{const ext=file.name.split('.').pop()?.toLowerCase()||'bin';return {file,path:openedCompany.id+'/'+employeeId+'/attachments/'+crypto.randomUUID()+'.'+ext}})
   for(const item of attachmentRows)uploadTasks.push((async()=>{const result=await client.storage.from('employee-passports').upload(item.path,item.file,{contentType:item.file.type||'application/octet-stream',upsert:false});if(result.error)throw result.error;uploadedPaths.push(item.path)})())
   const uploadResults=await Promise.allSettled(uploadTasks)
   const failedUpload=uploadResults.find(result=>result.status==='rejected')
   if(failedUpload?.status==='rejected')throw failedUpload.reason
   const dbTasks:Promise<void>[]=[]
   if(nextPassportPath)dbTasks.push((async()=>{const saved=await client.from('company_employees').update({passport_path:nextPassportPath}).eq('id',employeeId);if(saved.error)throw saved.error})())
   if(nextProfilePhotoPath)dbTasks.push((async()=>{const saved=await client.from('company_employees').update({profile_photo_path:nextProfilePhotoPath}).eq('id',employeeId);if(saved.error)throw saved.error})())
   if(attachmentRows.length)dbTasks.push((async()=>{const saved=await client.from('company_employee_attachments').insert(attachmentRows.map(({file,path})=>({employee_id:employeeId,file_name:file.name,file_path:path,mime_type:file.type||null,file_size:file.size})));if(saved.error)throw saved.error})())
   await Promise.all(dbTasks)
   if(nextPassportPath&&editingEmployee?.passport_path)void client.storage.from('employee-passports').remove([editingEmployee.passport_path])
   if(nextProfilePhotoPath&&editingEmployee?.profile_photo_path)void client.storage.from('employee-passports').remove([editingEmployee.profile_photo_path])
   const [passportSigned,photoSigned]=await Promise.all([nextPassportPath?client.storage.from('employee-passports').createSignedUrl(nextPassportPath,3600):Promise.resolve({data:null}),nextProfilePhotoPath?client.storage.from('employee-passports').createSignedUrl(nextProfilePhotoPath,3600):Promise.resolve({data:null})])
   const passportUrl=passportSigned.data?.signedUrl??editingEmployee?.passport_url??null
   const profilePhotoUrl=photoSigned.data?.signedUrl??employeeProfilePhotoPreview??editingEmployee?.profile_photo_url??null
   const savedEmployee:EmployeeDisplay={...(editingEmployee??{} as EmployeeDisplay),id:employeeId,company_id:openedCompany.id,...payload,employee_number:editingEmployee?.employee_number??null,email:editingEmployee?.email??null,passport_path:nextPassportPath??editingEmployee?.passport_path??null,profile_photo_path:nextProfilePhotoPath??editingEmployee?.profile_photo_path??null,created_at:editingEmployee?.created_at??new Date().toISOString(),passport_url:passportUrl,profile_photo_url:profilePhotoUrl}
   setEmployees(current=>[...current.filter(item=>item.id!==employeeId),savedEmployee].sort((a,b)=>a.full_name.localeCompare(b.full_name)))
   setEmployeeFormOpen(false);setEditingEmployee(null);setEmployeePassport(null);setEmployeeProfilePhoto(null);setNewEmployeeAttachments([]);setEmployeeAttachments([])
  }catch(err){
   if(uploadedPaths.length)await client.storage.from('employee-passports').remove(uploadedPaths)
   setEmployeeError(err instanceof Error?err.message:(isEnglish?'Could not save employee':'Could not save employee details'))
  }finally{setEmployeeSaving(false)}
 }
 async function deleteEmployee(employee:CompanyEmployee){
  const client=supabase
  if(!client||!(await appConfirm(isEnglish?'Delete employee '+employee.full_name+'?':'Delete employee '+employee.full_name+'?')))return
  const result=await client.from('company_employees').delete().eq('id',employee.id)
  if(result.error){setEmployeeError(result.error.message);return}
  const paths=[employee.passport_path,employee.profile_photo_path].filter((path):path is string=>!!path);if(paths.length)await client.storage.from('employee-passports').remove(paths)
  setEmployees(current=>current.filter(item=>item.id!==employee.id))
 }


 function startIndividualCustomerForm(customer:IndividualCustomerDisplay|null,parentId:string|null=null){
  setEditingIndividualCustomer(customer);setCustomerFamilyParentId(parentId??customer?.parent_customer_id??null)
  setEmployeeName(customer?.full_name??'');setEmployeeTitle(customer?.job_title??'');setEmployeeDepartment(customer?.department??'');setEmployeePhone(customer?.phone??'');setEmployeeBirth(customer?.date_of_birth??'');setEmployeeNationality(customer?.nationality??'');setEmployeePassportNumber(customer?.passport_number??'');setEmployeePassportIssue(customer?.passport_issue_date??'');setEmployeePassportExpiry(customer?.passport_expiry_date??'')
  setEmployeePassport(null);setEmployeeProfilePhoto(null);setNewEmployeeAttachments([]);setEmployeeAttachments([]);setEmployeeError('');setCustomerFormOpen(true)
 }
 async function saveIndividualCustomer(e:FormEvent){
  e.preventDefault();const client=supabase;if(!client||employeeSaving||employeeOcrBusy)return
  if(!employeeName.trim()){setEmployeeError(isEnglish?'Enter the customer name.':'Enter the customer\'s name.');return}
  setEmployeeSaving(true);setEmployeeError('');const uploaded:string[]=[]
  try{
   const payload={full_name:employeeName.trim(),job_title:employeeTitle.trim()||null,department:employeeDepartment.trim()||null,phone:employeePhone.trim()||null,date_of_birth:employeeBirth||null,nationality:employeeNationality.trim()||null,passport_number:employeePassportNumber.trim()||null,passport_issue_date:employeePassportIssue||null,passport_expiry_date:employeePassportExpiry||null,parent_customer_id:customerFamilyParentId}
   let id=editingIndividualCustomer?.id
   if(editingIndividualCustomer){const result=await client.from('individual_customers').update(payload).eq('id',editingIndividualCustomer.id);if(result.error)throw result.error}
   else{const result=await client.from('individual_customers').insert({...payload,created_by:(await client.auth.getUser()).data.user?.id??null}).select('id').single();if(result.error)throw result.error;id=result.data.id}
   if(!id)throw new Error('Customer record was not created')
   let passportPath:string|null=null,photoPath:string|null=null
   const tasks:Promise<void>[]=[]
   if(employeePassport){const ext=employeePassport.name.split('.').pop()?.toLowerCase()||'jpg';passportPath='individuals/'+id+'/passport/'+crypto.randomUUID()+'.'+ext;const path=passportPath;tasks.push((async()=>{const r=await client.storage.from('employee-passports').upload(path,employeePassport,{contentType:employeePassport.type,upsert:false});if(r.error)throw r.error;uploaded.push(path)})())}
   if(employeeProfilePhoto){photoPath='individuals/'+id+'/profile/'+crypto.randomUUID()+'.jpg';const path=photoPath;tasks.push((async()=>{const r=await client.storage.from('employee-passports').upload(path,employeeProfilePhoto,{contentType:employeeProfilePhoto.type,upsert:false});if(r.error)throw r.error;uploaded.push(path)})())}
   const attachments=newEmployeeAttachments.map(file=>({file,path:'individuals/'+id+'/attachments/'+crypto.randomUUID()+'.'+(file.name.split('.').pop()?.toLowerCase()||'bin')}))
   for(const item of attachments)tasks.push((async()=>{const r=await client.storage.from('employee-passports').upload(item.path,item.file,{contentType:item.file.type||'application/octet-stream',upsert:false});if(r.error)throw r.error;uploaded.push(item.path)})())
   const results=await Promise.allSettled(tasks);const failed=results.find(x=>x.status==='rejected');if(failed?.status==='rejected')throw failed.reason
   const updates:PromiseLike<{error:{message:string}|null}>[]=[]
   const filePathUpdates:{passport_path?:string;profile_photo_path?:string}={}
   if(passportPath)filePathUpdates.passport_path=passportPath
   if(photoPath)filePathUpdates.profile_photo_path=photoPath
   if(Object.keys(filePathUpdates).length)updates.push(client.from('individual_customers').update(filePathUpdates).eq('id',id))
   if(attachments.length)updates.push(client.from('individual_customer_attachments').insert(attachments.map(x=>({customer_id:id,file_name:x.file.name,file_path:x.path,mime_type:x.file.type||null,file_size:x.file.size}))))
   const updateResults=await Promise.all(updates)
   const updateFailure=updateResults.find(result=>(result as {error?:unknown}).error)
   if(updateFailure)throw (updateFailure as {error:Error}).error
   if(passportPath&&editingIndividualCustomer?.passport_path)void client.storage.from('employee-passports').remove([editingIndividualCustomer.passport_path])
   if(photoPath&&editingIndividualCustomer?.profile_photo_path)void client.storage.from('employee-passports').remove([editingIndividualCustomer.profile_photo_path])
   const [p,ph]=await Promise.all([passportPath?client.storage.from('employee-passports').createSignedUrl(passportPath,3600):Promise.resolve({data:null}),photoPath?client.storage.from('employee-passports').createSignedUrl(photoPath,3600):Promise.resolve({data:null})])
   if(!editingIndividualCustomer){
    try{
     const {data:pushData,error:pushError}=await client.functions.invoke('pipedrive-integration',{body:{action:'createPerson',name:payload.full_name,phone:payload.phone,email:null,dateOfBirth:payload.date_of_birth,passportExpiryDate:payload.passport_expiry_date}})
     if(pushError)throw pushError
     if(pushData?.error)throw new Error(pushData.error)
     setPipedriveNoticeError(false)
     setPipedriveNotice(pushData?.skipped?(isEnglish?'Saved in Blue Line. Connect Pipedrive to enable automatic sync.':'Saved in Blue Line. Connect Pipedrive to enable automatic syncing.'):(isEnglish?'Customer was also created in Pipedrive.':'The customer was also added to Pipedrive.'))
    }catch(pushErr){
     const detail=pushErr instanceof Error?pushErr.message:(isEnglish?'Unknown Pipedrive error':'Unknown Pipedrive error')
     setPipedriveNoticeError(true)
     setPipedriveNotice(isEnglish?'Saved in Blue Line, but Pipedrive sync failed: '+detail:'Saved in Blue Line, but could not add to Pipedrive: '+detail)
    }
   }
   const saved:IndividualCustomerDisplay={...(editingIndividualCustomer??{} as IndividualCustomerDisplay),id,...payload,passport_path:passportPath??editingIndividualCustomer?.passport_path??null,profile_photo_path:photoPath??editingIndividualCustomer?.profile_photo_path??null,source_employee_id:editingIndividualCustomer?.source_employee_id??null,created_at:editingIndividualCustomer?.created_at??new Date().toISOString(),passport_url:p.data?.signedUrl??editingIndividualCustomer?.passport_url??null,profile_photo_url:ph.data?.signedUrl??(employeeProfilePhotoPreview||editingIndividualCustomer?.profile_photo_url||null)}
   setIndividualCustomers(current=>[...current.filter(x=>x.id!==id),saved].sort((a,b)=>a.full_name.localeCompare(b.full_name)))
   if(selectedIndividualCustomer?.id===id)setSelectedIndividualCustomer(saved)
   setCustomerFormOpen(false);setEditingIndividualCustomer(null);setEmployeePassport(null);setEmployeeProfilePhoto(null);setNewEmployeeAttachments([]);setEmployeeAttachments([])
  }catch(err){if(uploaded.length)await client.storage.from('employee-passports').remove(uploaded);setEmployeeError(err instanceof Error?err.message:(isEnglish?'Could not save customer':'Could not save customer'))}
  finally{setEmployeeSaving(false)}
 }
 async function deleteIndividualCustomer(customer:IndividualCustomerDisplay){
  const client=supabase;if(!client||!(await appConfirm(isEnglish?'Delete this customer profile?':'Delete this customer profile?')))return
  const {data:files}=await client.from('individual_customer_attachments').select('file_path').eq('customer_id',customer.id)
  const removed=await client.from('individual_customers').delete().eq('id',customer.id);if(removed.error){setEmployeeError(removed.error.message);return}
  const paths=[customer.passport_path,customer.profile_photo_path,...(files??[]).map((x:any)=>x.file_path)].filter((x):x is string=>!!x);if(paths.length)await client.storage.from('employee-passports').remove(paths)
  setIndividualCustomers(current=>current.filter(x=>x.id!==customer.id).map(x=>x.parent_customer_id===customer.id?{...x,parent_customer_id:null}:x));if(selectedIndividualCustomer?.id===customer.id)setSelectedIndividualCustomer(null)
 }
 async function createCustomerFromEmployee(employee:EmployeeDisplay){
  const client=supabase;if(!client||customerProfileBusy)return;setCustomerProfileBusy(true);setEmployeeError('')
  try{
   const existing=await client.from('individual_customers').select('*').eq('source_employee_id',employee.id).maybeSingle();if(existing.error)throw existing.error
   let customer=existing.data as IndividualCustomer|null
   if(!customer){
    const created=await client.from('individual_customers').insert({full_name:employee.full_name,job_title:employee.job_title,department:employee.department,phone:employee.phone,date_of_birth:employee.date_of_birth,nationality:employee.nationality,passport_number:employee.passport_number,passport_issue_date:employee.passport_issue_date,passport_expiry_date:employee.passport_expiry_date,source_employee_id:employee.id,created_by:(await client.auth.getUser()).data.user?.id??null}).select('*').single()
    if(created.error)throw created.error;customer=created.data as IndividualCustomer
    const copyFile=async(path:string|null,folder:string)=>{if(!path)return null;const ext=path.split('.').pop()||'bin';const target='individuals/'+customer!.id+'/'+folder+'/'+crypto.randomUUID()+'.'+ext;const dl=await client.storage.from('employee-passports').download(path);if(dl.error)throw dl.error;const up=await client.storage.from('employee-passports').upload(target,dl.data,{upsert:false});if(up.error)throw up.error;return target}
    const [passportPath,photoPath]=await Promise.all([copyFile(employee.passport_path,'passport'),copyFile(employee.profile_photo_path,'profile')])
    const update=await client.from('individual_customers').update({passport_path:passportPath,profile_photo_path:photoPath}).eq('id',customer.id);if(update.error)throw update.error
    const {data:employeeFiles}=await client.from('company_employee_attachments').select('*').eq('employee_id',employee.id)
    if(employeeFiles?.length){const cloned=await Promise.all(employeeFiles.map(async f=>{const path=await copyFile(f.file_path,'attachments');return {customer_id:customer!.id,file_name:f.file_name,file_path:path!,mime_type:f.mime_type,file_size:f.file_size}}));const saved=await client.from('individual_customer_attachments').insert(cloned);if(saved.error)throw saved.error}
    try{
     const {data:pushData,error:pushError}=await client.functions.invoke('pipedrive-integration',{body:{action:'createPerson',name:employee.full_name,phone:employee.phone,email:null,dateOfBirth:customer.date_of_birth,passportExpiryDate:customer.passport_expiry_date}})
     if(pushError)throw pushError
     if(pushData?.error)throw new Error(pushData.error)
     setPipedriveNoticeError(false)
     setPipedriveNotice(pushData?.skipped?(isEnglish?'Customer profile created. Connect Pipedrive to enable automatic sync.':'Customer profile created. Connect Pipedrive to enable automatic syncing.'):(isEnglish?'Customer profile was also created in Pipedrive.':'The customer profile was also added to Pipedrive.'))
    }catch(pushErr){
     const detail=pushErr instanceof Error?pushErr.message:(isEnglish?'Unknown Pipedrive error':'Unknown Pipedrive error')
     setPipedriveNoticeError(true)
     setPipedriveNotice(isEnglish?'Customer profile created, but Pipedrive sync failed: '+detail:'Customer profile created, but could not add it to Pipedrive: '+detail)
    }
   }
   const refreshed=await client.from('individual_customers').select('*').eq('id',customer.id).single();if(refreshed.error)throw refreshed.error
   const row=refreshed.data as IndividualCustomer
   const [p,ph]=await Promise.all([row.passport_path?client.storage.from('employee-passports').createSignedUrl(row.passport_path,3600):Promise.resolve({data:null}),row.profile_photo_path?client.storage.from('employee-passports').createSignedUrl(row.profile_photo_path,3600):Promise.resolve({data:null})])
   const display={...row,passport_url:p.data?.signedUrl??null,profile_photo_url:ph.data?.signedUrl??null}
   setIndividualCustomers(current=>[...current.filter(x=>x.id!==row.id),display].sort((a,b)=>a.full_name.localeCompare(b.full_name)))
   setSelectedIndividualCustomer(display);setCustomerSection('individuals');setOpenedCompany(null);setEmployeeFormOpen(false);setEmployeesSectionOpen(false)
  }catch(err){setEmployeeError(err instanceof Error?err.message:(isEnglish?'Could not create customer profile':'Could not create customer profile'))}
  finally{setCustomerProfileBusy(false)}
 }

 const filteredCompanies=companies.filter(company=>[company.name,company.company_number,company.location].some(value=>value.toLocaleLowerCase().includes(companySearch.trim().toLocaleLowerCase())))

 if(selected?.id==='flights')return <FlightDesk isEnglish={isEnglish} onBack={()=>setActiveApp(null)}/>
 if(selected?.id==='flight-search')return <FlightSearch isEnglish={isEnglish} onBack={()=>setActiveApp(null)}/>
 if(selected?.id==='customers')return <section className="panel" style={{minHeight:360,padding:32}}>
  <button type="button" className="secondary-btn" onClick={()=>{setActiveApp(null);setCustomerSection(null);setOpenedCompany(null)}}><ArrowLeft size={16}/> Back to Travel Operations</button>
  <div className="panel-head" style={{alignItems:'flex-start',marginTop:28}}>
   <div><span className="eyebrow">CUSTOMERS / ORGANIZATION</span><h2 style={{fontSize:28,marginTop:10}}>Customers - Organization</h2><p style={{marginTop:8}}>Manage companies and independent customers.</p></div>
   <div className="metric-icon tone-blue"><Building2 size={27}/></div>
  </div>
  <CustomerGlobalSearch isEnglish={isEnglish}/>
  {customerSection ? <div className="panel" style={{marginTop:28,padding:24,minHeight:180}}>
   {openedCompany ? <>
    <button type="button" className="secondary-btn" onClick={()=>{setOpenedCompany(null);setEmployees([]);setEmployeeFormOpen(false);setEmployeesSectionOpen(false);setEmployeeError('')}}><ArrowLeft size={15}/> Back to companies</button>
    <div style={{display:'flex',alignItems:'center',gap:22,flexWrap:'wrap',marginTop:26,padding:'24px 8px',borderBottom:'1px solid var(--border)'}}>
     <div style={{width:112,height:112,borderRadius:18,background:'#fff',border:'1px solid var(--border)',display:'grid',placeItems:'center',padding:12,flexShrink:0}}>
      {openedCompany.logo_url?<img src={openedCompany.logo_url} alt={'Logo '+openedCompany.name} style={{width:'100%',height:'100%',objectFit:'contain'}}/>:<Building2 size={48} color="var(--muted)"/>}
     </div>
     <div style={{flex:1,minWidth:220}}><span className="eyebrow">{isEnglish?'COMPANY PROFILE':'Company profile'}</span><h2 style={{fontSize:26,margin:'8px 0'}}>{openedCompany.name}</h2><p style={{color:'var(--muted)',margin:0}}>{isEnglish?'Company number: ':'Company number: '}{openedCompany.company_number} · {openedCompany.location}</p></div>
     <button type="button" className="secondary-btn" onClick={()=>startCompanyForm(openedCompany)}><Settings2 size={16}/> {isEnglish?'Edit company details':'Edit company details'}</button>
    </div>
    <button type="button" className="employee-section-card" onClick={()=>setEmployeesSectionOpen(true)}>
     <div className="employee-section-icon"><Users size={28}/></div><div className="employee-section-copy"><span className="eyebrow">{isEnglish?'COMPANY DIRECTORY':'Company directory'}</span><h3>{isEnglish?'Employees':'Employees'}</h3><p>{isEnglish?'Manage employee profiles, contact details and passport documents.':'Manage employee profiles, contact details, and passport documents.'}</p></div><div className="employee-section-count">{employees.length}</div><span className="employee-section-open">{isEnglish?'Open section':'Open section'} <ArrowLeft size={16}/></span>
    </button>
    {employeesSectionOpen&&<div className="employee-section-content">
     <div className="panel-head" style={{marginTop:24,alignItems:'center',gap:12,flexWrap:'wrap'}}><div><h3 style={{fontSize:22}}>{isEnglish?'Employees':'Employees'}</h3><p style={{color:'var(--muted)',marginTop:6}}>{isEnglish?'Employee profiles registered under this company.':'Profiles registered under this company.'}</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" className="secondary-btn" onClick={()=>setEmployeesSectionOpen(false)}>{isEnglish?'Back':'Back'}</button><button type="button" className="primary-btn" onClick={()=>startEmployeeForm(null)}><Plus size={16}/>{isEnglish?'Add employee':'Add employee'}</button></div></div>
    {employeeError&&<div className="error-line" style={{marginTop:14}}>{employeeError}</div>}
    {employeesLoading?<div className="loading-card" style={{marginTop:18}}>{isEnglish?'Loading employees...':'Loading employees...'}</div>:employees.length?<div className="employee-directory-grid" style={{marginTop:18}}>
     {employees.map(employee=><article key={employee.id} className="employee-directory-card"><div className="employee-card-top"><div className="employee-avatar">{employee.profile_photo_url?<img src={employee.profile_photo_url} alt={employee.full_name}/>:employee.full_name.trim().charAt(0).toUpperCase()}</div><div className="employee-card-identity"><h3 className="employee-directory-name">{employee.full_name}</h3><span className="employee-directory-role">{employee.job_title||(isEnglish?'Job title not specified':'No job title specified')}</span></div></div><div className="employee-card-details"><div><span>{isEnglish?'Department':'Department'}</span><b>{employee.department||'—'}</b></div><div><span>{isEnglish?'Phone':'Phone number'}</span><b dir="ltr">{employee.phone||'—'}</b></div><div><span>{isEnglish?'Passport':'Passport'}</span><b dir="ltr">{employee.passport_number||'—'}</b></div></div><div className="employee-directory-actions"><button type="button" className="secondary-btn" onClick={()=>startEmployeeForm(employee)}><Settings2 size={15}/>{isEnglish?'Edit':'Edit'}</button><button type="button" className="primary-btn" onClick={()=>startEmployeeForm(employee)}>{isEnglish?'Open profile':'Open profile'} <ArrowLeft size={15}/></button><button type="button" className="icon-btn" title={isEnglish?'Delete employee':'Delete employee'} onClick={()=>void deleteEmployee(employee)}><Trash2 size={15}/></button></div></article>)}
    </div>:<div className="empty-state" style={{marginTop:18,padding:28}}><Users size={28}/><b>{isEnglish?'No employees registered':'No employees registered'}</b><span>{isEnglish?'Open the Employees section to add the first employee.':'Go to the Employees section to add the first employee.'}</span></div>}
    {employeeFormOpen&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!employeeSaving)setEmployeeFormOpen(false)}}><form className="modal-card employee-profile-modal" onSubmit={addEmployee} style={{maxWidth:1100}}>
     <div className="modal-head"><div><span className="eyebrow">{isEnglish?'EMPLOYEE PROFILE':'Employee Profile'}</span><h2>{editingEmployee?(isEnglish?'Edit employee':'Edit employee details'):(isEnglish?'Add employee':'Add employee')}</h2><p>{isEnglish?'Employee record for ':'Employee profile at '}{openedCompany.name}</p></div><button type="button" className="icon-btn" onClick={()=>setEmployeeFormOpen(false)} disabled={employeeSaving||employeeOcrBusy}><X/></button></div>
     <div className="employee-profile-layout" dir="ltr">
      <aside className="employee-passport-column" dir={isEnglish?'ltr':'rtl'}>
       <div className="employee-document-heading"><b>{isEnglish?'Passport':'Passport'}</b><span>{isEnglish?'Main identification document':'Primary identity document'}</span></div>
       <div className="employee-passport-preview employee-passport-preview-large">
        {(employeePassport?.type==='application/pdf'||(!employeePassport&&editingEmployee?.passport_url?.toLowerCase().includes('.pdf')))?(employeePassportPreview?<iframe title={isEnglish?'Passport preview':'Passport preview'} src={employeePassportPreview}/>:editingEmployee?.passport_url?<iframe title={isEnglish?'Passport preview':'Passport preview'} src={editingEmployee.passport_url}/>:<div className="employee-document-empty"><FileText size={34}/><span>{isEnglish?'No passport uploaded':'No passport attached'}</span></div>):(employeePassportPreview||editingEmployee?.passport_url)?<img src={employeePassportPreview||editingEmployee?.passport_url||''} alt={isEnglish?'Passport preview':'Passport preview'}/>:<div className="employee-document-empty"><FileImage size={34}/><span>{isEnglish?'Passport preview will appear here':'The passport preview will appear here'}</span></div>}
       </div>
       <label className="employee-file-picker"><Upload size={16}/>{isEnglish?'Upload / Replace passport':'Upload / replace passport'}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const file=e.target.files?.[0]??null;e.currentTarget.value='';if(!file)return;if(file.size>10*1024*1024){setEmployeeError(isEnglish?'File must not exceed 10 MB':'File size must not exceed 10 MB');return}setEmployeeError('');setEmployeePassport(file);void readEmployeePassport(file)}} disabled={employeeSaving||employeeOcrBusy}/></label>
       <small className="employee-file-hint">{isEnglish?'PDF, JPG, PNG or WEBP · Max 10 MB':'PDF, JPG, PNG, or WEBP · 10 MB maximum'}</small>{employeeOcrBusy&&<small className="employee-ocr-status">{isEnglish?'Gemini is reading the passport...':'Gemini is reading the passport...'}</small>}
      </aside>
      <div className="employee-profile-fields" dir={isEnglish?'ltr':'rtl'}>
       <section className="employee-photo-editor"><div className="employee-photo-editor-preview">{employeeProfilePhotoPreview||editingEmployee?.profile_photo_url?<img src={employeeProfilePhotoPreview||editingEmployee?.profile_photo_url||''} alt={isEnglish?'Employee profile photo':'Employee photo'}/>:<Users size={30}/>}</div><div><b>{isEnglish?'Employee profile photo':'Employee profile photo'}</b><span>{isEnglish?'Automatically cropped from the passport photo when available.':'Automatically extracted from the passport image when available.'}</span><label className="employee-photo-upload">{isEnglish?'Upload / Replace photo':'Upload / replace photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0]??null;e.currentTarget.value='';if(!file)return;if(file.size>5*1024*1024){setEmployeeError(isEnglish?'Profile photo must not exceed 5 MB':'Employee photo must not exceed 5 MB');return}setEmployeeProfilePhoto(file)}} disabled={employeeSaving||employeeOcrBusy}/></label></div></section>
       <div className="employee-form-grid">
        <label>{isEnglish?'Full name':'Full name'}<input dir="auto" value={employeeName} onChange={e=>setEmployeeName(e.target.value)} required maxLength={160}/></label>
        <label>{isEnglish?'Job title':'Job title'}<input dir="auto" value={employeeTitle} onChange={e=>setEmployeeTitle(e.target.value)} maxLength={120}/></label>
        <label>{isEnglish?'Department':'Department'}<input dir="auto" value={employeeDepartment} onChange={e=>setEmployeeDepartment(e.target.value)} maxLength={120}/></label>
        <label>{isEnglish?'Phone number':'Phone number'}<input dir="ltr" value={employeePhone} onChange={e=>setEmployeePhone(e.target.value)} maxLength={50}/></label>
        <label>{isEnglish?'Date of birth':'Date of birth'}<input dir="ltr" type="date" value={employeeBirth} onChange={e=>setEmployeeBirth(e.target.value)}/></label>
        <label>{isEnglish?'Nationality':'Nationality'}<input dir="auto" value={employeeNationality} onChange={e=>setEmployeeNationality(e.target.value)} maxLength={100}/></label>
        <label>{isEnglish?'Passport number':'Passport number'}<input dir="ltr" value={employeePassportNumber} onChange={e=>setEmployeePassportNumber(e.target.value)} maxLength={80}/></label>
        <label>{isEnglish?'Passport issue date':'Passport issue date'}<input dir="ltr" type="date" value={employeePassportIssue} onChange={e=>setEmployeePassportIssue(e.target.value)}/></label>
        <label>{isEnglish?'Passport expiry date':'Passport expiry date'}<input dir="ltr" type="date" value={employeePassportExpiry} onChange={e=>setEmployeePassportExpiry(e.target.value)}/></label>
       </div>
       <section className="employee-attachments-section">
        <div className="employee-attachments-heading"><div><b>{isEnglish?'Additional attachments':'Additional attachments'}</b><span>{isEnglish?'Upload contracts, certificates, ID cards and other documents.':'Attach contracts, certificates, IDs, and any other documents.'}</span></div><label className="employee-attachment-add"><Plus size={15}/>{isEnglish?'Add files':'Add attachments'}<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx" onChange={e=>{const files=Array.from(e.target.files??[]);const oversized=files.find(file=>file.size>15*1024*1024);if(oversized){setEmployeeError(isEnglish?'Each attachment must be 15 MB or less':'Each attachment must not exceed 15 MB');e.currentTarget.value='';return}setEmployeeError('');setNewEmployeeAttachments(current=>[...current,...files]);e.currentTarget.value=''}} disabled={employeeSaving}/></label></div>
        {attachmentsLoading?<p className="employee-file-hint">{isEnglish?'Loading attachments...':'Loading attachments...'}</p>:null}
        {(employeeAttachments.length>0||newEmployeeAttachments.length>0)?<div className="employee-attachments-list">
         {employeeAttachments.map(file=><div className="employee-attachment-item" key={file.id}><FileText size={19}/><div className="employee-attachment-info"><b>{file.file_name}</b><small>{file.file_size?Math.max(1,Math.round(file.file_size/1024))+' KB':''}</small></div>{file.file_url&&<a href={file.file_url} target="_blank" rel="noreferrer" className="employee-attachment-open">{isEnglish?'Preview':'Preview'} <ExternalLink size={14}/></a>}<button type="button" className="icon-btn" title={isEnglish?'Remove attachment':'Delete attachment'} onClick={async()=>{const client=supabase;if(!client||!(await appConfirm(isEnglish?'Remove this attachment?':'Do you want to delete this attachment?')))return;const removed=await client.from('company_employee_attachments').delete().eq('id',file.id);if(removed.error){setEmployeeError(removed.error.message);return}await client.storage.from('employee-passports').remove([file.file_path]);setEmployeeAttachments(current=>current.filter(item=>item.id!==file.id))}}><Trash2 size={14}/></button></div>)}
         {newEmployeeAttachments.map((file,index)=><div className="employee-attachment-item pending" key={file.name+'-'+index}><FileText size={19}/><div className="employee-attachment-info"><b>{file.name}</b><small>{Math.max(1,Math.round(file.size/1024))} KB · {isEnglish?'Pending upload':'Awaiting upload'}</small></div><button type="button" className="icon-btn" title={isEnglish?'Remove file':'Remove file'} onClick={()=>setNewEmployeeAttachments(current=>current.filter((_,i)=>i!==index))}><X size={15}/></button></div>)}
        </div>:<div className="employee-attachments-empty">{isEnglish?'No additional attachments yet.':'No additional attachments yet.'}</div>}
       </section>
      </div>
     </div>
     {employeeError&&<div className="error-line" style={{marginTop:14}}>{employeeError}</div>}
     <div className="modal-actions" style={{justifyContent:'space-between'}}>{editingEmployee&&<button type="button" className="secondary-btn" onClick={()=>void createCustomerFromEmployee(editingEmployee)} disabled={customerProfileBusy||employeeSaving}>{customerProfileBusy?(isEnglish?'Creating...':'Creating customer profile...'):(isEnglish?'Create customer profile':'Create a customer profile with the same details')} <Users size={15}/></button>}<div style={{display:'flex',gap:8,marginInlineStart:'auto'}}><button type="button" className="secondary-btn" onClick={()=>setEmployeeFormOpen(false)} disabled={employeeSaving}>{isEnglish?'Cancel':'Cancel'}</button><button type="submit" className="primary-btn" disabled={employeeSaving||employeeOcrBusy}>{employeeSaving?(isEnglish?'Saving...':'Saving...'):(editingEmployee?(isEnglish?'Save changes':'Save changes'):(isEnglish?'Save employee':'Save employee'))}<Plus size={16}/></button></div></div>
    </form></div>,document.body)}
    </div>}
   </> : <>
    <button type="button" className="secondary-btn" onClick={()=>{setCustomerSection(null);setShowCompanyForm(false);setSelectedIndividualCustomer(null);setIndividualCustomerSearch('')}}><ArrowLeft size={15}/> Back to sections</button>
    {customerSection==='companies' ? <>
     <div className="panel-head" style={{marginTop:24,alignItems:'center',gap:16,flexWrap:'wrap'}}>
      <div><h3 style={{fontSize:24}}>Companies</h3><p style={{color:'var(--muted)',marginTop:6}}>Directory of registered companies and organizations.</p></div>
      <button type="button" className="primary-btn" onClick={()=>startCompanyForm(null)}><Plus size={17}/> Add Company</button>
     </div>
     <div className="company-search-wrap">
      <Search size={19} className="company-search-icon"/>
      <input className="company-search-input" aria-label="Search companies" value={companySearch} onChange={e=>setCompanySearch(e.target.value)} placeholder="Search by company name, number, or location..."/>
      {companySearch&&<button type="button" className="company-search-clear" onClick={()=>setCompanySearch('')} aria-label="Clear search"><X size={16}/></button>}
     </div>
     {companyNotice&&<div className="success-line" style={{marginTop:14}}>{companyNotice}</div>}{pipedriveNotice&&<div className={pipedriveNoticeError?"error-line":"success-line"} style={{marginTop:14}}>{pipedriveNotice}</div>}
     {companyError&&<div className="error-line" style={{marginTop:14}}>{companyError}</div>}
     {companiesLoading?<div className="loading-card" style={{marginTop:20}}>Loading companies...</div>:
      filteredCompanies.length?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(250px,1fr))',gap:18,marginTop:22}}>
       {filteredCompanies.map(company=><article className="company-directory-card" key={company.id}>
        <div className="company-directory-logo">{company.logo_url?<img src={company.logo_url} alt={'Logo '+company.name}/>:<Building2 size={54} strokeWidth={1.35}/>}</div>
        <h3 className="company-directory-name">{company.name}</h3>
        <div className="company-directory-meta">Company number: {company.company_number}</div>
        <div className="company-directory-meta"><MapPin size={14}/>{company.location}</div>
        <div className="company-directory-actions">
         <button type="button" className="secondary-btn" onClick={()=>startCompanyForm(company)}><Settings2 size={15}/> تعديل البيانات</button>
         <button type="button" className="primary-btn" onClick={()=>{setOpenedCompany(company);setEmployeesSectionOpen(false);setEmployeeError('')}}>فتح الشركة <ArrowLeft size={15}/></button>
         <button type="button" className="icon-btn" style={{color:'var(--danger,#dc2626)',border:'1px solid currentColor'}} title="Delete company" aria-label={'Delete company '+company.name} onClick={()=>void deleteCompany(company)} disabled={companySaving}><Trash2 size={16}/></button>
        </div>
       </article>)}
      </div>:<div className="empty-state" style={{marginTop:20,padding:28}}><Building2 size={28}/><b>{companySearch?'No matching results':'No companies registered yet'}</b><span>{companySearch?'Try a different name, number, or location.':'Select Add Company to register the first company in the directory.'}</span></div>}
     {showCompanyForm&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!companySaving)setShowCompanyForm(false)}}><form className="modal-card" onSubmit={saveCompany} style={{maxWidth:560}}>
      <div className="modal-head"><div><span className="eyebrow">COMPANY DIRECTORY</span><h2>{editingCompany?'Edit company details':'Add Company'}</h2><p>أدخل بيانات الشركة وارفع شعارها إن توفر.</p></div><button type="button" className="icon-btn" onClick={()=>setShowCompanyForm(false)} disabled={companySaving}><X/></button></div>
      <label>Company name<input value={companyName} onChange={e=>setCompanyName(e.target.value)} required maxLength={160} placeholder="Company name"/></label>
      <label style={{marginTop:14}}>Company number<input value={companyNumber} onChange={e=>setCompanyNumber(e.target.value)} required maxLength={80} placeholder="Company number"/></label>
      <label style={{marginTop:14}}>موقع الشركة<input value={companyLocation} onChange={e=>setCompanyLocation(e.target.value)} required maxLength={240} placeholder="City or address"/></label>
      <div style={{marginTop:16}}><label>لوكو الشركة <span style={{color:'var(--muted)',fontWeight:400}}>PNG / JPG / WEBP / SVG · حتى 5 MB</span></label><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={e=>{const file=e.target.files?.[0]??null;if(file&&file.size>5*1024*1024){setCompanyError('Logo size must not exceed 5 MB.');e.currentTarget.value='';return}setCompanyError('');setCompanyLogo(file)}} disabled={companySaving}/>{companyLogoPreview&&<img src={companyLogoPreview} alt="Company logo preview" style={{display:'block',width:100,height:100,objectFit:'contain',marginTop:12,border:'1px solid var(--border)',borderRadius:12,padding:8}}/>}{!companyLogoPreview&&editingCompany?.logo_url&&<img src={editingCompany.logo_url} alt="Current company logo" style={{display:'block',width:100,height:100,objectFit:'contain',marginTop:12,border:'1px solid var(--border)',borderRadius:12,padding:8}}/>}</div>
      {companyError&&<div className="error-line" style={{marginTop:14}}>{companyError}</div>}
      <div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>setShowCompanyForm(false)} disabled={companySaving}>Cancel</button><button type="submit" className="primary-btn" disabled={companySaving}>{companySaving?'Saving...':editingCompany?'Save changes':'Save company'}<Plus size={16}/></button></div>
     </form></div>,document.body)}
    </> : <>
     <div className="panel-head" style={{marginTop:24,alignItems:'center',gap:14,flexWrap:'wrap'}}><div><h3 style={{fontSize:24}}>{isEnglish?'Individual customers':'Independent customers'}</h3><p style={{color:'var(--muted)',marginTop:6}}>{isEnglish?'Standalone customer profiles and family groups.':'Independent customer profiles and family member management.'}</p></div><button type="button" className="primary-btn" onClick={()=>startIndividualCustomerForm(null)}><Plus size={17}/>{isEnglish?'Add customer':'Add customer'}</button></div>
     {employeeError&&<div className="error-line" style={{marginTop:14}}>{employeeError}</div>}
     {pipedriveNotice&&<div className="success-line" style={{marginTop:14}}>{pipedriveNotice}</div>}
     {selectedIndividualCustomer ? <div className="individual-customer-detail" style={{marginTop:20}}>
      <button type="button" className="secondary-btn" onClick={()=>setSelectedIndividualCustomer(null)}><ArrowLeft size={15}/>{isEnglish?'Back to all customers':'Back to customer list'}</button>
      <div className="individual-customer-hero"><div className="individual-customer-identity"><div className="individual-customer-hero-photo">{selectedIndividualCustomer.profile_photo_url?<img src={selectedIndividualCustomer.profile_photo_url} alt={selectedIndividualCustomer.full_name}/>:<Users size={42}/>}</div><div className="individual-customer-hero-info"><span className="eyebrow">{isEnglish?'CUSTOMER PROFILE':'Customer profile'}</span><h2>{selectedIndividualCustomer.full_name}</h2><div className="individual-customer-contact"><span><MessageCircle size={14}/>{selectedIndividualCustomer.phone||'—'}</span><span><Globe2 size={14}/>{selectedIndividualCustomer.nationality||'—'}</span></div>{selectedIndividualCustomer.parent_customer_id&&<small className="individual-customer-family-tag">{isEnglish?'Family member of ':'Family member of '}{individualCustomers.find(x=>x.id===selectedIndividualCustomer.parent_customer_id)?.full_name||''}</small>}</div></div><div className="individual-customer-hero-actions"><button type="button" className="secondary-btn" onClick={()=>startIndividualCustomerForm(selectedIndividualCustomer)}><Settings2 size={15}/>{isEnglish?'Edit profile':'Edit profile'}</button><button type="button" className="primary-btn" onClick={()=>startIndividualCustomerForm(null,selectedIndividualCustomer.id)}><Plus size={15}/>{isEnglish?'Add family member':'Add family member'}</button></div></div>
      <section className="individual-customer-data-section"><div className="individual-customer-section-heading"><div><span className="eyebrow">{isEnglish?'PERSONAL INFORMATION':'Personal information'}</span><h3>{isEnglish?'Customer details':'Customer details'}</h3></div></div><div className="individual-customer-info-grid"><div><span>{isEnglish?'Date of birth':'Date of birth'}</span><b>{selectedIndividualCustomer.date_of_birth||'—'}</b></div><div><span>{isEnglish?'Job title':'Job title'}</span><b>{selectedIndividualCustomer.job_title||'—'}</b></div><div><span>{isEnglish?'Nationality':'Nationality'}</span><b>{selectedIndividualCustomer.nationality||'—'}</b></div><div><span>{isEnglish?'Passport number':'Passport number'}</span><b dir="ltr">{selectedIndividualCustomer.passport_number||'—'}</b></div><div><span>{isEnglish?'Passport issue':'Passport issue date'}</span><b>{selectedIndividualCustomer.passport_issue_date||'—'}</b></div><div><span>{isEnglish?'Passport expiry':'Passport expiry date'}</span><b>{selectedIndividualCustomer.passport_expiry_date||'—'}</b></div></div></section>
      <div className="individual-family-section"><div className="panel-head"><div><h3>{isEnglish?'Family members':'Family'}</h3><p>{isEnglish?'Each family member also appears in the main customer directory.':'Each family member also appears in the main customer list.'}</p></div><span className="employee-section-count">{individualCustomers.filter(x=>x.parent_customer_id===selectedIndividualCustomer.id).length}</span></div>
       {individualCustomers.filter(x=>x.parent_customer_id===selectedIndividualCustomer.id).length?<div className="individual-customer-grid">{individualCustomers.filter(x=>x.parent_customer_id===selectedIndividualCustomer.id).map(member=><article className="individual-customer-card compact" key={member.id}><div className="individual-customer-card-photo">{member.profile_photo_url?<img src={member.profile_photo_url} alt={member.full_name}/>:<Users size={24}/>}</div><div className="individual-customer-card-info"><b>{member.full_name}</b><span>{member.phone||'—'}</span></div><button type="button" className="secondary-btn" onClick={()=>setSelectedIndividualCustomer(member)}>{isEnglish?'Open':'Open'}</button></article>)}</div>:<div className="empty-state" style={{padding:20,marginTop:12}}><Users size={24}/><b>{isEnglish?'No family members yet':'No family members yet'}</b><span>{isEnglish?'Add a family member to link another customer profile.':'Add a member to link another customer profile to this family.'}</span></div>}
      </div>
     </div> : <>
      <div className="company-search-wrap" style={{marginTop:18}}><Search size={19} className="company-search-icon"/><input className="company-search-input" value={individualCustomerSearch} onChange={e=>setIndividualCustomerSearch(e.target.value)} placeholder={isEnglish?'Search customers by name, phone or passport...':'Search customers by name, phone, or passport number...'}/>{individualCustomerSearch&&<button type="button" className="company-search-clear" onClick={()=>setIndividualCustomerSearch('')}><X size={16}/></button>}</div>
      {individualCustomersLoading?<div className="loading-card" style={{marginTop:20}}>{isEnglish?'Loading customers...':'Loading customers...'}</div>:individualCustomers.filter(x=>(!initialCustomer||(initialCustomer.source==='individual'?x.id===initialCustomer.id:initialCustomer.source==='employee'?x.source_employee_id===initialCustomer.id:false))&&[x.full_name,x.phone||'',x.passport_number||''].some(v=>v.toLocaleLowerCase().includes(individualCustomerSearch.toLocaleLowerCase()))).length?<div className="individual-customer-grid" style={{marginTop:20}}>{individualCustomers.filter(x=>(!initialCustomer||(initialCustomer.source==='individual'?x.id===initialCustomer.id:initialCustomer.source==='employee'?x.source_employee_id===initialCustomer.id:false))&&[x.full_name,x.phone||'',x.passport_number||''].some(v=>v.toLocaleLowerCase().includes(individualCustomerSearch.toLocaleLowerCase()))).map(customer=><article className="individual-customer-card" key={customer.id}><div className="individual-customer-card-main"><div className="individual-customer-card-photo">{customer.profile_photo_url?<img src={customer.profile_photo_url} alt={customer.full_name}/>:<Users size={27}/>}</div><div className="individual-customer-card-info"><b title={customer.full_name}>{customer.full_name}</b><span className="individual-customer-card-phone">{customer.phone||'—'}</span><small className="individual-customer-card-passport"><span>{isEnglish?'PASSPORT':'Passport number'}</span><strong dir="ltr">{customer.passport_number||'—'}</strong></small>{customer.parent_customer_id&&<em><Users size={12}/>{isEnglish?'Family member':'Family member'}</em>}</div></div><div className="individual-customer-card-actions"><button type="button" className="secondary-btn" onClick={()=>setSelectedIndividualCustomer(customer)}><ArrowUpRight size={15}/>{isEnglish?'Open profile':'Open profile'}</button><button type="button" className="icon-btn" onClick={()=>void deleteIndividualCustomer(customer)} title={isEnglish?'Delete customer':'Delete customer'}><Trash2 size={15}/></button></div></article>)}</div>:<div className="empty-state" style={{marginTop:20,padding:28}}><Users size={28}/><b>{isEnglish?'No individual customers yet':'No customers registered yet'}</b><span>{isEnglish?'Add the first customer profile to get started.':'Add the first customer profile to start using this section.'}</span></div>}
     </>}
     {customerFormOpen&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!employeeSaving)setCustomerFormOpen(false)}}><form className="modal-card employee-profile-modal individual-customer-modal" onSubmit={saveIndividualCustomer}>
      <div className="modal-head"><div><span className="eyebrow">{isEnglish?'INDIVIDUAL CUSTOMER':'Independent customer'}</span><h2>{editingIndividualCustomer?(isEnglish?'Edit customer':'Edit customer profile'):(customerFamilyParentId?(isEnglish?'Add family member':'Add family member'):(isEnglish?'Add customer':'Add new customer'))}</h2><p>{customerFamilyParentId?(isEnglish?'Family of ':'Family member of ')+(individualCustomers.find(x=>x.id===customerFamilyParentId)?.full_name||''):isEnglish?'Customer profile and passport details':'Personal and passport details'}</p></div><button type="button" className="icon-btn" onClick={()=>setCustomerFormOpen(false)} disabled={employeeSaving||employeeOcrBusy}><X/></button></div>
      <div className="employee-profile-layout" dir="ltr"><aside className="employee-passport-column" dir={isEnglish?'ltr':'rtl'}><div className="employee-document-heading"><b>{isEnglish?'Passport':'Passport'}</b><span>{isEnglish?'Main identification document':'Primary identity document'}</span></div><div className="employee-passport-preview employee-passport-preview-large">{(employeePassport?.type==='application/pdf'||(!employeePassport&&editingIndividualCustomer?.passport_url?.toLowerCase().includes('.pdf')))?(employeePassportPreview?<iframe title="Passport preview" src={employeePassportPreview}/>:editingIndividualCustomer?.passport_url?<iframe title="Passport preview" src={editingIndividualCustomer.passport_url}/>:<div className="employee-document-empty"><FileText size={34}/></div>):(employeePassportPreview||editingIndividualCustomer?.passport_url)?<img src={employeePassportPreview||editingIndividualCustomer?.passport_url||''} alt="Passport"/>:<div className="employee-document-empty"><FileImage size={34}/><span>{isEnglish?'Passport preview':'Passport preview'}</span></div>}</div><label className="employee-file-picker"><Upload size={16}/>{isEnglish?'Upload / Replace passport':'Upload / replace passport'}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const f=e.target.files?.[0]??null;e.currentTarget.value='';if(!f)return;if(f.size>10*1024*1024){setEmployeeError('Maximum passport size is 10 MB');return}setEmployeePassport(f);void readEmployeePassport(f)}} disabled={employeeSaving||employeeOcrBusy}/></label><small className="employee-file-hint">{isEnglish?'PDF, JPG, PNG or WEBP · Max 10 MB':'PDF, JPG, PNG, or WEBP · 10 MB maximum'}</small>{employeeOcrBusy&&<small className="employee-ocr-status">{isEnglish?'Gemini is reading the passport...':'Gemini is reading the passport...'}</small>}</aside>
       <div className="employee-profile-fields" dir={isEnglish?'ltr':'rtl'}><section className="employee-photo-editor"><div className="employee-photo-editor-preview">{employeeProfilePhotoPreview||editingIndividualCustomer?.profile_photo_url?<img src={employeeProfilePhotoPreview||editingIndividualCustomer?.profile_photo_url||''} alt="Profile"/>:<Users size={30}/>}</div><div><b>{isEnglish?'Profile photo':'Profile photo'}</b><span>{isEnglish?'Extracted from passport when available.':'Extracted from the passport image when available.'}</span><label className="employee-photo-upload">{isEnglish?'Upload / Replace photo':'Upload / replace photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0]??null;e.currentTarget.value='';if(!f)return;if(f.size>5*1024*1024){setEmployeeError(isEnglish?'Profile photo must not exceed 5 MB':'Profile photo must not exceed 5 MB');return}setEmployeeError('');setEmployeeProfilePhoto(f)}}/></label></div></section>
        <div className="employee-form-grid"><label>{isEnglish?'Full name':'Full name'}<input value={employeeName} onChange={e=>setEmployeeName(e.target.value)} required maxLength={160}/></label><label>{isEnglish?'Job title':'Job title'}<input value={employeeTitle} onChange={e=>setEmployeeTitle(e.target.value)} maxLength={120}/></label><label>{isEnglish?'Department':'Department'}<input value={employeeDepartment} onChange={e=>setEmployeeDepartment(e.target.value)} maxLength={120}/></label><label>{isEnglish?'Phone':'Phone number'}<input dir="ltr" value={employeePhone} onChange={e=>setEmployeePhone(e.target.value)} maxLength={50}/></label><label>{isEnglish?'Date of birth':'Date of birth'}<input type="date" dir="ltr" value={employeeBirth} onChange={e=>setEmployeeBirth(e.target.value)}/></label><label>{isEnglish?'Nationality':'Nationality'}<input value={employeeNationality} onChange={e=>setEmployeeNationality(e.target.value)} maxLength={100}/></label><label>{isEnglish?'Passport number':'Passport number'}<input dir="ltr" value={employeePassportNumber} onChange={e=>setEmployeePassportNumber(e.target.value)} maxLength={80}/></label><label>{isEnglish?'Passport issue date':'Passport issue date'}<input type="date" dir="ltr" value={employeePassportIssue} onChange={e=>setEmployeePassportIssue(e.target.value)}/></label><label>{isEnglish?'Passport expiry date':'Passport expiry date'}<input type="date" dir="ltr" value={employeePassportExpiry} onChange={e=>setEmployeePassportExpiry(e.target.value)}/></label></div>
        <section className="employee-attachments-section"><div className="employee-attachments-heading"><div><b>{isEnglish?'Additional attachments':'Additional attachments'}</b><span>{isEnglish?'Other documents and files.':'Contracts, certificates, and other documents.'}</span></div><label className="employee-attachment-add"><Plus size={15}/>{isEnglish?'Add files':'Add attachments'}<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx" onChange={e=>{const files=Array.from(e.target.files??[]);if(files.some(f=>f.size>15*1024*1024)){setEmployeeError('Each file must be 15 MB or less');e.currentTarget.value='';return}setNewEmployeeAttachments(current=>[...current,...files]);e.currentTarget.value=''}} disabled={employeeSaving}/></label></div>
         {attachmentsLoading?<p className="employee-file-hint">{isEnglish?'Loading attachments...':'Loading attachments...'}</p>:null}
         {(employeeAttachments.length||newEmployeeAttachments.length)?<div className="employee-attachments-list">{employeeAttachments.map(file=><div className="employee-attachment-item" key={file.id}><FileText size={19}/><div className="employee-attachment-info"><b>{file.file_name}</b><small>{file.file_size?Math.round(file.file_size/1024)+' KB':''}</small></div>{file.file_url&&<a href={file.file_url} target="_blank" rel="noreferrer" className="employee-attachment-open">{isEnglish?'Preview':'Preview'} <ExternalLink size={14}/></a>}<button type="button" className="icon-btn" onClick={async()=>{const client=supabase;if(!client)return;const table=customerFormOpen?'individual_customer_attachments':'company_employee_attachments';const removed=await client.from(table).delete().eq('id',file.id);if(removed.error){setEmployeeError(removed.error.message);return}await client.storage.from('employee-passports').remove([file.file_path]);setEmployeeAttachments(current=>current.filter(x=>x.id!==file.id))}}><Trash2 size={14}/></button></div>)}{newEmployeeAttachments.map((f,i)=><div className="employee-attachment-item pending" key={f.name+i}><FileText size={18}/><div className="employee-attachment-info"><b>{f.name}</b><small>{isEnglish?'Pending upload':'Awaiting upload'}</small></div><button type="button" className="icon-btn" onClick={()=>setNewEmployeeAttachments(current=>current.filter((_,j)=>j!==i))}><X size={14}/></button></div>)}</div>:<div className="employee-attachments-empty">{isEnglish?'No attachments yet.':'No attachments yet.'}</div>}
        </section>
       </div>
      </div>
      {employeeError&&<div className="error-line" style={{marginTop:14}}>{employeeError}</div>}
      <div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>setCustomerFormOpen(false)} disabled={employeeSaving}>{isEnglish?'Cancel':'Cancel'}</button><button type="submit" className="primary-btn" disabled={employeeSaving||employeeOcrBusy}>{employeeSaving?(isEnglish?'Saving...':'Saving...'):(isEnglish?'Save customer':'Save customer')}<Plus size={16}/></button></div>
     </form></div>,document.body)}
    </>}
   </>}
  </div> : <div className="travel-subapp-grid app-launcher-grid" style={{marginTop:30}}>
   <button type="button" className="app-launcher-card" onClick={()=>setCustomerSection('companies')}>
    <span className="app-launcher-icon"><Building2 size={38}/></span><span className="app-launcher-card-copy"><b>Companies</b></span>
   </button>
   <button type="button" className="app-launcher-card" onClick={()=>setCustomerSection('individuals')}>
    <span className="app-launcher-icon"><Users size={38}/></span><span className="app-launcher-card-copy"><b>Independent customers</b></span>
   </button>
  </div>}
 </section>
 if(selected)return <section className="panel" style={{minHeight:360,padding:32}}>
  <button type="button" className="secondary-btn" onClick={()=>setActiveApp(null)}><ArrowLeft size={16}/> Back to Travel Operations</button>
  <div className="panel-head" style={{alignItems:'flex-start',marginTop:28}}>
   <div><span className="eyebrow">{selected.code}</span><h2 style={{fontSize:28,marginTop:10}}>{selected.title}</h2><p style={{marginTop:8}}>{selected.description}</p></div>
   <div className="metric-icon tone-blue">{selected.icon}</div>
  </div>
  <div className="empty-state" style={{marginTop:34,padding:32}}><div className="metric-icon tone-blue">{selected.icon}</div><b>{selected.title}</b><span>تم فتح مساحة التطبيق. الواجهة الأساسية جاهزة، ويمكن إضافة وظائفه وربطه ببيانات النظام بالخطوة التالية.</span></div>
 </section>
 return <section className="travel-operations-launcher app-launcher-page">
  <header className="app-launcher-heading travel-operations-heading">
   <div><span className="eyebrow">BLUE LINE / TRAVEL OPERATIONS</span><h1>{isEnglish?'Travel Operations':'Travel Operations'}</h1><p>{isEnglish?'Choose an application to continue.':'Choose the app you want to work with.'}</p></div>
  </header>
  <div className="app-launcher-section-title">
   <div><h2>{isEnglish?'All applications':'All apps'}</h2><p>{isEnglish?'Select an app to open its workspace':'Select an app to open its workspace'}</p></div>
   <span>{apps.length} APPS</span>
  </div>
  <div className="travel-app-grid app-launcher-grid travel-operations-apps">
   {apps.map(app=><button key={app.id} type="button" onClick={()=>setActiveApp(app.id)} className="app-launcher-card travel-app-card">
    <span className="app-launcher-icon">{app.icon}</span><span className="app-launcher-card-copy"><b>{app.title}</b></span>
   </button>)}
  </div>
  <div className="travel-operations-brand-lockup" aria-label="Discover — Blue Line — The Beyond">
   <span className="app-launcher-wordmark app-launcher-wordmark-left">DISCOVER</span>
   <img src="/blue-line-mark.svg" alt="Blue Line"/>
   <span className="app-launcher-wordmark app-launcher-wordmark-right">THE BEYOND</span>
  </div>
  <footer className="app-launcher-footer travel-operations-footer"><img className="brand-logo" src="/blue-line-mark.svg" alt="Blue Line"/><span>BLUE LINE TRAVEL · INTERNAL WORKSPACE</span></footer>
 </section>
}
