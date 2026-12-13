/**
 * Contributors: TAN LI JUN
 */

import { createContext, useContext } from 'react'

export const UiContext = createContext(null)

export function useUi() {
  const context = useContext(UiContext)

  if (!context) throw new Error('UiProvider is missing.')

  return context
}
