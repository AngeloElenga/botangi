'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/lib/auth/auth-context'
import { studentsService } from '@/features/students/service'
import { fullName } from '@/lib/utils/format'

export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const router = useRouter()
  const { activeSchool, can } = useAuth()
  const schoolId = activeSchool?.id
  const { data } = useSWR(open && schoolId && can('students.view') ? ['students', schoolId] : null, () => studentsService.list(schoolId!))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !data) return []
    return data.filter((s) => `${fullName(s)} ${s.matricule}`.toLowerCase().includes(q)).slice(0, 8)
  }, [query, data])

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="hidden w-56 justify-start text-muted-foreground md:inline-flex">
        <Search data-icon="inline-start" />
        Rechercher un élève…
        <kbd className="ml-auto rounded border bg-muted px-1.5 font-mono text-[10px]">Ctrl K</kbd>
      </Button>
      <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} className="md:hidden" aria-label="Rechercher">
        <Search />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-3 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Recherche rapide</DialogTitle>
          </DialogHeader>
          <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nom, post-nom, prénom ou matricule" aria-label="Rechercher un élève" />
          <ul className="flex max-h-72 flex-col overflow-y-auto" aria-live="polite">
            {query && results.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted-foreground">Aucun élève trouvé.</li>}
            {results.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    setOpen(false)
                    setQuery('')
                    router.push(`/school/students/${s.id}`)
                  }}
                >
                  <span className="font-medium">{fullName(s)}</span>
                  <span className="font-mono text-xs text-muted-foreground">{s.matricule}</span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
