<?php

namespace App\Services;

class DocumentVerificationToken
{
    /** @var array<string, string> */
    private const PREFIXES = [
        'receipt' => 'r',
        'derogation' => 'd',
        'expense_payment' => 'e',
    ];

    public function create(string $type, int $documentId): string
    {
        $prefix = self::PREFIXES[$type] ?? null;
        if ($prefix === null || $documentId < 1) {
            throw new \InvalidArgumentException('Le document ne peut pas être signé pour vérification.');
        }

        $payload = $prefix.'.'.$documentId;

        return $payload.'.'.substr($this->signature($payload), 0, 22);
    }

    /** @return array{type: string, document_id: int}|null */
    public function resolve(string $token): ?array
    {
        if (! preg_match('/^(r|d|e)\.([1-9]\d*)\.([A-Za-z0-9_-]{22})$/D', $token, $matches)) {
            return null;
        }

        $payload = $matches[1].'.'.$matches[2];
        if (! hash_equals(substr($this->signature($payload), 0, 22), $matches[3])) {
            return null;
        }

        return [
            'type' => array_search($matches[1], self::PREFIXES, true),
            'document_id' => (int) $matches[2],
        ];
    }

    private function signature(string $payload): string
    {
        return rtrim(strtr(base64_encode(hash_hmac('sha256', $payload, (string) config('app.key'), true)), '+/', '-_'), '=');
    }
}
