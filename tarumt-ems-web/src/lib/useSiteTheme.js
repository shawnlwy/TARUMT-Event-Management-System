/**
 * Contributors: LIM WEI YANG
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */

import { useSyncExternalStore } from 'react'

const root = document.documentElement

function subscribe(listener) {
  const observer = new MutationObserver(listener)
  observer.observe(root, { attributes: true, attributeFilter: ['data-bs-theme'] })
  return () => observer.disconnect()
}

function readTheme() {
  return root.dataset.bsTheme
}

export function useSiteTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme)
  const nextTheme = theme === 'dark' ? 'light' : 'dark'

  function toggleTheme() {
    root.dataset.bsTheme = nextTheme
    try {
      localStorage.setItem('tarumt-ems-theme', nextTheme)
    } catch {
      // The current theme still works when storage is unavailable.
    }
  }

  return { nextTheme, toggleTheme }
}
