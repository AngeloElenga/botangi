<?php

namespace Tests\Feature;

use App\Models\AcademicCourse;
use App\Models\AcademicEvaluation;
use App\Models\AcademicGrade;
use App\Models\AcademicGradingScheme;
use App\Models\AcademicPeriod;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentReportCardPreviewControllerTest extends PlatformApiTestCase
{
    public function test_affiche_les_notes_validees_et_le_bareme_de_la_classe_selectionnee(): void
    {
        $fixture = $this->creerFixture();
        $evaluation = $fixture['establishment']->academicEvaluations()->create([
            'school_year_id' => $fixture['year']->id,
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $fixture['period']->id,
            'type_label' => 'Interrogation',
            'label' => 'Interrogation 1',
            'max_score' => 20,
            'assessment_date' => '2026-10-15',
            'status' => AcademicEvaluation::STATUS_VALIDATED,
            'validated_at' => now(),
        ]);
        foreach ($fixture['students'] as $student) {
            AcademicGrade::query()->create([
                'academic_evaluation_id' => $evaluation->id,
                'student_id' => $student->id,
                'score' => $student->last_name === 'Bebele' ? 15 : 12,
            ]);
        }
        $secondPeriod = $fixture['year']->academicPeriods()->create([
            'type' => 'PERIODE',
            'label' => 'P2',
            'position' => 2,
            'is_active' => true,
            'is_open' => true,
        ]);
        $smallEvaluation = $fixture['establishment']->academicEvaluations()->create([
            'school_year_id' => $fixture['year']->id,
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $fixture['period']->id,
            'type_label' => 'Interrogation',
            'label' => 'Interrogation 2',
            'max_score' => 10,
            'assessment_date' => '2026-10-18',
            'status' => AcademicEvaluation::STATUS_VALIDATED,
            'validated_at' => now(),
        ]);
        $secondPeriodEvaluation = $fixture['establishment']->academicEvaluations()->create([
            'school_year_id' => $fixture['year']->id,
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $secondPeriod->id,
            'type_label' => 'Devoir',
            'label' => 'Devoir P2',
            'max_score' => 20,
            'assessment_date' => '2026-11-18',
            'status' => AcademicEvaluation::STATUS_VALIDATED,
            'validated_at' => now(),
        ]);
        foreach ($fixture['students'] as $student) {
            if ($student->last_name === 'Bebele') {
                AcademicGrade::query()->create([
                    'academic_evaluation_id' => $smallEvaluation->id,
                    'student_id' => $student->id,
                    'score' => 8,
                ]);
            }
            AcademicGrade::query()->create([
                'academic_evaluation_id' => $secondPeriodEvaluation->id,
                'student_id' => $student->id,
                'score' => $student->last_name === 'Bebele' ? 10 : 18,
            ]);
        }
        $fixture['establishment']->academicEvaluations()->create([
            'school_year_id' => $fixture['year']->id,
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $fixture['period']->id,
            'type_label' => 'Devoir',
            'label' => 'Devoir brouillon',
            'max_score' => 20,
            'assessment_date' => '2026-10-20',
        ]);
        $scheme = AcademicGradingScheme::query()->create([
            'establishment_id' => $fixture['establishment']->id,
            'school_year_id' => $fixture['year']->id,
            'version' => 1,
            'scale_maximum' => 20,
            'pass_mark' => null,
            'source_reference' => 'Décision du conseil pédagogique',
            'is_active' => true,
        ]);
        $scheme->periodCoefficients()->create([
            'academic_period_id' => $fixture['period']->id,
            'coefficient' => 1,
        ]);
        $scheme->periodCoefficients()->create([
            'academic_period_id' => $secondPeriod->id,
            'coefficient' => 2,
        ]);
        $this->connecterGestionnaireEtablissementAvec('pedagogy.validate', $fixture['establishment']);

        $this->getJson($this->url($fixture['establishment'], $fixture['year'], $fixture['classroom']))
            ->assertOk()
            ->assertJsonPath('data.classroom.full_name', '1re Primaire')
            ->assertJsonPath('data.grading_scheme.version', 1)
            ->assertJsonCount(2, 'data.students')
            ->assertJsonCount(5, 'data.records')
            ->assertJsonCount(2, 'data.results')
            ->assertJsonPath('data.records.0.course_label', 'Français')
            ->assertJsonPath('data.records.0.period_coefficient', 1)
            ->assertJsonPath('data.records.0.max_score', 20)
            ->assertJsonPath('data.results.0.periods.0.score_total', 23)
            ->assertJsonPath('data.results.0.periods.0.maximum_total', 30)
            ->assertJsonPath('data.results.0.periods.0.average', 15.33)
            ->assertJsonPath('data.results.0.weighted_average', 11.78)
            ->assertJsonPath('data.results.0.is_complete', true)
            ->assertJsonPath('data.results.1.periods.0.assessment_count', 1)
            ->assertJsonPath('data.results.1.periods.0.expected_assessment_count', 2)
            ->assertJsonPath('data.results.1.is_complete', false);

        $this->getJson("/api/v1/establishments/{$fixture['establishment']->id}/report-cards/classes?school_year_id={$fixture['year']->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.full_name', '1re Primaire');
    }

    public function test_refuse_une_classe_qui_n_appartient_pas_a_l_annee_demandee(): void
    {
        $fixture = $this->creerFixture();
        $otherYear = SchoolYear::factory()->for($fixture['establishment'])->create(['label' => '2027-2028']);
        $otherClassroom = $this->creerClasse($fixture['establishment'], $otherYear);
        $this->connecterGestionnaireEtablissementAvec('pedagogy.validate', $fixture['establishment']);

        $this->getJson($this->url($fixture['establishment'], $fixture['year'], $otherClassroom))
            ->assertNotFound();
    }

    public function test_refuse_l_apercu_sans_permission_pedagogique(): void
    {
        $fixture = $this->creerFixture();
        $this->connecterGestionnaireEtablissementAvec('students.view', $fixture['establishment']);

        $this->getJson($this->url($fixture['establishment'], $fixture['year'], $fixture['classroom']))
            ->assertForbidden();
    }

    /** @return array{establishment: Establishment, year: SchoolYear, classroom: Classroom, course: AcademicCourse, period: AcademicPeriod, students: list<Student>} */
    private function creerFixture(): array
    {
        $establishment = Establishment::factory()->create();
        $year = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $classroom = $this->creerClasse($establishment, $year);
        $course = $classroom->academicStructureNode->academicCourses()->create(['code' => 'FRA-001', 'label' => 'Français']);
        $period = $year->academicPeriods()->create([
            'type' => 'PERIODE',
            'label' => 'P1',
            'position' => 1,
            'is_active' => true,
            'is_open' => true,
        ]);
        $students = collect(['Bebele', 'Lukusa'])->map(function (string $name) use ($establishment, $year, $classroom): Student {
            $student = Student::factory()->for($establishment)->create(['last_name' => $name]);
            StudentEnrollment::factory()->create([
                'establishment_id' => $establishment->id,
                'student_id' => $student->id,
                'school_year_id' => $year->id,
                'classroom_id' => $classroom->id,
            ]);

            return $student;
        })->all();

        return compact('establishment', 'year', 'classroom', 'course', 'period', 'students');
    }

    private function creerClasse(Establishment $establishment, SchoolYear $year): Classroom
    {
        $cycle = $year->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Primaire',
            'position' => 0,
            'is_active' => true,
        ]);
        $level = $year->structureNodes()->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
            'is_active' => true,
        ]);

        return $year->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $level->id,
            'name' => '1re année',
            'capacity' => 45,
        ]);
    }

    private function url(Establishment $establishment, SchoolYear $year, Classroom $classroom): string
    {
        return "/api/v1/establishments/{$establishment->id}/report-cards/preview?school_year_id={$year->id}&classroom_id={$classroom->id}";
    }
}
