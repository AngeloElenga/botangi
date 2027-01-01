import { BrandMark } from '@/components/layout/brand'
import Link from 'next/link'

export function AuthLayout({ title, description, children, wide = false }: { title: string; description: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-lg font-semibold tracking-tight">BOTANGI</span>
        </div>
        <div className="flex max-w-md flex-col gap-6">
          <p className="text-3xl leading-tight font-semibold text-balance">
            {"Le registre de l'école, tenu juste, chaque jour."}
          </p>
          <ul className="flex flex-col gap-3 text-sm leading-relaxed text-sidebar-foreground/75">
            <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-sidebar-primary" />Appel des classes, présences du personnel et des enseignants</li>
            <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-sidebar-primary" />Frais scolaires, dépenses approuvées et caisse rapprochée</li>
            <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-sidebar-primary" />Notes, bulletins et suivi des parents, établissement par établissement</li>
          </ul>
        </div>
        <p className="font-mono text-xs text-sidebar-foreground/55">Gestion scolaire multi-établissements · République démocratique du Congo</p>
      </aside>
      <main className="flex items-center justify-center p-6 md:p-10">
        <div className={`flex w-full flex-col gap-6 ${wide ? 'max-w-2xl' : 'max-w-sm'}`}>
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark />
            <span className="text-lg font-semibold">BOTANGI</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-semibold">{title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
          {children}
          <p className="text-center text-xs text-muted-foreground">Un reçu ou billet à vérifier ? <Link href="/verify" className="font-medium text-primary hover:underline">Vérifier son authenticité</Link></p>
        </div>
      </main>
    </div>
  )
}
