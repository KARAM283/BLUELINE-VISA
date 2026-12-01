import { useEffect, useState } from 'react'
import { Download, RefreshCw, X } from 'lucide-react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

declare global {
  interface Window {
    __blueLineInstallPrompt?: InstallPromptEvent
  }
}

export default function InstallAppButton({ isEnglish }: { isEnglish: boolean }) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true
    setInstalled(isStandalone)

    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      const installEvent = event as InstallPromptEvent
      window.__blueLineInstallPrompt = installEvent
      setPromptEvent(installEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPromptEvent(null)
      window.__blueLineInstallPrompt = undefined
      setShowHelp(false)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    if (window.__blueLineInstallPrompt) setPromptEvent(window.__blueLineInstallPrompt)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function refreshApp() {
    if (updating) return
    setUpdating(true)
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration()
        if (registration) {
          await registration.update().catch(() => undefined)
          const worker = registration.waiting || registration.installing
          if (worker?.state === 'installed' || worker?.state === 'activated') worker.postMessage({ type: 'SKIP_WAITING' })
          await new Promise(resolve => window.setTimeout(resolve, 900))
        }
      }
    } finally {
      window.location.reload()
    }
  }

  async function install() {
    if (installed) return
    if (!promptEvent) {
      setShowHelp(value => !value)
      return
    }
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setPromptEvent(null)
    window.__blueLineInstallPrompt = undefined
  }

  return (
    <div className="install-app-wrap">
      <button
        type="button"
        className="refresh-app-btn"
        onClick={refreshApp}
        disabled={updating}
        title="Check for updates and refresh the app"
        aria-label="Update app"
      >
        <RefreshCw size={15} className={updating ? 'refresh-app-spinning' : ''} />
        <span>{updating ? 'Updating…' : 'Update app'}</span>
      </button>
      <button type="button" className={installed ? 'install-app-btn installed' : 'install-app-btn'} onClick={install} title={isEnglish ? 'Install Blue Line Visa' : 'Install Blue Line Visa'} aria-label={isEnglish ? 'Install app' : 'Install app'}>
        <Download size={16} />
        <span>{installed ? (isEnglish ? 'Installed' : 'Installed') : (isEnglish ? 'Install app' : 'Install app')}</span>
      </button>
      {showHelp && !installed && (
        <div className="install-help-popover" role="status">
          <button className="install-help-close" type="button" onClick={() => setShowHelp(false)} aria-label={isEnglish ? 'Close' : 'Close'}><X size={14}/></button>
          <strong>{isEnglish ? 'Install Blue Line Visa' : 'Install Blue Line Visa'}</strong>
          <p>{isEnglish
            ? 'If the install window did not open, use the browser menu and choose “Install Blue Line Visa” or “Install this site as an app”.'
            : 'If the install prompt does not appear, open the Edge menu and select “Install Blue Line Visa” or “Install this site as an app”.'}</p>
          <small>{isEnglish ? 'The install option appears after the browser finishes checking the app.' : 'The browser may take a moment to detect the app and display the install option.'}</small>
        </div>
      )}
    </div>
  )
}
