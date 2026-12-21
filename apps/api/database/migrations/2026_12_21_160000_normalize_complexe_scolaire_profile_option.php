<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('establishment_profiles')
            ->whereIn('school_type', ['Maternelle, primaire et secondaire', 'Complexe Scolaire'])
            ->update(['school_type' => 'Complexe scolaire']);

        $legacyOptions = DB::table('establishment_profile_options')
            ->where('field', 'school_type')
            ->whereIn('label', ['Maternelle, primaire et secondaire', 'Complexe Scolaire'])
            ->get(['id', 'organization_id']);

        foreach ($legacyOptions as $option) {
            $duplicate = DB::table('establishment_profile_options')
                ->where('field', 'school_type')
                ->where('label', 'Complexe scolaire')
                ->where('id', '!=', $option->id)
                ->when(
                    $option->organization_id === null,
                    fn ($query) => $query->whereNull('organization_id'),
                    fn ($query) => $query->where('organization_id', $option->organization_id),
                )
                ->exists();

            DB::table('establishment_profile_options')
                ->where('id', $option->id)
                ->update($duplicate
                    ? ['is_active' => false, 'updated_at' => now()]
                    : ['label' => 'Complexe scolaire', 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        // Keep the canonical label on rollback so profiles created after this migration stay valid.
    }
};
