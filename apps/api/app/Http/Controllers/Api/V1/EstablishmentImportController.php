<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\ApplySchoolFeesToEnrollmentAction;
use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\StaffFunction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Reader\IReadFilter;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class EstablishmentImportController extends Controller
{
    private const MAX_FILE_KILOBYTES = 5120;

    public const MAX_ROWS = 500;

    public function studentsTemplate(): Response
    {
        return $this->template('eleves-botangi.xlsx', [
            ['nom', 'postnom', 'prenom', 'sexe (M/F)', 'date_naissance (AAAA-MM-JJ)', 'classe (nom complet)', 'lieu_naissance', 'adresse', 'parent_nom', 'parent_telephone', 'parent_email', 'parent_lien (pere/mere/tuteur/autre)', 'matricule (facultatif)', 'numero_officiel_etat (facultatif)'],
            ['KABUYA', 'MUKENDI', 'Aline', 'F', '2012-04-16', '5e Primaire', 'Kinshasa', 'Gombe', 'KABUYA Jean', '+243812345678', 'parent@example.cd', 'pere', '', ''],
        ]);
    }

    public function staffTemplate(): Response
    {
        return $this->template('personnel-botangi.xlsx', [
            ['nom', 'prenom', 'sexe (M/F)', 'telephone', 'fonction', 'heure_debut (HH:MM)', 'heure_fin (HH:MM)', 'date_engagement (AAAA-MM-JJ)', 'statut (actif/suspendu/conge/parti)', 'email (facultatif)', 'matricule (facultatif)'],
            ['MUKENDI', 'Jean', 'M', '+243812345678', 'Enseignant', '07:30', '15:30', '2024-09-02', 'actif', '', ''],
        ]);
    }

    public function students(
        Request $request,
        Establishment $establishment,
        EstablishmentStudentController $students,
        ApplySchoolFeesToEnrollmentAction $applySchoolFees,
    ): JsonResponse {
        $rows = $this->readRows($request);
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();
        $classrooms = $schoolYear?->classrooms()->with('academicStructureNode.parent.parent.parent.parent')->get() ?? collect();

        $results = $this->processRows($rows, function (array $row) use ($request, $establishment, $students, $applySchoolFees, $classrooms, $schoolYear): array {
            $student = $this->studentPayload($row);
            $classLabel = trim((string) ($student['class_name'] ?? ''));
            $classroom = $classrooms->first(fn (Classroom $candidate): bool => mb_strtolower(trim($candidate->full_name)) === mb_strtolower($classLabel));

            if (! $schoolYear instanceof SchoolYear || ! $classroom instanceof Classroom) {
                throw ValidationException::withMessages([
                    'classe' => ['Choisissez le nom complet d’une classe de l’année scolaire active.'],
                ]);
            }

            unset($student['class_name']);
            $student['class_id'] = $classroom->getKey();
            $idempotencyKey = $this->identityKey('student', $establishment, [
                $student['matricule'] ?? '', $student['last_name'], $student['post_name'] ?? '', $student['first_name'], $student['birth_date'],
            ]);
            $internalRequest = $this->internalRequest($request, $student, $idempotencyKey);
            $response = $students->store($internalRequest, $establishment, $applySchoolFees);

            return ['idempotency_key' => $idempotencyKey, 'created' => $response->getStatusCode() === Response::HTTP_CREATED];
        });

        return response()->json(['data' => $this->report($results)]);
    }

    public function staff(Request $request, Establishment $establishment, EstablishmentStaffController $staff): JsonResponse
    {
        $rows = $this->readRows($request);
        $results = $this->processRows($rows, function (array $row) use ($request, $establishment, $staff): array {
            $member = $this->staffPayload($row);
            $functionLabel = trim((string) ($member['function_label'] ?? ''));
            $staffFunction = StaffFunction::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('is_active', true)
                ->whereRaw('LOWER(label) = ?', [mb_strtolower($functionLabel)])
                ->first();

            if (! $staffFunction instanceof StaffFunction) {
                throw ValidationException::withMessages([
                    'fonction' => ['Cette fonction active est introuvable dans l’établissement. Créez-la dans Personnel > Fonctions puis réessayez.'],
                ]);
            }

            unset($member['function_label']);
            $member['staff_function_id'] = $staffFunction->getKey();
            $idempotencyKey = $this->identityKey('staff', $establishment, [
                $member['matricule'] ?? '', $member['last_name'], $member['first_name'], $member['phone'],
            ]);
            $internalRequest = $this->internalRequest($request, $member, $idempotencyKey);
            $response = $staff->store($internalRequest, $establishment);

            return ['idempotency_key' => $idempotencyKey, 'created' => $response->getStatusCode() === Response::HTTP_CREATED];
        });

        return response()->json(['data' => $this->report($results)]);
    }

    private function readRows(Request $request): array
    {
        $validated = $request->validate([
            'file' => ['required', 'file', 'max:'.self::MAX_FILE_KILOBYTES, 'mimes:xlsx,xls,csv'],
        ]);

        try {
            $reader = IOFactory::createReaderForFile($validated['file']->getPathname());
            $reader->setReadDataOnly(true);
            $reader->setReadFilter(new class implements IReadFilter
            {
                public function readCell(string $columnAddress, int $row, string $worksheetName = ''): bool
                {
                    return $row <= EstablishmentImportController::MAX_ROWS + 2;
                }
            });
            $spreadsheet = $reader->load($validated['file']->getPathname());
            $sheet = $spreadsheet->getActiveSheet();
            $highestRow = $sheet->getHighestDataRow();
            $highestColumn = $sheet->getHighestDataColumn();
            $headers = $sheet->rangeToArray('A1:'.$highestColumn.'1', null, false, false, false)[0] ?? [];
            $normalizedHeaders = array_map(fn ($header): string => $this->normalizeHeader((string) $header), $headers);

            if ($highestRow > self::MAX_ROWS + 1) {
                throw ValidationException::withMessages(['file' => ['Le fichier dépasse la limite de 500 lignes de données. Importez-le en plusieurs lots.']]);
            }

            if (count(array_filter($normalizedHeaders)) === 0) {
                throw ValidationException::withMessages(['file' => ['La première ligne doit contenir les noms des colonnes du modèle Botangi.']]);
            }

            $rows = [];
            for ($rowNumber = 2; $rowNumber <= $highestRow; $rowNumber++) {
                $cells = $sheet->rangeToArray('A'.$rowNumber.':'.$highestColumn.$rowNumber, null, false, false, false)[0] ?? [];
                $values = [];
                foreach ($normalizedHeaders as $index => $header) {
                    if ($header !== '') {
                        $values[$header] = $cells[$index] ?? null;
                    }
                }

                if (collect($values)->filter(fn ($value) => $value !== null && trim((string) $value) !== '')->isNotEmpty()) {
                    $rows[] = ['row' => $rowNumber, 'values' => $values];
                }
            }

            if (count($rows) > self::MAX_ROWS) {
                throw ValidationException::withMessages(['file' => ['Le fichier dépasse la limite de 500 lignes de données. Importez-le en plusieurs lots.']]);
            }

            return $rows;
        } catch (ValidationException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            report($exception);
            throw ValidationException::withMessages(['file' => ['Le fichier Excel est invalide ou ne peut pas être lu. Téléchargez le modèle Botangi et réessayez.']]);
        }
    }

    private function processRows(array $rows, callable $process): array
    {
        $results = [];
        foreach ($rows as $row) {
            try {
                $result = $process($row['values']);
                $results[] = [
                    'row' => $row['row'],
                    'status' => $result['created'] ? 'created' : 'already_present',
                    'message' => $result['created'] ? 'Importé.' : 'Déjà présent, aucune copie créée.',
                ];
            } catch (ValidationException $exception) {
                $firstError = collect($exception->errors())->flatten()->first();
                $results[] = ['row' => $row['row'], 'status' => 'failed', 'message' => is_string($firstError) ? $firstError : 'Ligne invalide.'];
            } catch (Throwable $exception) {
                report($exception);
                $results[] = ['row' => $row['row'], 'status' => 'failed', 'message' => 'Cette ligne n’a pas été importée. Vérifiez ses données puis réessayez.'];
            }
        }

        return $results;
    }

    private function studentPayload(array $row): array
    {
        $row = $this->aliasHeaders($row, [
            'nom' => 'last_name', 'last_name' => 'last_name', 'postnom' => 'post_name', 'post_name' => 'post_name',
            'prenom' => 'first_name', 'first_name' => 'first_name', 'sexe' => 'gender', 'gender' => 'gender',
            'date_naissance' => 'birth_date', 'birth_date' => 'birth_date', 'lieu_naissance' => 'birth_place', 'birth_place' => 'birth_place',
            'adresse' => 'address', 'address' => 'address', 'classe' => 'class_name', 'class_name' => 'class_name',
            'parent_nom' => 'guardian_name', 'guardian_name' => 'guardian_name', 'parent_telephone' => 'guardian_phone', 'guardian_phone' => 'guardian_phone',
            'parent_email' => 'guardian_email', 'guardian_email' => 'guardian_email', 'parent_lien' => 'guardian_relation', 'guardian_relation' => 'guardian_relation',
            'matricule' => 'matricule', 'numero_officiel_etat' => 'numero_officiel_etat',
        ]);
        $gender = $this->normalizeHeader((string) ($row['gender'] ?? ''));
        $relation = $this->normalizeHeader((string) ($row['guardian_relation'] ?? ''));
        $relation = ['pere' => 'pere', 'mere' => 'mere', 'tuteur' => 'tuteur', 'autre' => 'autre'][$relation] ?? $relation;

        return [
            'last_name' => $this->text($row['last_name'] ?? null),
            'post_name' => $this->nullableText($row['post_name'] ?? null),
            'first_name' => $this->text($row['first_name'] ?? null),
            'gender' => match ($gender) {
                'm', 'masculin', 'garcon', 'garconne' => 'M', 'f', 'feminin', 'fille' => 'F', default => $this->text($row['gender'] ?? null)
            },
            'birth_date' => $this->date($row['birth_date'] ?? null),
            'birth_place' => $this->nullableText($row['birth_place'] ?? null),
            'address' => $this->nullableText($row['address'] ?? null),
            'class_name' => $this->text($row['class_name'] ?? null),
            'matricule' => $this->nullableText($row['matricule'] ?? null),
            'numero_officiel_etat' => $this->nullableText($row['numero_officiel_etat'] ?? null),
            'guardian' => [
                'full_name' => $this->text($row['guardian_name'] ?? null),
                'phone' => $this->text($row['guardian_phone'] ?? null),
                'email' => $this->nullableText($row['guardian_email'] ?? null),
                'relation' => $relation,
            ],
        ];
    }

    private function staffPayload(array $row): array
    {
        $row = $this->aliasHeaders($row, [
            'nom' => 'last_name', 'last_name' => 'last_name', 'prenom' => 'first_name', 'first_name' => 'first_name',
            'sexe' => 'gender', 'gender' => 'gender', 'telephone' => 'phone', 'phone' => 'phone', 'fonction' => 'function_label', 'function' => 'function_label',
            'heure_debut' => 'scheduled_start', 'scheduled_start' => 'scheduled_start', 'heure_fin' => 'scheduled_end', 'scheduled_end' => 'scheduled_end',
            'date_engagement' => 'hired_at', 'hired_at' => 'hired_at', 'statut' => 'status', 'status' => 'status', 'email' => 'email', 'matricule' => 'matricule',
        ]);
        $gender = $this->normalizeHeader((string) ($row['gender'] ?? ''));
        $status = $this->normalizeHeader((string) ($row['status'] ?? 'actif'));

        return [
            'last_name' => $this->text($row['last_name'] ?? null),
            'first_name' => $this->text($row['first_name'] ?? null),
            'gender' => match ($gender) {
                'm', 'masculin' => 'M', 'f', 'feminin' => 'F', default => $this->text($row['gender'] ?? null)
            },
            'phone' => $this->text($row['phone'] ?? null),
            'email' => $this->nullableText($row['email'] ?? null),
            'status' => ['actif' => 'actif', 'suspendu' => 'suspendu', 'conge' => 'conge', 'parti' => 'parti'][$status] ?? $this->text($row['status'] ?? null),
            'scheduled_start' => $this->time($row['scheduled_start'] ?? null),
            'scheduled_end' => $this->time($row['scheduled_end'] ?? null),
            'hired_at' => $this->date($row['hired_at'] ?? null),
            'matricule' => $this->nullableText($row['matricule'] ?? null),
            'function_label' => $this->text($row['function_label'] ?? null),
        ];
    }

    private function aliasHeaders(array $row, array $aliases): array
    {
        $mapped = [];
        foreach ($row as $header => $value) {
            if (isset($aliases[$header])) {
                $mapped[$aliases[$header]] = $value;
            }
        }

        return $mapped;
    }

    private function normalizeHeader(string $value): string
    {
        $value = preg_replace('/\s*\([^)]*\)/u', '', $value) ?? $value;

        return trim((string) preg_replace('/_+/', '_', preg_replace('/[^a-z0-9]+/', '_', Str::ascii(mb_strtolower(trim($value))))), '_');
    }

    private function text(mixed $value): string
    {
        return trim((string) ($value ?? ''));
    }

    private function nullableText(mixed $value): ?string
    {
        $value = $this->text($value);

        return $value === '' ? null : $value;
    }

    private function date(mixed $value): string
    {
        if ($value instanceof \DateTimeInterface) {
            return $value->format('Y-m-d');
        }

        if (is_numeric($value)) {
            return ExcelDate::excelToDateTimeObject((float) $value)->format('Y-m-d');
        }

        $value = $this->text($value);
        if (preg_match('/^\d{1,2}\/\d{1,2}\/\d{4}$/', $value) === 1) {
            [$day, $month, $year] = array_map('intval', explode('/', $value));

            return sprintf('%04d-%02d-%02d', $year, $month, $day);
        }

        return $value;
    }

    private function time(mixed $value): string
    {
        if (is_numeric($value)) {
            $seconds = (int) round((float) $value * 86400);

            return gmdate('H:i', $seconds);
        }

        return $this->text($value);
    }

    private function identityKey(string $kind, Establishment $establishment, array $parts): string
    {
        $identity = implode('|', array_map(fn ($part): string => mb_strtolower(trim((string) $part)), $parts));
        $hex = substr(hash('sha256', $kind.'|'.$establishment->getKey().'|'.$identity), 0, 32);
        $hex[12] = '5';
        $hex[16] = dechex((hexdec($hex[16]) & 0x3) | 0x8);

        return implode('-', [substr($hex, 0, 8), substr($hex, 8, 4), substr($hex, 12, 4), substr($hex, 16, 4), substr($hex, 20, 12)]);
    }

    private function internalRequest(Request $request, array $payload, string $idempotencyKey): Request
    {
        $internalRequest = Request::create('/', 'POST', $payload, [], [], ['HTTP_IDEMPOTENCY_KEY' => $idempotencyKey]);
        $internalRequest->setUserResolver($request->getUserResolver());

        return $internalRequest;
    }

    private function report(array $results): array
    {
        return [
            'processed_count' => count($results),
            'created_count' => collect($results)->where('status', 'created')->count(),
            'already_present_count' => collect($results)->where('status', 'already_present')->count(),
            'failed_count' => collect($results)->where('status', 'failed')->count(),
            'rows' => $results,
        ];
    }

    private function template(string $filename, array $rows): Response
    {
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->fromArray($rows, null, 'A1');
        $sheet->freezePane('A2');
        $sheet->getStyle('1:1')->getFont()->setBold(true);
        $sheet->getStyle('1:1')->getAlignment()->setWrapText(true);
        foreach (range(1, count($rows[0])) as $column) {
            $sheet->getColumnDimension(Coordinate::stringFromColumnIndex($column))->setAutoSize(true);
        }

        return response()->streamDownload(function () use ($spreadsheet): void {
            (new Xlsx($spreadsheet))->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }
}
