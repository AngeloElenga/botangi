<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExpenseResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->getKey(),
            'establishment_id' => (string) $this->establishment_id,
            'reference' => $this->reference,
            'category_id' => (string) $this->expense_category_id,
            'category_label' => $this->category?->name ?? '',
            'description' => $this->description,
            'beneficiary' => $this->beneficiary,
            'amount' => $this->amount,
            'currency' => $this->currency,
            'date' => $this->expense_date?->toDateString(),
            'status' => $this->status,
            'paid_amount' => $this->paid_amount,
            'attachment_name' => $this->attachment_name,
            'attachment_url' => $this->attachment_path === null
                ? null
                : route('api.v1.establishments.expenses.attachment', [$this->establishment_id, $this->getKey()]),
            'history' => $this->whenLoaded('events', fn () => $this->events->map(fn ($event): array => [
                'at' => $event->created_at?->toISOString(),
                'actor' => $event->recordedBy?->name ?? 'Utilisateur',
                'action' => $event->action,
                'note' => $event->note,
            ])->values()),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($payment): array => [
                'id' => (string) $payment->getKey(),
                'amount_received' => $payment->amount_received,
                'currency_received' => $payment->currency_received,
                'amount_applied' => $payment->amount_applied,
                'currency_applied' => $payment->currency_applied,
                'cashbox_name' => $payment->cashbox?->name ?? 'Caisse',
                'paid_at' => $payment->paid_at?->toISOString(),
            ])->values()),
        ];
    }
}
