<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\Student;
use App\Models\User;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class GuardianAccountActivationTest extends PlatformApiTestCase
{
    public function test_un_gestionnaire_active_le_compte_parent_et_recoit_un_etat_en_attente(): void
    {
        $establishment = Establishment::factory()->create();
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $guardian = Guardian::factory()->create(['phone' => '0812 345 678']);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->getKey()}/guardians/{$guardian->getKey()}/activate")
            ->assertOk()
            ->assertJsonPath('data.account_status', 'pending')
            ->assertJsonPath('data.invitation_pending', true)
            ->assertJsonPath('invitation_channel', 'sms')
            ->assertJsonPath('invitation_logged', true);

        $guardian->refresh();
        $this->assertSame('+243812345678', $guardian->phone);
        $this->assertNotNull($guardian->user_id);
        $this->assertTrue(User::query()->findOrFail($guardian->user_id)->requires_password_setup);
    }

    public function test_un_parent_actif_existant_est_associe_sans_reinitialiser_son_mot_de_passe(): void
    {
        $establishment = Establishment::factory()->create();
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $parent = User::factory()->create([
            'phone' => '+243812345678',
            'phone_verified_at' => now(),
            'requires_password_setup' => false,
        ]);
        $guardian = Guardian::factory()->create(['phone' => '+243812345678']);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->getKey()}/guardians/{$guardian->getKey()}/activate")
            ->assertOk()
            ->assertJsonPath('data.account_status', 'active')
            ->assertJsonPath('invitation_channel', 'none');

        $this->assertSame($parent->getKey(), $guardian->fresh()->user_id);
    }

    public function test_ne_lie_pas_automatiquement_un_compte_existant_dont_le_telephone_n_est_pas_confirme(): void
    {
        $establishment = Establishment::factory()->create();
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $existingUser = User::factory()->create([
            'phone' => '+243812345678',
            'phone_verified_at' => null,
            'requires_password_setup' => false,
        ]);
        $guardian = Guardian::factory()->create(['phone' => '+243812345678']);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->getKey()}/guardians/{$guardian->getKey()}/activate")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['phone']);

        $this->assertNull($guardian->fresh()->user_id);
        $this->assertNull($existingUser->fresh()->phone_verified_at);
    }

    public function test_un_parent_ne_peut_pas_etre_active_depuis_un_autre_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $student = Student::factory()->create(['establishment_id' => $otherEstablishment->getKey()]);
        $guardian = Guardian::factory()->create();
        $guardian->students()->attach($student, ['relation' => 'pere', 'is_primary' => true]);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->getKey()}/guardians/{$guardian->getKey()}/activate")
            ->assertNotFound();

        $this->assertNull($guardian->fresh()->user_id);
    }

    public function test_la_session_d_un_parent_contient_uniquement_son_portail_parent(): void
    {
        $parent = User::factory()->create(['is_active' => true]);
        $guardian = Guardian::factory()->create(['user_id' => $parent->getKey()]);

        $this->actingAs($parent, 'sanctum')
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.memberships.0.scope', 'guardian')
            ->assertJsonPath('data.user.memberships.0.scope_id', (string) $guardian->getKey())
            ->assertJsonPath('data.roles.0.code', 'guardian.parent')
            ->assertJsonPath('data.roles.0.scope', 'guardian');
    }
}
