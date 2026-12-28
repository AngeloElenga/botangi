import { API_URL } from '@/lib/config/env'

/**
 * Centralized HTTP client for the Laravel REST API.
 *
 * Auth contract (HYPOTHESIS, to be validated with the backend team):
 * Laravel Sanctum SPA authentication with an HttpOnly session cookie and
 * XSRF-TOKEN cookie. Requests are sent with `credentials: 'include'` and the
 * X-XSRF-TOKEN header. No token is stored in localStorage.
 */

export class ApiError extends Error {
  status: number
  errors?: Record<string, string[]>

  constructor(status: number, message: string, errors?: Record<string, string[]>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }

  get isUnauthorized() {
    return this.status === 401 || this.status === 419
  }
  get isForbidden() {
    return this.status === 403
  }
  get isValidation() {
    return this.status === 422
  }
}

type Query = Record<string, string | number | boolean | undefined | null>

interface RequestOptions extends Omit<RequestInit, 'body'> {
  query?: Query
  body?: unknown
}

function readCookie(name: string) {
  if (typeof document === 'undefined') return undefined
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : undefined
}

function buildUrl(path: string, query?: Query) {
  const apiPath = `${API_URL}/api${path.startsWith('/') ? path : `/${path}`}`
  const baseUrl = API_URL.startsWith('/')
    ? (typeof window === 'undefined' ? 'http://localhost' : window.location.origin)
    : undefined
  const url = new URL(apiPath, baseUrl)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const { query, body, headers, ...rest } = options
  const xsrf = readCookie('XSRF-TOKEN')
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData

  const response = await fetch(buildUrl(path, query), {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    ...rest,
  })

  if (response.status === 204) return undefined as T

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      (payload && typeof payload.message === 'string' && payload.message) ||
      defaultMessageForStatus(response.status)
    throw new ApiError(response.status, message, payload?.errors)
  }
  return payload as T
}

function defaultMessageForStatus(status: number) {
  if (status === 401 || status === 419) return 'Votre session a expiré. Veuillez vous reconnecter.'
  if (status === 403) return "Vous n'avez pas l'autorisation d'effectuer cette action."
  if (status === 404) return 'Ressource introuvable.'
  if (status === 422) return 'Certaines informations sont invalides.'
  if (status >= 500) return 'Le serveur a rencontré une erreur. Réessayez plus tard.'
  return 'Une erreur est survenue.'
}

export const apiClient = {
  csrf: () => fetch(`${API_URL}/sanctum/csrf-cookie`, { credentials: 'include' }),
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PATCH', path, { ...options, body }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options),
  download: async (path: string): Promise<Blob> => {
    const response = await fetch(buildUrl(path), {
      credentials: 'include',
      headers: { Accept: 'application/json, text/html, application/xhtml+xml, application/octet-stream, application/pdf, image/*' },
    })

    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      const message = (payload && typeof payload.message === 'string' && payload.message) || defaultMessageForStatus(response.status)
      throw new ApiError(response.status, message, payload?.errors)
    }

    return response.blob()
  },
}

export function getErrorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Une erreur est survenue.'
}
