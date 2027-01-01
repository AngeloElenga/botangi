<?php

namespace Tests\Feature;

use App\Models\AcademicCourse;
use App\Models\AcademicStructureNode;
use App\Models\AttendanceAuditLog;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\StaffFunction;
use App\Models\StaffMember;
use App\Models\TeacherAssignment;
use App\Models\TeacherCourseAttendance;
use Illuminate\Support\Carbon;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentTeacherAssignmentControllerTest extends PlatformApiTestCase
{
    public function test_enregistre_et_affiche_un_horaire_enseignant_pour_le_bon_jour(): void
    {
        $setup = $this->preparerHoraire();
        $this->connecterGestionnaireEtablissementAvecPermissions(['staff.manage', 'staff.view'], $setup['establishment']);

        $this->postJson("/api/v1/establishments/{$setup['establishment']->id}/teacher-assignments", [
            'classroom_id' => $setup['classroom']->id,
            'academic_course_id' => $setup['course']->id,
            'staff_member_id' => $setup['teacher']->id,
            'day_of_week' => 1,
            'start_time' => '08:00',
            'end_time' => '08:50',
        ])
            ->assertCreated()
            ->assertJsonPath('data.class_name', $setup['classroom']->full_name)
            ->assertJsonPath('data.course_name', 'Français')
            ->assertJsonPath('data.teacher_name', 'Aline Mbuyi')
            ->assertJsonPath('data.day_of_week', 1);

        $this->getJson("/api/v1/establishments/{$setup['establishment']->id}/course-sessions?date=2026-12-28")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.teacher_status', 'non_renseignee')
            ->assertJsonPath('data.0.class_full_name', $setup['classroom']->full_name)
            ->assertJsonPath('data.0.subject_name', 'Français');

        $this->getJson("/api/v1/establishments/{$setup['establishment']->id}/course-sessions?date=2026-12-29")
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_enregistre_la_presence_du_cours_et_garde_la_trace_de_modification(): void
    {
        $this->travelTo(Carbon::parse('2026-12-28 12:00:00'));
        $setup = $this->preparerHoraire();
        $assignment = $this->creerAffectation($setup);
        $this->connecterGestionnaireEtablissementAvecPermissions(['staff.presence', 'staff.view'], $setup['establishment']);

        $url = "/api/v1/establishments/{$setup['establishment']->id}/course-sessions/{$assignment->id}/status";
        $this->patchJson($url, ['date' => '2026-12-28', 'teacher_status' => 'tenue'])->assertNoContent();
        $this->patchJson($url, ['date' => '2026-12-28', 'teacher_status' => 'retard'])->assertNoContent();

        $attendance = TeacherCourseAttendance::query()
            ->where('establishment_id', $setup['establishment']->id)
            ->where('teacher_assignment_id', $assignment->id)
            ->whereDate('date', '2026-12-28')
            ->first();
        $this->assertNotNull($attendance);
        $this->assertSame('retard', $attendance->status);
        $this->assertSame(2, AttendanceAuditLog::query()->where('subject_type', 'cours_enseignant')->count());

        $this->getJson("/api/v1/establishments/{$setup['establishment']->id}/course-sessions?date=2026-12-28")
            ->assertOk()
            ->assertJsonPath('data.0.teacher_status', 'retard');
    }

    public function test_refuse_les_chevauchements_d_horaire_pour_un_enseignant_ou_une_classe(): void
    {
        $setup = $this->preparerHoraire();
        $autreClasse = Classroom::factory()->create([
            'establishment_id' => $setup['establishment']->id,
            'school_year_id' => $setup['schoolYear']->id,
            'academic_structure_node_id' => $setup['node']->id,
            'name' => 'Salle B',
        ]);
        $autreCourse = $setup['node']->academicCourses()->create(['code' => 'MATH-001', 'label' => 'Mathématiques']);
        $this->creerAffectation($setup);
        $this->connecterGestionnaireEtablissementAvec('staff.manage', $setup['establishment']);

        $this->postJson("/api/v1/establishments/{$setup['establishment']->id}/teacher-assignments", [
            'classroom_id' => $autreClasse->id,
            'academic_course_id' => $autreCourse->id,
            'staff_member_id' => $setup['teacher']->id,
            'day_of_week' => 1,
            'start_time' => '08:30',
            'end_time' => '09:20',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['start_time']);

        $this->assertDatabaseCount('teacher_assignments', 1);
    }

    public function test_seul_un_gestionnaire_du_personnel_peut_creer_une_affectation(): void
    {
        $setup = $this->preparerHoraire();
        $this->connecterGestionnaireEtablissementAvec('staff.view', $setup['establishment']);

        $this->postJson("/api/v1/establishments/{$setup['establishment']->id}/teacher-assignments", [
            'classroom_id' => $setup['classroom']->id,
            'academic_course_id' => $setup['course']->id,
            'staff_member_id' => $setup['teacher']->id,
            'day_of_week' => 1,
            'start_time' => '08:00',
            'end_time' => '08:50',
        ])->assertForbidden();

        $this->assertDatabaseCount('teacher_assignments', 0);
    }

    public function test_un_gestionnaire_du_personnel_peut_charger_les_cours_actifs_pour_les_horaires(): void
    {
        $setup = $this->preparerHoraire();
        $this->connecterGestionnaireEtablissementAvec('staff.manage', $setup['establishment']);

        $this->getJson("/api/v1/establishments/{$setup['establishment']->id}/teacher-assignments/courses")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', (string) $setup['course']->getKey())
            ->assertJsonPath('data.0.label', 'Français');
    }

    /** @return array{establishment: Establishment, schoolYear: SchoolYear, node: AcademicStructureNode, classroom: Classroom, course: AcademicCourse, teacher: StaffMember} */
    private function preparerHoraire(): array
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $node = $schoolYear->structureNodes()->create([
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 1,
            'is_active' => true,
        ]);
        $classroom = Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => '1re Primaire',
        ]);
        $course = $node->academicCourses()->create(['code' => 'FRA-001', 'label' => 'Français']);
        $function = StaffFunction::factory()->create([
            'establishment_id' => $establishment->id,
            'label' => 'Enseignant',
            'category' => 'enseignant',
            'is_active' => true,
        ]);
        $teacher = StaffMember::factory()->create([
            'establishment_id' => $establishment->id,
            'staff_function_id' => $function->id,
            'first_name' => 'Aline',
            'last_name' => 'Mbuyi',
            'status' => 'actif',
        ]);

        return compact('establishment', 'schoolYear', 'node', 'classroom', 'course', 'teacher');
    }

    private function creerAffectation(array $setup): TeacherAssignment
    {
        return TeacherAssignment::query()->create([
            'establishment_id' => $setup['establishment']->id,
            'school_year_id' => $setup['schoolYear']->id,
            'classroom_id' => $setup['classroom']->id,
            'academic_course_id' => $setup['course']->id,
            'staff_member_id' => $setup['teacher']->id,
            'day_of_week' => 1,
            'start_time' => '08:00',
            'end_time' => '08:50',
            'is_active' => true,
        ]);
    }
}
