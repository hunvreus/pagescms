import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export const RepositoryContentTopContext = createContext<ReactNode>(null)

export function RepositoryContentTop() {
  return useContext(RepositoryContentTopContext)
}
