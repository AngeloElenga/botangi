<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class NotificationsControllerTest extends PlatformApiTestCase
{
    public function test_un_utilisateur_ne_voit_que_ses_notifications_et_peut_tout_marquer_comme_lu(): void
    {
        $user = User::factory()->create(['is_active' => true]);
        $otherUser = User::factory()->create(['is_active' => true]);
        $ownNotificationId = (string) Str::uuid();
        $otherNotificationId = (string) Str::uuid();

        foreach ([[$ownNotificationId, $user], [$otherNotificationId, $otherUser]] as [$id, $recipient]) {
            DB::table('notifications')->insert([
                'id' => $id,
                'type' => 'App\\Notifications\\AcademicPeriodClosingNotification',
                'notifiable_type' => User::class,
                'notifiable_id' => $recipient->id,
                'data' => json_encode([
                    'title' => 'Clôture prochaine d’une période',
                    'body' => 'La période ferme dans trois jours.',
                    'kind' => 'systeme',
                    'href' => '/school/settings',
                ], JSON_THROW_ON_ERROR),
                'read_at' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $ownNotificationId)
            ->assertJsonPath('0.read', false);

        $this->postJson('/api/v1/notifications/read-all')->assertOk();

        $this->assertDatabaseHas('notifications', ['id' => $ownNotificationId]);
        $this->assertNotNull($user->notifications()->findOrFail($ownNotificationId)->read_at);
        $this->assertNull($otherUser->notifications()->findOrFail($otherNotificationId)->read_at);
    }
}
