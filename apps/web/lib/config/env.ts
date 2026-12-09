/**
 * Frontend runtime configuration.
 * When NEXT_PUBLIC_API_URL is not set, the app runs in DEMO mode with isolated,
 * in-memory fictitious data. No demo data is ever sent to the Laravel API.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '')

export const IS_DEMO = API_URL.length === 0

export const APP_NAME = 'BOTANGI'
