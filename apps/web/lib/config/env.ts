/**
 * Frontend runtime configuration.
 * When NEXT_PUBLIC_API_URL is not set, the app runs in DEMO mode with isolated,
 * in-memory fictitious data. No demo data is ever sent to the Laravel API.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '')
export const PUBLIC_APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '')

export const IS_DEMO = API_URL.length === 0

export const APP_NAME = 'BOTANGI'

export function getPublicAppOrigin(): string {
  if (PUBLIC_APP_URL) return PUBLIC_APP_URL
  if (typeof window !== 'undefined') return window.location.origin
  return ''
}
