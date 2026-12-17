import { useState } from 'react'
import type { Method } from './method.ts'

const KEY = 'receptbank.tillagning'

const read = (): Method => {
  try {
    return localStorage.getItem(KEY) === 'airfryer' ? 'airfryer' : 'ugn'
  } catch {
    return 'ugn'
  }
}

/** Ugn or Airfryer, remembered on this device (web app and phone alike): the last tab chosen. */
export function useMethod(): [Method, (method: Method) => void] {
  const [method, setMethod] = useState<Method>(read)
  const choose = (next: Method) => {
    setMethod(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // A private window: the choice holds for this page only.
    }
  }
  return [method, choose]
}
