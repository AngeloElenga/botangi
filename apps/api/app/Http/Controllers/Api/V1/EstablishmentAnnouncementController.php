<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\SchoolAnnouncement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EstablishmentAnnouncementController extends Controller
{
    public function index(Establishment $establishment): JsonResponse
    {
        $announcements = $establishment->announcements()
            ->with(['author', 'establishment'])
            ->latest('published_at')
            ->get();

        return response()->json([
            'data' => $announcements->map(fn (SchoolAnnouncement $announcement): array => $this->payload($announcement))->values(),
        ]);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'body' => ['required', 'string', 'min:10', 'max:10000'],
            'audience' => ['required', Rule::in(['tous', 'parents', 'enseignants', 'personnel'])],
            'channels' => ['required', 'array', 'min:1'],
            'channels.*' => ['required', 'distinct', Rule::in(['in_app'])],
        ]);

        $announcement = $establishment->announcements()->create([
            'author_user_id' => $request->user()->getAuthIdentifier(),
            'title' => trim($validated['title']),
            'body' => trim($validated['body']),
            'audience' => $validated['audience'],
            'channels' => $validated['channels'],
            'published_at' => now('Africa/Kinshasa'),
        ])->load('author');

        return response()->json(['data' => $this->payload($announcement)], 201);
    }

    public function guardianIndex(Request $request): JsonResponse
    {
        $guardian = Guardian::query()
            ->where('user_id', $request->user()->getAuthIdentifier())
            ->with('students:id,establishment_id')
            ->first();

        if ($guardian === null) {
            return response()->json(['data' => []]);
        }

        $establishmentIds = $guardian->students->pluck('establishment_id')->unique()->values();
        $announcements = SchoolAnnouncement::query()
            ->whereIn('establishment_id', $establishmentIds)
            ->whereIn('audience', ['tous', 'parents'])
            ->where('published_at', '<=', now())
            ->with(['author', 'establishment'])
            ->latest('published_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => $announcements->map(fn (SchoolAnnouncement $announcement): array => $this->payload($announcement))->values(),
        ]);
    }

    /** @return array{id: string, school_id: string, school_name: string, title: string, body: string, audience: string, channels: array, published_at: string|null, author: string} */
    private function payload(SchoolAnnouncement $announcement): array
    {
        return [
            'id' => (string) $announcement->getKey(),
            'school_id' => (string) $announcement->establishment_id,
            'school_name' => $announcement->establishment?->name ?? '',
            'title' => $announcement->title,
            'body' => $announcement->body,
            'audience' => $announcement->audience,
            'channels' => $announcement->channels ?? [],
            'published_at' => $announcement->published_at?->toISOString(),
            'author' => $announcement->author?->name ?? 'Administration',
        ];
    }
}
