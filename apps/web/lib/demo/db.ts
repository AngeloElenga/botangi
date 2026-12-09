import { buildSeed, type DemoDatabase } from './seed'

/**
 * In-memory demo database (browser only). Resets on full page reload.
 * Mutations performed by the demo services are visible across the session
 * through SWR revalidation.
 */
let instance: DemoDatabase | null = null

export function demoDb(): DemoDatabase {
  if (!instance) instance = buildSeed()
  return instance
}

export const demoDelay = (ms = 220) => new Promise((resolve) => setTimeout(resolve, ms))

let counter = 0
export const demoId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`

export const nowIso = () => {
  const d = new Date()
  return `${demoDb().today}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`
}

export const clone = <T,>(value: T): T => structuredClone(value)
