<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('establishments', function (Blueprint $table): void {
            $table->string('directeur_nom')->nullable();
            $table->foreignId('directeur_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('telephone', 32)->nullable();
            $table->string('telephone_secondaire', 32)->nullable();
            $table->string('email')->nullable();
            $table->string('devise_slogan')->nullable();
            $table->string('statut_tutelle')->nullable();
            $table->string('reseau', 32)->nullable();
            $table->string('numero_agrement', 100)->nullable();
            $table->string('code_secope', 100)->nullable();
            $table->string('proved_sous_division')->nullable();
            $table->string('zone_sante')->nullable();
            $table->string('cachet_signature_path')->nullable();
        });

        DB::table('establishments')->whereNull('numero_agrement')->update(['numero_agrement' => DB::raw('approval_number')]);
        DB::table('establishments')->whereNull('code_secope')->update(['code_secope' => DB::raw('secope_number')]);
        DB::table('establishments')->whereNull('devise_slogan')->update(['devise_slogan' => DB::raw('motto')]);

        if (Schema::hasTable('establishment_profiles')) {
            $latestProfileIds = DB::table('establishment_profiles')->selectRaw('MAX(id)')->groupBy('establishment_id');
            foreach (DB::table('establishment_profiles')->whereIn('id', $latestProfileIds)->get(['establishment_id', 'administrative_status', 'management_network']) as $profile) {
                if ($profile->administrative_status !== null) {
                    DB::table('establishments')->where('id', $profile->establishment_id)->whereNull('statut_tutelle')->update(['statut_tutelle' => $profile->administrative_status]);
                }
                if ($profile->management_network !== null) {
                    DB::table('establishments')->where('id', $profile->establishment_id)->whereNull('reseau')->update(['reseau' => $profile->management_network]);
                }
            }
        }

        if (Schema::hasTable('roles') && Schema::hasTable('user_organization_roles')) {
            $managerRoleId = DB::table('roles')->where('scope', 'organization')->where('code', 'organization.manager')->value('id');
            if ($managerRoleId !== null) {
                foreach (DB::table('establishments')->get(['id', 'organization_id']) as $establishment) {
                    $memberships = DB::table('user_organization_roles')
                        ->where('organization_id', $establishment->organization_id)
                        ->where('role_id', $managerRoleId)
                        ->whereNull('revoked_at')
                        ->where(fn ($query) => $query->whereNull('valid_from')->orWhere('valid_from', '<=', now()))
                        ->where(fn ($query) => $query->whereNull('valid_until')->orWhere('valid_until', '>=', now()))
                        ->orderBy('id')
                        ->get(['user_id']);
                    if ($memberships->count() !== 1) {
                        continue;
                    }
                    $owner = DB::table('users')->where('id', $memberships->first()->user_id)->first(['id', 'name', 'email', 'phone']);
                    if ($owner) {
                        DB::table('establishments')->where('id', $establishment->id)->whereNull('directeur_user_id')->update(['directeur_user_id' => $owner->id]);
                        DB::table('establishments')->where('id', $establishment->id)->whereNull('directeur_nom')->update(['directeur_nom' => $owner->name]);
                        DB::table('establishments')->where('id', $establishment->id)->whereNull('telephone')->update(['telephone' => $owner->phone]);
                        DB::table('establishments')->where('id', $establishment->id)->whereNull('email')->update(['email' => $owner->email]);
                    }
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('establishments', function (Blueprint $table): void {
            $table->dropForeign(['directeur_user_id']);
            $table->dropColumn([
                'directeur_nom', 'directeur_user_id', 'telephone', 'telephone_secondaire', 'email',
                'devise_slogan', 'statut_tutelle', 'reseau', 'proved_sous_division', 'zone_sante',
                'numero_agrement', 'code_secope', 'cachet_signature_path',
            ]);
        });
    }
};
