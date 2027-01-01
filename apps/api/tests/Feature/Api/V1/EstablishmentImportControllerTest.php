<?php

namespace Tests\Feature\Api\V1;

use App\Models\Classroom;
use App\Models\Establishment;
use Illuminate\Http\UploadedFile;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentImportControllerTest extends PlatformApiTestCase
{
    public function test_importe_les_eleves_et_ne_recree_pas_un_lot_deja_importe(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);
        $file = $this->excelFile([
            ['nom', 'postnom', 'prenom', 'sexe (M/F)', 'date_naissance (AAAA-MM-JJ)', 'classe (nom complet)', 'parent_nom', 'parent_telephone', 'parent_lien (pere/mere/tuteur/autre)'],
            ['KABUYA', 'MUKENDI', 'Aline', 'F', '2012-03-11', $classroom->full_name, 'Mireille Kabuya', '+243812345678', 'mere'],
        ]);
        $path = "/api/v1/establishments/{$establishment->id}/students/import";

        $this->post($path, ['file' => $file])
            ->assertOk()
            ->assertJsonPath('data.created_count', 1)
            ->assertJsonPath('data.failed_count', 0);

        $this->post($path, ['file' => $file])
            ->assertOk()
            ->assertJsonPath('data.created_count', 0)
            ->assertJsonPath('data.already_present_count', 1);

        $this->assertDatabaseCount('students', 1);
        $this->assertDatabaseCount('student_enrollments', 1);
    }

    public function test_importe_les_lignes_valides_et_signale_les_autres_sans_annuler_le_lot(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerClasseCourante($establishment);
        $function = $establishment->staffFunctions()->create([
            'label' => 'Enseignant',
            'category' => 'enseignant',
            'is_active' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvecPermissions(['students.manage', 'staff.manage'], $establishment);

        $studentFile = $this->excelFile([
            ['nom', 'prenom', 'sexe', 'date_naissance', 'classe', 'parent_nom', 'parent_telephone', 'parent_lien'],
            ['KABUYA', 'Aline', 'F', '2012-03-11', 'Classe inconnue', 'Mireille Kabuya', '+243812345678', 'mere'],
        ]);
        $this->post("/api/v1/establishments/{$establishment->id}/students/import", ['file' => $studentFile])
            ->assertOk()
            ->assertJsonPath('data.failed_count', 1)
            ->assertJsonPath('data.rows.0.status', 'failed');

        $staffFile = $this->excelFile([
            ['nom', 'prenom', 'sexe', 'telephone', 'fonction', 'heure_debut', 'heure_fin', 'date_engagement', 'statut'],
            ['MUKENDI', 'Jean', 'M', '+243812345679', $function->label, '07:30', '15:30', '2024-09-02', 'actif'],
            ['MUKENDI', 'Marie', 'F', '+243812345680', 'Fonction absente', '07:30', '15:30', '2024-09-02', 'actif'],
        ]);
        $this->post("/api/v1/establishments/{$establishment->id}/staff/import", ['file' => $staffFile])
            ->assertOk()
            ->assertJsonPath('data.created_count', 1)
            ->assertJsonPath('data.failed_count', 1)
            ->assertJsonPath('data.rows.1.status', 'failed');

        $this->assertDatabaseCount('staff_members', 1);
    }

    private function creerClasseCourante(Establishment $establishment): Classroom
    {
        $year = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'is_current' => true,
        ]);
        $node = $year->structureNodes()->create([
            'kind' => 'niveau',
            'label' => '5e Primaire',
            'position' => 4,
            'is_active' => true,
        ]);

        return $year->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $node->id,
            'name' => '5e Primaire',
            'capacity' => 45,
        ]);
    }

    /** @param array<int, array<int, string>> $rows */
    private function excelFile(array $rows): UploadedFile
    {
        $spreadsheet = new Spreadsheet;
        $spreadsheet->getActiveSheet()->fromArray($rows, null, 'A1');
        $path = tempnam(sys_get_temp_dir(), 'botangi-import-');
        (new Xlsx($spreadsheet))->save($path);

        return new UploadedFile($path, 'import.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
    }
}
