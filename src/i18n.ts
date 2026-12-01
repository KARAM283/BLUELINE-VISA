import { useEffect } from 'react'

/** The application has one permanent interface language: English. User-entered content is never modified. */
export function useLanguage() {
  useEffect(() => {
    const root = document.documentElement
    root.lang = 'en'
    root.dir = 'ltr'
    return () => {
      root.lang = 'en'
      root.dir = 'ltr'
    }
  }, [])

  return { isEnglish: true as const }
}
