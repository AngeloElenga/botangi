<?php

namespace App\Services;

use Illuminate\Support\Str;

class EstablishmentCodeGenerator
{
    public static function generate(string $name, int|string $establishmentId): string
    {
        return self::prefix($name).'-'.str_pad((string) $establishmentId, 6, '0', STR_PAD_LEFT);
    }

    public static function matriculePrefix(string $name): string
    {
        return self::prefix($name);
    }

    private static function prefix(string $name): string
    {
        $words = preg_split('/\s+/', trim(Str::ascii($name))) ?: [];
        $words = array_values(array_filter($words, fn (string $word): bool => preg_match('/[A-Za-z]/', $word) === 1));

        if (count($words) >= 3) {
            $letters = implode('', array_map(fn (string $word): string => substr($word, 0, 1), array_slice($words, 0, 4)));
        } elseif (count($words) === 2) {
            $letters = substr($words[0], 0, 1).substr($words[1], 0, 2);
        } else {
            $letters = substr($words[0] ?? 'ETB', 0, 3);
        }

        $prefix = strtoupper(preg_replace('/[^A-Z]/i', '', $letters) ?? 'ETB');

        return substr(str_pad(substr($prefix, 0, 4), 3, 'X'), 0, 4);
    }
}
