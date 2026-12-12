'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth/auth-context'
import { revalidate } from '@/lib/api/run'

/** Active establishment context for every school-space page */
export function useSchool() {
  const { activeSchool, session, can } = useAuth()
  return {
    schoolId: activeSchool?.id ?? '',
    school: activeSchool,
    actor: session?.user.name ?? 'Utilisateur',
    can,
  }
}

/**
 * Wraps a mutation: pending flag, toast feedback and SWR revalidation of the
 * resources it touches. Errors are surfaced to the user, never swallowed.
 */
export function useAction() {
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const exec = async <T,>(fn: () => Promise<T>, opts: { success?: string; revalidate?: string[] } = {}): Promise<T | undefined> => {
    if (pendingRef.current) return undefined

    pendingRef.current = true
    setPending(true)
    try {
      const result = await fn()
      if (opts.success) toast.success(opts.success)
      if (opts.revalidate?.length) await revalidate(...opts.revalidate)
      return result
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Une erreur est survenue.')
      return undefined
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }
  return { pending, exec }
}
