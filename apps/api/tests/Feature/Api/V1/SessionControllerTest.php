<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class SessionControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_reinitialise_le_mot_de_passe_avec_une_confirmation_valide(): void
    {
        $user = User::factory()->create([
            'is_active' => true,
            'requires_password_setup' => true,
        ]);
        $token = Password::createToken($user);
        $newPassword = 'Nouveau-mot-de-passe-2026';

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => $newPassword,
            'password_confirmation' => $newPassword,
        ])
            ->assertOk()
            ->assertJsonPath('message', 'Le mot de passe a été mis à jour.');

        $this->assertTrue(Hash::check($newPassword, $user->fresh()->password));
        $this->assertFalse($user->fresh()->requires_password_setup);
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_refuse_un_mot_de_passe_sans_confirmation(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'jeton-inutilise',
            'email' => $user->email,
            'password' => 'Nouveau-mot-de-passe-2026',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);
    }
}
