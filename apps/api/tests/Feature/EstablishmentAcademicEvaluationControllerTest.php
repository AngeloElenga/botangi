<?php

namespace Tests\Feature;

use App\Models\AcademicCourse;
use App\Models\AcademicEvaluation;
use App\Models\AcademicPeriod;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAcademicEvaluationControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_evaluation_et_retourne_les_eleves_inscrits_dans_sa_grille(): void
    {
        $fixture = $this->creerFixture();
        $this->connecterGestionnaireEtablissementAvecPermissions(['pedagogy.view', 'pedagogy.manage', 'pedagogy.grade'], $fixture['establishment']);

        $response = $this->postJson($this->url($fixture['establishment']), $this->payload($fixture))
            ->assertCreated()
            ->assertJsonPath('data.class_name', '1re Primaire')
            ->assertJsonPath('data.subject_name', 'Français')
            ->assertJsonPath('data.type_label', 'Interrogation')
            ->assertJsonPath('data.max_score', 20)
            ->assertJsonPath('data.graded_count', 0)
            ->assertJsonPath('data.student_count', 2);

        $evaluationId = $response->json('data.id');
        $this->getJson($this->url($fixture['establishment'], "/{$evaluationId}/grades"))
            ->assertOk()
            ->assertJsonCount(2, 'data.rows')
            ->assertJsonPath('data.rows.0.score', null);

        $this->assertDatabaseHas('academic_evaluations', [
            'id' => $evaluationId,
            'establishment_id' => $fixture['establishment']->id,
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $fixture['period']->id,
            'status' => AcademicEvaluation::STATUS_DRAFT,
        ]);
    }

    public function test_enregistre_et_verrouille_les_notes_apres_validation_complete(): void
    {
        $fixture = $this->creerFixture();
        $this->connecterGestionnaireEtablissementAvecPermissions(['pedagogy.view', 'pedagogy.grade', 'pedagogy.validate'], $fixture['establishment']);
        $evaluation = $this->creerEvaluation($fixture);

        $this->postJson($this->url($fixture['establishment'], "/{$evaluation->id}/validate"))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['scores']);

        $this->putJson($this->url($fixture['establishment'], "/{$evaluation->id}/grades"), [
            'scores' => [
                ['student_id' => $fixture['students'][0]->id, 'score' => 17.5],
                ['student_id' => $fixture['students'][1]->id, 'score' => 12],
            ],
        ])->assertOk()->assertJsonPath('data.saved_count', 2);

        $this->postJson($this->url($fixture['establishment'], "/{$evaluation->id}/validate"))
            ->assertOk()
            ->assertJsonPath('data.status', AcademicEvaluation::STATUS_VALIDATED);

        $this->assertDatabaseHas('academic_evaluations', [
            'id' => $evaluation->id,
            'validated_by_user_id' => auth()->id(),
        ]);
        $this->assertDatabaseHas('academic_grades', [
            'academic_evaluation_id' => $evaluation->id,
            'student_id' => $fixture['students'][0]->id,
            'score' => '17.50',
        ]);

        $this->putJson($this->url($fixture['establishment'], "/{$evaluation->id}/grades"), [
            'scores' => [['student_id' => $fixture['students'][0]->id, 'score' => 18]],
        ])->assertConflict();
    }

    public function test_refuse_une_note_superieure_au_maximum_et_un_eleve_hors_classe(): void
    {
        $fixture = $this->creerFixture();
        $this->connecterGestionnaireEtablissementAvecPermissions(['pedagogy.view', 'pedagogy.grade'], $fixture['establishment']);
        $evaluation = $this->creerEvaluation($fixture);
        $outsideStudent = Student::factory()->for($fixture['establishment'])->create();

        $this->putJson($this->url($fixture['establishment'], "/{$evaluation->id}/grades"), [
            'scores' => [['student_id' => $outsideStudent->id, 'score' => 10]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['scores']);

        $this->putJson($this->url($fixture['establishment'], "/{$evaluation->id}/grades"), [
            'scores' => [['student_id' => $fixture['students'][0]->id, 'score' => 20.01]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['scores']);

        $this->assertDatabaseCount('academic_grades', 0);
    }

    public function test_refuse_un_cours_d_un_autre_niveau_et_une_periode_fermee(): void
    {
        $fixture = $this->creerFixture();
        $otherLevel = $fixture['year']->structureNodes()->create([
            'kind' => 'niveau',
            'label' => '2e année',
            'position' => 1,
            'is_active' => true,
        ]);
        $otherCourse = $otherLevel->academicCourses()->create(['code' => 'MATH-001', 'label' => 'Mathématiques']);
        $this->connecterGestionnaireEtablissementAvecPermissions(['pedagogy.view', 'pedagogy.manage', 'pedagogy.grade'], $fixture['establishment']);

        $this->postJson($this->url($fixture['establishment']), [
            ...$this->payload($fixture),
            'academic_course_id' => $otherCourse->id,
        ])->assertUnprocessable()->assertJsonValidationErrors(['academic_course_id']);

        $fixture['period']->update(['is_open' => false]);
        $this->postJson($this->url($fixture['establishment']), $this->payload($fixture))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_period_id']);

        $this->assertDatabaseCount('academic_evaluations', 0);
    }

    public function test_un_autre_etablissement_ne_peut_pas_lire_les_notes(): void
    {
        $fixture = $this->creerFixture();
        $otherEstablishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['pedagogy.view', 'pedagogy.grade'], $otherEstablishment);
        $evaluation = $this->creerEvaluation($fixture);

        $this->getJson($this->url($otherEstablishment, "/{$evaluation->id}/grades"))->assertNotFound();
    }

    /** @return array{establishment: Establishment, year: SchoolYear, classroom: Classroom, course: AcademicCourse, period: AcademicPeriod, students: list<Student>} */
    private function creerFixture(): array
    {
        $establishment = Establishment::factory()->create();
        $year = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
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
        $classroom = $year->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $level->id,
            'name' => '1re année',
            'capacity' => 45,
        ]);
        $course = $level->academicCourses()->create(['code' => 'FRA-001', 'label' => 'Français']);
        $period = $year->academicPeriods()->create([
            'type' => 'PERIODE',
            'label' => 'P1',
            'position' => 0,
            'start_date' => '2026-09-01',
            'end_date' => '2026-11-15',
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

    /** @param array{establishment: Establishment, year: SchoolYear, classroom: Classroom, course: AcademicCourse, period: AcademicPeriod, students: list<Student>} $fixture */
    private function creerEvaluation(array $fixture): AcademicEvaluation
    {
        return $fixture['establishment']->academicEvaluations()->create([
            'school_year_id' => $fixture['year']->id,
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $fixture['period']->id,
            'type_label' => 'Interrogation',
            'label' => 'Interrogation 1',
            'max_score' => 20,
            'assessment_date' => '2026-10-15',
        ]);
    }

    /** @param array{establishment: Establishment, year: SchoolYear, classroom: Classroom, course: AcademicCourse, period: AcademicPeriod, students: list<Student>} $fixture @return array<string, mixed> */
    private function payload(array $fixture): array
    {
        return [
            'classroom_id' => $fixture['classroom']->id,
            'academic_course_id' => $fixture['course']->id,
            'academic_period_id' => $fixture['period']->id,
            'type_label' => 'Interrogation',
            'label' => 'Interrogation 1',
            'max_score' => 20,
            'assessment_date' => '2026-10-15',
        ];
    }

    private function url(Establishment $establishment, string $suffix = ''): string
    {
        return "/api/v1/establishments/{$establishment->id}/evaluations{$suffix}";
    }
}
