import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { Evaluation, EvaluationType, Period, SchoolYear, Subject } from '@/types/domain'

export interface EvaluationRow extends Evaluation {
  className: string
  subjectName: string
  typeLabel: string
  periodLabel: string
  gradedCount: number
  studentCount: number
  average: number | null
}

export interface ReportCardLine {
  subjectId: string
  subjectName: string
  /** Percentage average for the subject across validated evaluations of the period */
  average: number | null
}

export interface ReportCard {
  studentId: string
  name: string
  matricule: string
  lines: ReportCardLine[]
  overall: number | null
  rank: number | null
}

/**
 * Calculation used for demo bulletins: each evaluation score is normalised to a
 * percentage, a subject average is the mean of those percentages, the overall
 * average is the mean of subject averages. Coefficients and official grading
 * rules must be configured per establishment in the backend.
 */
function pct(score: number, max: number) {
  return (score / max) * 100
}

/**
 * Endpoint hypotheses:
 *  GET /schools/{id}/years /periods /subjects /evaluation-types
 *  GET/POST /schools/{id}/evaluations    PUT /schools/{id}/evaluations/{evalId}/grades
 *  POST /schools/{id}/evaluations/{evalId}/validate
 *  GET /schools/{id}/classes/{classId}/report-cards?period_id=
 */
export const pedagogyService = {
  years: (schoolId: string) => run(() => apiClient.get<SchoolYear[]>(`/schools/${schoolId}/years`), () => demoDb().years.filter((y) => y.schoolId === schoolId)),
  periods: (schoolId: string) => run(() => apiClient.get<Period[]>(`/schools/${schoolId}/periods`), () => demoDb().periods.filter((p) => p.schoolId === schoolId).sort((a, b) => a.order - b.order)),
  subjects: (schoolId: string) => run(() => apiClient.get<Subject[]>(`/schools/${schoolId}/subjects`), () => demoDb().subjects.filter((s) => s.schoolId === schoolId)),
  evaluationTypes: (schoolId: string) => run(() => apiClient.get<EvaluationType[]>(`/schools/${schoolId}/evaluation-types`), () => demoDb().evaluationTypes.filter((t) => t.schoolId === schoolId)),

  evaluations: (schoolId: string) =>
    run(
      () => apiClient.get<EvaluationRow[]>(`/schools/${schoolId}/evaluations`),
      (): EvaluationRow[] => {
        const db = demoDb()
        return db.evaluations
          .filter((e) => e.schoolId === schoolId)
          .map((e) => {
            const grades = db.grades.filter((g) => g.evaluationId === e.id && g.score !== null)
            return {
              ...e,
              className: db.classes.find((c) => c.id === e.classId)?.name ?? '',
              subjectName: db.subjects.find((s) => s.id === e.subjectId)?.name ?? '',
              typeLabel: db.evaluationTypes.find((t) => t.id === e.typeId)?.label ?? '',
              periodLabel: db.periods.find((p) => p.id === e.periodId)?.label ?? '',
              gradedCount: grades.length,
              studentCount: db.students.filter((s) => s.classId === e.classId && s.status === 'actif').length,
              average: grades.length ? grades.reduce((s, g) => s + pct(g.score!, e.maxScore), 0) / grades.length : null,
            }
          })
          .sort((a, b) => b.date.localeCompare(a.date))
      },
    ),

  createEvaluation: (schoolId: string, input: Pick<Evaluation, 'classId' | 'subjectId' | 'periodId' | 'typeId' | 'label' | 'maxScore' | 'date'>) =>
    run(
      () => apiClient.post<Evaluation>(`/schools/${schoolId}/evaluations`, input),
      () => {
        const db = demoDb()
        const period = db.periods.find((p) => p.id === input.periodId && p.schoolId === schoolId)
        if (period?.status === 'cloturee') throw new Error('Cette période est clôturée.')
        if (!(input.maxScore > 0)) throw new Error('Le maximum doit être supérieur à zéro.')
        const e: Evaluation = { ...input, id: demoId('ev'), schoolId, status: 'brouillon' }
        db.evaluations.push(e)
        return e
      },
    ),

  gradeSheet: (schoolId: string, evaluationId: string) =>
    run(
      () => apiClient.get<{ evaluation: EvaluationRow; rows: { studentId: string; name: string; matricule: string; score: number | null }[] }>(`/schools/${schoolId}/evaluations/${evaluationId}/grades`),
      () => {
        const db = demoDb()
        const e = db.evaluations.find((x) => x.id === evaluationId && x.schoolId === schoolId)
        if (!e) throw new Error('Évaluation introuvable.')
        const rows = db.students
          .filter((s) => s.classId === e.classId && s.status === 'actif')
          .sort((a, b) => a.lastName.localeCompare(b.lastName))
          .map((s) => ({ studentId: s.id, name: `${s.lastName} ${s.postName} ${s.firstName}`, matricule: s.matricule, score: db.grades.find((g) => g.evaluationId === e.id && g.studentId === s.id)?.score ?? null }))
        const graded = rows.filter((r) => r.score !== null)
        return {
          evaluation: {
            ...e,
            className: db.classes.find((c) => c.id === e.classId)?.name ?? '',
            subjectName: db.subjects.find((s) => s.id === e.subjectId)?.name ?? '',
            typeLabel: db.evaluationTypes.find((t) => t.id === e.typeId)?.label ?? '',
            periodLabel: db.periods.find((p) => p.id === e.periodId)?.label ?? '',
            gradedCount: graded.length,
            studentCount: rows.length,
            average: graded.length ? graded.reduce((s, r) => s + pct(r.score!, e.maxScore), 0) / graded.length : null,
          },
          rows,
        }
      },
    ),

  saveGrades: (schoolId: string, evaluationId: string, scores: { studentId: string; score: number | null }[]) =>
    run(
      () => apiClient.put<void>(`/schools/${schoolId}/evaluations/${evaluationId}/grades`, { scores }),
      () => {
        const db = demoDb()
        const e = db.evaluations.find((x) => x.id === evaluationId && x.schoolId === schoolId)!
        if (e.status === 'validee') throw new Error('Évaluation validée : les notes ne sont plus modifiables.')
        for (const s of scores) {
          if (s.score !== null && (s.score < 0 || s.score > e.maxScore)) throw new Error(`Chaque note doit être comprise entre 0 et ${e.maxScore}.`)
          const g = db.grades.find((x) => x.evaluationId === e.id && x.studentId === s.studentId)
          if (g) g.score = s.score
          else db.grades.push({ evaluationId: e.id, studentId: s.studentId, score: s.score })
        }
      },
    ),

  validate: (schoolId: string, evaluationId: string, actor: string) =>
    run(
      () => apiClient.post<void>(`/schools/${schoolId}/evaluations/${evaluationId}/validate`),
      () => {
        const db = demoDb()
        const e = db.evaluations.find((x) => x.id === evaluationId && x.schoolId === schoolId)!
        const missing = db.students.filter((s) => s.classId === e.classId && s.status === 'actif' && !db.grades.some((g) => g.evaluationId === e.id && g.studentId === s.id && g.score !== null))
        if (missing.length) throw new Error(`${missing.length} élève(s) sans note. Complétez la grille avant validation.`)
        e.status = 'validee'
        db.auditLogs.unshift({ id: demoId('audit'), at: nowIso(), actor, action: 'Évaluation validée', target: e.label, context: db.schools.find((s) => s.id === schoolId)?.shortName ?? '' })
      },
    ),

  reportCards: (schoolId: string, classId: string, periodId: string) =>
    run(
      () => apiClient.get<ReportCard[]>(`/schools/${schoolId}/classes/${classId}/report-cards`, { query: { period_id: periodId } }),
      (): ReportCard[] => computeReportCards(schoolId, classId, periodId),
    ),
}

export function computeReportCards(schoolId: string, classId: string, periodId: string, validatedOnly = true): ReportCard[] {
  const db = demoDb()
  const evals = db.evaluations.filter((e) => e.schoolId === schoolId && e.classId === classId && e.periodId === periodId && (!validatedOnly || e.status === 'validee'))
  const subjectIds = [...new Set(evals.map((e) => e.subjectId))]
  const cards: ReportCard[] = db.students
    .filter((s) => s.classId === classId && s.status === 'actif')
    .map((s) => {
      const lines = subjectIds.map((subjectId) => {
        const list = evals
          .filter((e) => e.subjectId === subjectId)
          .map((e) => ({ e, g: db.grades.find((g) => g.evaluationId === e.id && g.studentId === s.id) }))
          .filter((x) => x.g && x.g.score !== null)
        return {
          subjectId,
          subjectName: db.subjects.find((x) => x.id === subjectId)?.name ?? '',
          average: list.length ? list.reduce((sum, x) => sum + pct(x.g!.score!, x.e.maxScore), 0) / list.length : null,
        }
      })
      const valid = lines.filter((l) => l.average !== null)
      return {
        studentId: s.id,
        name: `${s.lastName} ${s.postName} ${s.firstName}`,
        matricule: s.matricule,
        lines,
        overall: valid.length ? valid.reduce((sum, l) => sum + l.average!, 0) / valid.length : null,
        rank: null,
      }
    })
  const ranked = [...cards].filter((c) => c.overall !== null).sort((a, b) => b.overall! - a.overall!)
  ranked.forEach((c, i) => (c.rank = i + 1))
  return cards.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
}
