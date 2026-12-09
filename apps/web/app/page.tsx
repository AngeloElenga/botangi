'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/auth-context'
import { FullPageLoader } from '@/components/common/states'

export default function Home() {
  const { status, defaultHref } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (status === 'authenticated') router.replace(defaultHref)
    if (status === 'unauthenticated') router.replace('/login')
  }, [status, defaultHref, router])

  return <FullPageLoader label="Ouverture de BOTANGI…" />
}
