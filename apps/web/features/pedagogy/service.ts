import { apiClient } from '@/lib/api/client'
import { run } from '@/lib/api/run'
import { demoDb, demoId, nowIso } from '@/lib/demo/db'
import type { AcademicPeriodType, AcademicRegime, Evaluation, EvaluationType, Period, SchoolYear, Subject } from '@/types/domain'

interface ApiAcademicCourse {
  id: string
  school_year_id: string
  academic_structure_node_id: string
  structure_label: string
  code: string
  label: string
  activity_type: string | null
  is_active: boolean
}

interface ApiAcademicCourseCollection {
  data: ApiAcademicCourse[]
}

interface ApiAcademicCourseResponse {
  data: ApiAcademicCourse
}

interface ApiAcademicPeriod {
  id: string
  school_year_id: string
  parent_id?: string | null
  type?: AcademicPeriodType
  label: string
  position: number
  start_date: string | null
  end_date: string | null
  is_open: boolean
  is_active?: boolean
  closed_at?: string | null
  closure_type?: string | null
}

interface ApiAcademicPeriodCollection {
  data: ApiAcademicPeriod[]
}

interface ApiAcademicPeriodResponse {
  data: ApiAcademicPeriod
}

export interface AcademicCourseInput {
  schoolYearId: string
  academicStructureNodeId: string
  label: string
  activityType: string
}

function mapApiAcademicCourse(course: ApiAcademicCourse, schoolId: string): Subject {
  return {
    id: course.id,
    schoolId,
    schoolYearId: course.school_year_id,
    academicStructureNodeId: course.academic_structure_node_id,
    structureLabel: course.structure_label,
    code: course.code,
    name: course.label,
    activityType: course.activity_type,
    isActive: course.is_active,
  }
}

function mapApiAcademicPeriod(period: ApiAcademicPeriod, schoolId: string): Period {
  return {
    id: period.id,
    schoolId,
    yearId: period.school_year_id,
    label: period.label,
    order: period.position,
    parentId: period.parent_id ?? null,
    type: period.type,
    isActive: period.is_active ?? true,
    startDate: period.start_date,
    endDate: period.end_date,
    status: period.is_open ? 'ouverte' : 'cloturee',
    closedAt: period.closed_at ?? null,
    closureType: period.closure_type ?? null,
  }
}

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
  periods: (schoolId: string, schoolYearId?: string) => run(
    async () => {
      const response = await apiClient.get<ApiAcademicPeriodCollection>(`/v1/establishments/${schoolId}/academic-periods`, {
        query: { school_year_id: schoolYearId },
      })
      if (!Array.isArray(response?.data)) throw new Error('Les périodes scolaires reçues sont invalides.')
      return response.data.map((period) => mapApiAcademicPeriod(period, schoolId))
    },
    () => demoDb().periods
      .filter((period) => period.schoolId === schoolId && (!schoolYearId || period.yearId === schoolYearId))
      .sort((left, right) => left.order - right.order),
  ),
  generateStandardAcademicPeriods: (schoolId: string, schoolYearId: string, regime: AcademicRegime) => run(
    async () => {
      const response = await apiClient.post<{ data: { school_year_id: string; regime: AcademicRegime; created_count: number; archived_count: number } }>(`/v1/establishments/${schoolId}/academic-periods/generate-standard`, {
        school_year_id: schoolYearId,
        regime,
      })
      return { createdCount: response.data.created_count, archivedCount: response.data.archived_count, regime: response.data.regime }
    },
    () => {
      const db = demoDb()
      const year = db.schoolYearConfigurations.find((item) => item.id === schoolYearId && item.establishmentId === schoolId)
      if (!year) throw new Error('Année scolaire introuvable dans cet établissement.')
      let archivedCount = 0
      if (year.academicRegime && year.academicRegime !== regime) {
        for (const period of db.periods.filter((item) => item.schoolId === schoolId && item.yearId === schoolYearId && item.isActive !== false)) {
          period.isActive = false
          period.status = 'cloturee'
          period.closedAt = new Date().toISOString()
          period.closureType = 'remplacee'
          archivedCount += 1
        }
      }
      year.academicRegime = regime
      let createdCount = 0
      let nextPosition = Math.max(0, ...db.periods.filter((item) => item.schoolId === schoolId && item.yearId === schoolYearId).map((item) => item.order)) + 1
      const ensure = (parentId: string | null, type: AcademicPeriodType, label: string) => {
        let period = db.periods.find((item) => item.schoolId === schoolId && item.yearId === schoolYearId && item.label === label)
        if (period) {
          period.parentId = parentId
          period.type = type
          period.isActive = true
          return period
        }
        period = { id: demoId('period'), schoolId, yearId: schoolYearId, parentId, type, label, order: nextPosition++, startDate: null, endDate: null, status: 'ouverte', isActive: true }
        db.periods.push(period)
        createdCount += 1
        return period
      }

      if (regime === 'semestriel') {
        const first = ensure(null, 'SEMESTRE', '1er Semestre')
        ensure(first.id, 'PERIODE', '1re Période (P1)')
        ensure(first.id, 'PERIODE', '2e Période (P2)')
        ensure(first.id, 'EXAMEN', 'Examen du 1er Semestre (Ex1)')
        const second = ensure(null, 'SEMESTRE', '2e Semestre')
        ensure(second.id, 'PERIODE', '3e Période (P3)')
        ensure(second.id, 'PERIODE', '4e Période (P4)')
        ensure(second.id, 'EXAMEN', 'Examen du 2e Semestre (Ex2)')
      } else {
        ensure(null, 'TRIMESTRE', '1er Trimestre (T1)')
        ensure(null, 'TRIMESTRE', '2e Trimestre (T2)')
        ensure(null, 'TRIMESTRE', '3e Trimestre (T3)')
      }
      return { createdCount, archivedCount, regime }
    },
  ),
  createAcademicPeriod: (schoolId: string, schoolYearId: string, input: { label: string; position: number; startDate: string; endDate: string; parentId?: string | null; type?: AcademicPeriodType }) => run(
    async () => {
      const response = await apiClient.post<ApiAcademicPeriodResponse>(`/v1/establishments/${schoolId}/academic-periods`, {
        school_year_id: schoolYearId,
        label: input.label.trim(),
        position: input.position,
        parent_id: input.parentId ?? null,
        type: input.type ?? 'PERIODE',
        start_date: input.startDate,
        end_date: input.endDate,
      })
      return mapApiAcademicPeriod(response.data, schoolId)
    },
    () => {
      const db = demoDb()
      if (db.periods.some((period) => period.yearId === schoolYearId && period.label.trim().toLocaleLowerCase() === input.label.trim().toLocaleLowerCase())) {
        throw new Error('Cette période existe déjà pour cette année scolaire.')
      }
      if (input.endDate < input.startDate) throw new Error('La date de fin doit être égale ou postérieure à la date de début.')
      const period: Period = {
        id: demoId('period'),
        schoolId,
        yearId: schoolYearId,
        label: input.label.trim(),
        order: input.position,
        parentId: input.parentId ?? null,
        type: input.type ?? 'PERIODE',
        isActive: true,
        startDate: input.startDate,
        endDate: input.endDate,
        status: 'ouverte',
      }
      db.periods.push(period)
      return period
    },
  ),
  updateAcademicPeriod: (schoolId: string, periodId: string, input: { startDate: string; endDate: string }) => run(
    async () => {
      const response = await apiClient.patch<ApiAcademicPeriodResponse>(`/v1/establishments/${schoolId}/academic-periods/${periodId}`, {
        start_date: input.startDate,
        end_date: input.endDate,
      })
      return mapApiAcademicPeriod(response.data, schoolId)
    },
    () => {
      const period = demoDb().periods.find((item) => item.id === periodId && item.schoolId === schoolId)
      if (!period) throw new Error('Période introuvable dans cet établissement.')
      if (input.endDate < input.startDate) throw new Error('La date de fin doit être égale ou postérieure à la date de début.')
      period.startDate = input.startDate
      period.endDate = input.endDate
      return period
    },
  ),
  setAcademicPeriodOpen: (schoolId: string, periodId: string, isOpen: boolean) => run(
    async () => {
      const response = await apiClient.patch<ApiAcademicPeriodResponse>(`/v1/establishments/${schoolId}/academic-periods/${periodId}`, { is_open: isOpen })
      return mapApiAcademicPeriod(response.data, schoolId)
    },
    () => {
      const period = demoDb().periods.find((item) => item.id === periodId && item.schoolId === schoolId)
      if (!period) throw new Error('Période introuvable dans cet établissement.')
      period.status = isOpen ? 'ouverte' : 'cloturee'
      return period
    },
  ),
  subjects: (schoolId: string) => run(() => apiClient.get<Subject[]>(`/schools/${schoolId}/subjects`), () => demoDb().subjects.filter((s) => s.schoolId === schoolId)),
  academicCourses: (schoolId: string, schoolYearId?: string) => run(
    async () => {
      const response = await apiClient.get<ApiAcademicCourseCollection>(`/v1/establishments/${schoolId}/academic-courses`, {
        query: { school_year_id: schoolYearId },
      })
      return response.data.map((course) => mapApiAcademicCourse(course, schoolId))
    },
    () => demoDb().subjects.filter((subject) => subject.schoolId === schoolId && (!schoolYearId || !subject.schoolYearId || subject.schoolYearId === schoolYearId)),
  ),
  createAcademicCourse: (schoolId: string, input: AcademicCourseInput) => run(
    async () => {
      const response = await apiClient.post<ApiAcademicCourseResponse>(`/v1/establishments/${schoolId}/academic-courses`, {
        school_year_id: input.schoolYearId,
        academic_structure_node_id: input.academicStructureNodeId,
        label: input.label.trim(),
        activity_type: input.activityType.trim() || null,
      })
      return mapApiAcademicCourse(response.data, schoolId)
    },
    () => {
      const db = demoDb()
      const words = input.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter((word) => word && !['DE', 'DES', 'DU', 'LA', 'LE', 'LES', 'ET'].includes(word))
      const prefix = (words.length > 1 ? words.slice(0, 4).map((word) => word[0]).join('') : (words[0] ?? 'COURS').slice(0, 3)) || 'COU'
      const existingCodes = new Set(db.subjects.filter((subject) => subject.academicStructureNodeId === input.academicStructureNodeId).map((subject) => subject.code))
      let sequence = 1
      while (existingCodes.has(`${prefix}-${String(sequence).padStart(3, '0')}`)) sequence++
      const subject: Subject = {
        id: demoId('course'),
        schoolId,
        schoolYearId: input.schoolYearId,
        academicStructureNodeId: input.academicStructureNodeId,
        code: `${prefix}-${String(sequence).padStart(3, '0')}`,
        name: input.label.trim(),
        activityType: input.activityType.trim() || null,
        isActive: true,
      }
      db.subjects.push(subject)
      return subject
    },
  ),
  updateAcademicCourse: (schoolId: string, courseId: string, input: Pick<AcademicCourseInput, 'label' | 'activityType'>) => run(
    async () => {
      const response = await apiClient.patch<ApiAcademicCourseResponse>(`/v1/establishments/${schoolId}/academic-courses/${courseId}`, {
        label: input.label.trim(),
        activity_type: input.activityType.trim() || null,
      })
      return mapApiAcademicCourse(response.data, schoolId)
    },
    () => {
      const subject = demoDb().subjects.find((item) => item.id === courseId && item.schoolId === schoolId)
      if (!subject) throw new Error('Cours introuvable dans cet établissement.')
      subject.name = input.label.trim()
      subject.activityType = input.activityType.trim() || null
      return subject
    },
  ),
  setAcademicCourseActive: (schoolId: string, courseId: string, isActive: boolean) => run(
    async () => {
      const response = await apiClient.patch<ApiAcademicCourseResponse>(`/v1/establishments/${schoolId}/academic-courses/${courseId}`, { is_active: isActive })
      return mapApiAcademicCourse(response.data, schoolId)
    },
    () => {
      const subject = demoDb().subjects.find((item) => item.id === courseId && item.schoolId === schoolId)
      if (!subject) throw new Error('Cours introuvable dans cet établissement.')
      subject.isActive = isActive
      return subject
    },
  ),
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
