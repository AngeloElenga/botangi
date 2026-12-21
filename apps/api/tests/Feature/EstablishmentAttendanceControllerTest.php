<?php

namespace Tests\Feature;

use App\Models\AttendanceAuditLog;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\StaffFunction;
use App\Models\StaffMember;
use App\Models\Student;
use App\Models\StudentAttendance;
use App\Models\StudentEnrollment;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAttendanceControllerTest extends PlatformApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
    }

    public function test_enregistre_l_appel_sans_doublonner_et_trace_chaque_creation(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $students = Student::factory()->count(2)->create(['establishment_id' => $establishment->id]);
        foreach ($students as $student) {
            $this->inscrire($establishment, $classroom, $student);
        }
        $this->connecterGestionnaireEtablissementAvecPermissions(['attendance.view', 'attendance.take', 'students.view'], $establishment);
        $date = now()->toDateString();
        $entries = [
            ['student_id' => $students[0]->id, 'status' => 'present'],
            ['student_id' => $students[1]->id, 'status' => 'absent', 'reason' => 'Malade'],
        ];
        $url = "/api/v1/establishments/{$establishment->id}/classes/{$classroom->id}/attendance";

        $this->putJson($url, ['date' => $date, 'entries' => $entries])->assertNoContent();
        $this->putJson($url, ['date' => $date, 'entries' => $entries])->assertNoContent();

        $this->assertDatabaseCount('student_attendances', 2);
        $this->assertDatabaseCount('attendance_audit_logs', 2);
        $this->assertDatabaseHas('student_attendances', [
            'establishment_id' => $establishment->id,
            'student_id' => $students[1]->id,
            'status' => 'absent',
            'reason' => 'Malade',
            'justification' => 'en_attente',
        ]);

        $this->getJson("{$url}?date={$date}")
            ->assertOk()
            ->assertJsonFragment(['student_id' => (string) $students[1]->id, 'status' => 'absent', 'reason' => 'Malade']);
        $this->getJson("/api/v1/establishments/{$establishment->id}/students/{$students[1]->id}")
            ->assertOk()
            ->assertJsonPath('data.attendance.0.date', $date)
            ->assertJsonPath('data.attendance.0.status', 'absent');
    }

    public function test_refuse_un_eleve_non_inscrit_dans_la_classe_et_une_date_future(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = Student::factory()->create(['establishment_id' => $establishment->id]);
        $this->inscrire($establishment, $classroom, $student);
        $otherStudent = Student::factory()->create(['establishment_id' => $establishment->id]);
        $this->connecterGestionnaireEtablissementAvec('attendance.take', $establishment);
        $url = "/api/v1/establishments/{$establishment->id}/classes/{$classroom->id}/attendance";

        $this->putJson($url, [
            'date' => now()->toDateString(),
            'entries' => [['student_id' => $otherStudent->id, 'status' => 'present']],
        ])->assertUnprocessable()->assertJsonValidationErrors('entries');

        $this->putJson($url, [
            'date' => now()->addDay()->toDateString(),
            'entries' => [['student_id' => $student->id, 'status' => 'present']],
        ])->assertUnprocessable()->assertJsonValidationErrors('date');

        $this->assertDatabaseCount('student_attendances', 0);
    }

    public function test_un_gestionnaire_ne_peut_pas_consulter_l_appel_d_un_autre_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $otherClassroom = $this->creerClasseCourante($otherEstablishment);
        $this->connecterGestionnaireEtablissementAvec('attendance.view', $establishment);

        $this->getJson("/api/v1/establishments/{$otherEstablishment->id}/classes/{$otherClassroom->id}/attendance?date=".now()->toDateString())
            ->assertForbidden();

        $this->getJson("/api/v1/establishments/{$establishment->id}/classes/{$classroom->id}/attendance?date=".now()->toDateString())
            ->assertOk();
    }

    public function test_le_resume_des_presences_expose_le_nom_complet_et_le_groupe_pedagogique(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'is_current' => true,
        ]);
        $cycle = $schoolYear->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
            'position' => 0,
            'is_active' => true,
        ]);
        $level = $schoolYear->structureNodes()->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
            'is_active' => true,
        ]);
        $classroom = $schoolYear->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $level->id,
            'name' => '1re année',
            'capacity' => 45,
        ]);
        $student = Student::factory()->create(['establishment_id' => $establishment->id, 'status' => 'actif']);
        $this->inscrire($establishment, $classroom, $student);
        $this->connecterGestionnaireEtablissementAvec('attendance.view', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/attendance/summary?date=".now()->toDateString())
            ->assertOk()
            ->assertJsonPath('data.0.class_name', '1re Primaire')
            ->assertJsonPath('data.0.class_full_name', '1re Primaire')
            ->assertJsonPath('data.0.group_label', 'Enseignement primaire')
            ->assertJsonPath('data.0.total', 1);
    }

    public function test_le_pointage_personnel_calcule_le_retard_et_refuse_les_saisies_incoherentes(): void
    {
        $establishment = Establishment::factory()->create();
        $staff = $this->creerPersonnel($establishment);
        $this->connecterGestionnaireEtablissementAvecPermissions(['staff.view', 'staff.presence', 'attendance.view'], $establishment);
        $date = now()->toDateString();
        $base = "/api/v1/establishments/{$establishment->id}/staff/{$staff->id}";
        $this->getJson("/api/v1/establishments/{$establishment->id}/staff/presence?date={$date}")
            ->assertOk()
            ->assertJsonPath('data.0.status', 'non_renseignee');

        $this->postJson("{$base}/check-in", ['date' => $date, 'time' => '07:45'])
            ->assertOk()
            ->assertJsonPath('data.status', 'retard')
            ->assertJsonPath('data.arrival', '07:45');

        $this->postJson("{$base}/check-in", ['date' => $date, 'time' => '07:50'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('arrival');

        $this->postJson("{$base}/check-out", ['date' => $date, 'time' => '07:30'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('time');

        $this->postJson("{$base}/check-out", ['date' => $date, 'time' => '15:45'])
            ->assertOk()
            ->assertJsonPath('data.departure', '15:45');

        $this->postJson("{$base}/check-out", ['date' => $date, 'time' => '16:00'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('departure');

        $this->assertDatabaseCount('staff_presences', 1);
        $this->assertDatabaseCount('attendance_audit_logs', 2);
    }

    public function test_enregistre_une_absence_du_personnel_et_son_motif(): void
    {
        $establishment = Establishment::factory()->create();
        $staff = $this->creerPersonnel($establishment);
        $this->connecterGestionnaireEtablissementAvecPermissions(['staff.view', 'staff.presence', 'attendance.view'], $establishment);
        $date = now()->toDateString();

        $this->putJson("/api/v1/establishments/{$establishment->id}/staff/{$staff->id}/presence", [
            'date' => $date,
            'status' => 'absent',
            'reason' => 'Maladie',
        ])->assertOk()
            ->assertJsonPath('data.status', 'absent')
            ->assertJsonPath('data.justification', 'en_attente');

        $this->getJson("/api/v1/establishments/{$establishment->id}/justifications")
            ->assertOk()
            ->assertJsonPath('data.0.kind', 'personnel')
            ->assertJsonPath('data.0.reason', 'Maladie');

        $this->assertDatabaseHas('staff_presences', [
            'establishment_id' => $establishment->id,
            'staff_member_id' => $staff->id,
            'status' => 'absent',
            'reason' => 'Maladie',
            'justification' => 'en_attente',
        ]);
    }

    public function test_traite_un_justificatif_une_seule_fois_et_conserve_la_trace(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = Student::factory()->create(['establishment_id' => $establishment->id]);
        $this->inscrire($establishment, $classroom, $student);
        $this->connecterGestionnaireEtablissementAvecPermissions(['attendance.view', 'attendance.take', 'students.view'], $establishment);
        $date = now()->toDateString();

        $this->putJson("/api/v1/establishments/{$establishment->id}/classes/{$classroom->id}/attendance", [
            'date' => $date,
            'entries' => [['student_id' => $student->id, 'status' => 'absent', 'reason' => 'Rendez-vous médical']],
        ])->assertNoContent();

        $record = StudentAttendance::query()->firstOrFail();
        $this->getJson("/api/v1/establishments/{$establishment->id}/justifications")
            ->assertOk()
            ->assertJsonPath('data.0.id', (string) $record->id)
            ->assertJsonPath('data.0.justification', 'en_attente');

        $this->patchJson("/api/v1/establishments/{$establishment->id}/justifications/{$record->id}", [
            'kind' => 'eleve',
            'decision' => 'acceptee',
        ])->assertNoContent();

        $this->patchJson("/api/v1/establishments/{$establishment->id}/justifications/{$record->id}", [
            'kind' => 'eleve',
            'decision' => 'rejetee',
        ])->assertUnprocessable()->assertJsonValidationErrors('decision');

        $this->assertDatabaseHas('student_attendances', ['id' => $record->id, 'justification' => 'acceptee']);
        $this->assertSame(2, AttendanceAuditLog::query()->count());
    }

    public function test_un_justificatif_d_un_autre_etablissement_reste_inaccessible(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($otherEstablishment);
        $student = Student::factory()->create(['establishment_id' => $otherEstablishment->id]);
        $this->inscrire($otherEstablishment, $classroom, $student);
        $record = StudentAttendance::factory()->create([
            'establishment_id' => $otherEstablishment->id,
            'school_year_id' => $classroom->school_year_id,
            'classroom_id' => $classroom->id,
            'student_id' => $student->id,
            'status' => 'absent',
            'justification' => 'en_attente',
        ]);
        $this->connecterGestionnaireEtablissementAvec('attendance.take', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/justifications/{$record->id}", [
            'kind' => 'eleve',
            'decision' => 'acceptee',
        ])->assertNotFound();

        $this->assertDatabaseHas('student_attendances', ['id' => $record->id, 'justification' => 'en_attente']);
    }

    private function creerClasseCourante(Establishment $establishment): Classroom
    {
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'is_current' => true,
        ]);
        $node = $schoolYear->structureNodes()->create([
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
            'is_active' => true,
        ]);

        return $schoolYear->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $node->id,
            'name' => '1re A',
            'capacity' => 45,
        ]);
    }

    private function inscrire(Establishment $establishment, Classroom $classroom, Student $student): void
    {
        StudentEnrollment::query()->create([
            'establishment_id' => $establishment->id,
            'student_id' => $student->id,
            'school_year_id' => $classroom->school_year_id,
            'classroom_id' => $classroom->id,
            'type' => 'inscription',
            'is_current' => true,
            'enrolled_at' => now()->toDateString(),
        ]);
    }

    private function creerPersonnel(Establishment $establishment): StaffMember
    {
        $function = StaffFunction::factory()->create(['establishment_id' => $establishment->id]);

        return StaffMember::factory()->create([
            'establishment_id' => $establishment->id,
            'staff_function_id' => $function->id,
            'scheduled_start' => '07:30',
        ]);
    }
}
