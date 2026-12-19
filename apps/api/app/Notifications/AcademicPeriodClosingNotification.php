<?php

namespace App\Notifications;

use App\Models\AcademicPeriod;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class AcademicPeriodClosingNotification extends Notification
{
    use Queueable;

    public function __construct(
        private readonly AcademicPeriod $period,
        private readonly int $daysRemaining,
    ) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $endDate = $this->period->end_date->format('Y-m-d');
        $duration = $this->daysRemaining === 0
            ? 'La période arrive à échéance aujourd’hui.'
            : sprintf('La période arrive à échéance dans %d jour(s).', $this->daysRemaining);

        return [
            'title' => 'Clôture prochaine d’une période',
            'body' => sprintf('%s « %s » se clôturera automatiquement le %s.', $duration, $this->period->label, $endDate),
            'kind' => 'systeme',
            'href' => '/school/settings',
            'establishment_id' => (string) $this->period->schoolYear->establishment_id,
            'school_year_id' => (string) $this->period->school_year_id,
            'academic_period_id' => (string) $this->period->id,
            'end_date' => $endDate,
        ];
    }
}
