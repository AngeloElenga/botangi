<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\StaffFunctionResource;
use App\Http\Resources\Api\V1\StaffMemberResource;
use App\Models\Establishment;
use App\Models\StaffFunction;
use App\Models\StaffMatriculeCounter;
use App\Models\StaffMember;
use App\Services\EstablishmentCodeGenerator;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentStaffController extends Controller
{
    public function index(Establishment $establishment): AnonymousResourceCollection
    {
        return StaffMemberResource::collection(
            $establishment->staffMembers()
                ->with('staffFunction')
                ->orderBy('last_name')
                ->orderBy('first_name')
                ->get(),
        );
    }

    public function functions(Establishment $establishment): AnonymousResourceCollection
    {
        return StaffFunctionResource::collection(
            $establishment->staffFunctions()->orderBy('label')->get(),
        );
    }

    public function storeFunction(Request $request, Establishment $establishment): JsonResponse
    {
        $request->merge(['label' => trim((string) $request->input('label'))]);
        $validated = $request->validate([
            'label' => [
                'required', 'string', 'max:120',
                Rule::unique('staff_functions', 'label')->where(
                    fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->id),
                ),
            ],
            'category' => ['required', Rule::in(StaffFunction::CATEGORIES)],
        ]);

        $staffFunction = $establishment->staffFunctions()->create([
            'label' => trim($validated['label']),
            'category' => $validated['category'],
            'is_active' => true,
        ]);

        return (new StaffFunctionResource($staffFunction))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function updateFunction(Request $request, Establishment $establishment, StaffFunction $staffFunction): JsonResponse
    {
        abort_unless((string) $staffFunction->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $staffFunction->update(['is_active' => $validated['is_active']]);

        return (new StaffFunctionResource($staffFunction->refresh()))->response();
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $idempotencyKey = trim((string) $request->header('Idempotency-Key'));

        if (! Str::isUuid($idempotencyKey)) {
            throw ValidationException::withMessages([
                'idempotency_key' => ['La requête doit inclure une clé Idempotency-Key UUID.'],
            ]);
        }

        $registrationFingerprint = hash('sha256', serialize($request->all()));
        $existing = $establishment->staffMembers()->where('registration_key', $idempotencyKey)->first();

        if ($existing instanceof StaffMember) {
            return $this->returnIdempotentStaff($existing, $registrationFingerprint);
        }

        $validated = $request->validate($this->staffRules($establishment, creating: true));
        [$staffMember, $wasCreated] = DB::transaction(function () use ($establishment, $validated, $idempotencyKey, $registrationFingerprint): array {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->getKey())
                ->lockForUpdate()
                ->firstOrFail();
            $existing = $lockedEstablishment->staffMembers()->where('registration_key', $idempotencyKey)->first();

            if ($existing instanceof StaffMember) {
                return [$this->loadIdempotentStaff($existing, $registrationFingerprint), false];
            }

            $matricule = trim((string) ($validated['matricule'] ?? ''));

            if ($matricule === '') {
                $matricule = $this->allocateMatricule($lockedEstablishment);
            } elseif ($lockedEstablishment->staffMembers()
                ->whereRaw('LOWER(matricule) = ?', [mb_strtolower($matricule)])
                ->exists()) {
                throw ValidationException::withMessages([
                    'matricule' => ['Ce matricule existe déjà dans cet établissement.'],
                ]);
            }

            $staffMember = $lockedEstablishment->staffMembers()->create([
                ...$this->staffValues($validated),
                'matricule' => $matricule,
                'registration_key' => $idempotencyKey,
                'registration_fingerprint' => $registrationFingerprint,
            ]);

            return [$staffMember->load('staffFunction'), true];
        }, 3);

        return (new StaffMemberResource($staffMember))
            ->response()
            ->setStatusCode($wasCreated ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    public function update(Request $request, Establishment $establishment, StaffMember $staffMember): JsonResponse
    {
        abort_unless((string) $staffMember->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate($this->staffRules($establishment, creating: false, staffMember: $staffMember));
        $staffMember->update($this->staffValues($validated));

        return (new StaffMemberResource($staffMember->load('staffFunction')))->response();
    }

    /** @return array<string, array<int, mixed>> */
    private function staffRules(Establishment $establishment, bool $creating, ?StaffMember $staffMember = null): array
    {
        $rules = [
            'staff_function_id' => [
                'required', 'integer',
                Rule::exists('staff_functions', 'id')->where(
                    function (QueryBuilder $query) use ($establishment, $staffMember): void {
                        $query->where('establishment_id', $establishment->id)
                            ->where(function (QueryBuilder $activeQuery) use ($staffMember): void {
                                $activeQuery->where('is_active', true);
                                if ($staffMember !== null) {
                                    $activeQuery->orWhere('id', $staffMember->staff_function_id);
                                }
                            });
                    },
                ),
            ],
            'last_name' => ['required', 'string', 'max:120'],
            'first_name' => ['required', 'string', 'max:120'],
            'gender' => ['required', Rule::in(['M', 'F'])],
            'phone' => ['required', 'string', 'max:32', 'regex:/^\\+?[0-9 ]{9,15}$/'],
            'email' => ['nullable', 'email:rfc', 'max:255'],
            'status' => ['required', Rule::in(['actif', 'suspendu', 'conge', 'parti'])],
            'scheduled_start' => ['required', 'date_format:H:i'],
            'scheduled_end' => ['required', 'date_format:H:i', 'after:scheduled_start'],
            'hired_at' => ['required', 'date', 'before_or_equal:today'],
        ];

        if ($creating) {
            $rules['matricule'] = [
                'nullable', 'string', 'max:64',
                Rule::unique('staff_members', 'matricule')->where(
                    fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->id),
                ),
            ];
        }

        return $rules;
    }

    /** @return array<string, mixed> */
    private function staffValues(array $validated): array
    {
        $values = collect($validated)->only([
            'staff_function_id', 'last_name', 'first_name', 'gender', 'phone', 'email', 'status',
            'scheduled_start', 'scheduled_end', 'hired_at',
        ])->all();
        $values['last_name'] = mb_strtoupper(trim($values['last_name']));
        $values['first_name'] = trim($values['first_name']);
        $values['phone'] = trim($values['phone']);
        $values['email'] = isset($values['email']) ? Str::lower(trim($values['email'])) : null;

        return $values;
    }

    private function returnIdempotentStaff(StaffMember $staffMember, string $fingerprint): JsonResponse
    {
        return (new StaffMemberResource($this->loadIdempotentStaff($staffMember, $fingerprint)))
            ->response();
    }

    private function loadIdempotentStaff(StaffMember $staffMember, string $fingerprint): StaffMember
    {
        if (! hash_equals((string) $staffMember->registration_fingerprint, $fingerprint)) {
            throw ValidationException::withMessages([
                'idempotency_key' => ['Cette clé a déjà été utilisée avec des données différentes. Rechargez le formulaire avant de recommencer.'],
            ]);
        }

        return $staffMember->load('staffFunction');
    }

    private function allocateMatricule(Establishment $establishment): string
    {
        $counter = $establishment->staffMatriculeCounters()->lockForUpdate()->first();

        if (! $counter instanceof StaffMatriculeCounter) {
            $counter = $establishment->staffMatriculeCounters()->create(['last_number' => 0]);
        }

        $prefix = strtoupper(trim((string) $establishment->matricule_prefix));

        if (! preg_match('/^[A-Z]{3,4}$/', $prefix)) {
            $prefix = EstablishmentCodeGenerator::matriculePrefix($establishment->name);
            $establishment->update(['matricule_prefix' => $prefix]);
        }

        $nextNumber = $counter->last_number;
        do {
            $nextNumber++;
            if ($nextNumber > 999999) {
                throw ValidationException::withMessages([
                    'matricule' => ['La limite de matricules du personnel est atteinte pour cet établissement.'],
                ]);
            }
            $matricule = sprintf('%s-P-%06d', $prefix, $nextNumber);
        } while ($establishment->staffMembers()->whereRaw('LOWER(matricule) = ?', [mb_strtolower($matricule)])->exists());

        $counter->update(['last_number' => $nextNumber]);

        return $matricule;
    }
}
