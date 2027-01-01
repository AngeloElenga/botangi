<?php

namespace Tests\Feature;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAnnouncementControllerTest extends PlatformApiTestCase
{
    private function url(Establishment $establishment, string $path): string
    {
        return '/api/v1/establishments/'.$establishment->getKey().$path;
    }

    public function test_un_etablissement_peut_publier_et_consulter_un_communique_dans_botangi(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $author = $this->connecterGestionnaireEtablissementAvecPermissions(
            ['communication.view', 'communication.send'],
            $establishment,
        );

        $this->postJson($this->url($establishment, '/announcements'), [
            'title' => 'Réunion des parents',
            'body' => 'La réunion des parents aura lieu vendredi à 10 heures.',
            'audience' => 'parents',
            'channels' => ['in_app'],
        ])
            ->assertCreated()
            ->assertJsonPath('data.school_id', (string) $establishment->getKey())
            ->assertJsonPath('data.title', 'Réunion des parents')
            ->assertJsonPath('data.author', $author->name);

        $this->getJson($this->url($establishment, '/announcements'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.audience', 'parents');
    }

    public function test_un_parent_ne_recoit_que_les_annonces_des_etablissements_de_ses_enfants(): void
    {
        $linkedEstablishment = Establishment::factory()->create();
        $unlinkedEstablishment = Establishment::factory()->create();
        $parent = User::factory()->create(['is_active' => true]);
        $guardian = Guardian::factory()->create(['user_id' => $parent->getKey()]);
        $student = Student::factory()->create(['establishment_id' => $linkedEstablishment->getKey()]);
        $this->inscrireDansAnneeActive($linkedEstablishment, $student);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);

        $linkedEstablishment->announcements()->create([
            'title' => 'Annonce pour les parents',
            'body' => 'Cette annonce concerne les parents de l’établissement.',
            'audience' => 'parents',
            'channels' => ['in_app'],
            'published_at' => now(),
        ]);
        $linkedEstablishment->announcements()->create([
            'title' => 'Annonce interne',
            'body' => 'Cette annonce est réservée au personnel.',
            'audience' => 'personnel',
            'channels' => ['in_app'],
            'published_at' => now(),
        ]);
        $unlinkedEstablishment->announcements()->create([
            'title' => 'Autre établissement',
            'body' => 'Le parent ne doit pas voir cette annonce.',
            'audience' => 'parents',
            'channels' => ['in_app'],
            'published_at' => now(),
        ]);

        $this->actingAs($parent, 'sanctum')
            ->getJson('/api/v1/guardian/announcements')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Annonce pour les parents')
            ->assertJsonPath('data.0.school_id', (string) $linkedEstablishment->getKey());
    }

    public function test_sms_simule_un_communique_vers_les_parents_lies_a_l_etablissement(): void
    {
        Log::spy();
        RateLimiter::clear('botangi:sms:daily');
        config(['services.sms.driver' => 'fake']);
        $establishment = Establishment::factory()->create();
        $guardian = Guardian::factory()->create(['phone' => '+243812345678']);
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $this->inscrireDansAnneeActive($establishment, $student);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);
        $this->connecterGestionnaireEtablissementAvecPermissions(['communication.send'], $establishment);

        $this->postJson($this->url($establishment, '/announcements'), [
            'title' => 'Réunion des parents',
            'body' => 'La réunion des parents aura lieu vendredi à 10 heures.',
            'audience' => 'parents',
            'channels' => ['in_app', 'sms'],
        ])
            ->assertCreated()
            ->assertJsonPath('delivery.channel', 'sms')
            ->assertJsonPath('delivery.recipients', 1)
            ->assertJsonPath('delivery.sent', 1)
            ->assertJsonPath('delivery.simulated', true);
    }

    public function test_un_canal_non_connecte_est_refuse(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['communication.send'], $establishment);

        $this->postJson($this->url($establishment, '/announcements'), [
            'title' => 'Réunion des parents',
            'body' => 'La réunion des parents aura lieu vendredi à 10 heures.',
            'audience' => 'parents',
            'channels' => ['email'],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['channels.0']);
    }

    private function inscrireDansAnneeActive(Establishment $establishment, Student $student): void
    {
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $node = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'niveau',
            'label' => '1re ann?e',
        ]);
        $classroom = Classroom::factory()->for($schoolYear)->create([
            'establishment_id' => $establishment->getKey(),
            'academic_structure_node_id' => $node->getKey(),
        ]);
        StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->getKey(),
            'student_id' => $student->getKey(),
            'school_year_id' => $schoolYear->getKey(),
            'classroom_id' => $classroom->getKey(),
            'is_current' => true,
        ]);
    }
}
