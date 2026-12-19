<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $notifications = $request->user()
            ->notifications()
            ->latest()
            ->limit(50)
            ->get()
            ->map(fn ($notification): array => [
                'id' => (string) $notification->id,
                'title' => (string) ($notification->data['title'] ?? 'Notification'),
                'body' => (string) ($notification->data['body'] ?? ''),
                'kind' => (string) ($notification->data['kind'] ?? 'systeme'),
                'createdAt' => $notification->created_at?->toISOString(),
                'read' => $notification->read_at !== null,
                'href' => $notification->data['href'] ?? null,
            ])
            ->values();

        return response()->json($notifications);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return response()->json(['message' => 'Les notifications ont été marquées comme lues.']);
    }
}
