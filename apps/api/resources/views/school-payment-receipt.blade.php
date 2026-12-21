<!doctype html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reçu {{ $payment->receipt_no }}</title>
    <style>
        @page { size: 80mm 80mm; margin: 2mm; }
        * { box-sizing: border-box; }
        body { width: 76mm; margin: 0 auto; color: #111; font: 10px/1.35 Arial, sans-serif; }
        header, .total, .notice { text-align: center; }
        header { border-bottom: 1px dashed #555; padding-bottom: 7px; margin-bottom: 7px; }
        h1 { margin: 0 0 3px; font-size: 14px; }
        h2 { margin: 8px 0 4px; font-size: 11px; }
        p { margin: 2px 0; overflow-wrap: anywhere; }
        .receipt-number { font-size: 12px; font-weight: 700; margin-top: 5px; }
        .status { color: #a11; font-weight: 700; }
        .meta { display: grid; grid-template-columns: 1fr auto; gap: 2px 6px; margin: 6px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 4px; }
        th, td { padding: 3px 0; border-bottom: 1px dotted #aaa; text-align: left; vertical-align: top; }
        th:last-child, td:last-child { text-align: right; white-space: nowrap; }
        .total { border-top: 1px dashed #555; border-bottom: 1px dashed #555; padding: 6px 0; margin-top: 7px; }
        .total strong { display: block; font-size: 13px; }
        .notice { margin-top: 8px; font-size: 9px; }
        .print { display: block; margin: 12px auto; padding: 7px 14px; }
        @media print { .print { display: none; } }
    </style>
</head>
<body>
    <header>
        <h1>{{ $payment->establishment->name }}</h1>
        @if ($payment->establishment->address)
            <p>{{ $payment->establishment->address }}</p>
        @endif
        <p>Reçu de paiement scolaire</p>
        <p class="receipt-number">{{ $payment->receipt_no }}</p>
        @if ($payment->status !== 'valide')
            <p class="status">ANNULÉ</p>
        @endif
    </header>

    <div class="meta">
        <span>Date</span><strong>{{ $payment->paid_at?->timezone('Africa/Kinshasa')->format('d/m/Y H:i') }}</strong>
        <span>Élève</span><strong>{{ $payment->student_name_snapshot ?: trim($payment->student->last_name.' '.($payment->student->post_name ?? '').' '.$payment->student->first_name) }}</strong>
        <span>Matricule</span><strong>{{ $payment->student_matricule_snapshot ?: $payment->student->matricule }}</strong>
        @php
            $className = $payment->class_name_snapshot;
            if (! $className) {
                $studentClassroom = $payment->student->enrollments
                    ->first(fn ($enrollment) => (string) $enrollment->school_year_id === (string) $payment->school_year_id && $enrollment->is_current)
                    ?->classroom;
                $className = $studentClassroom?->full_name;
            }
        @endphp
        @if ($className)
            <span>Classe</span><strong>{{ $className }}</strong>
        @endif
        <span>Canal</span><strong>{{ ['especes' => 'Espèces', 'banque' => 'Banque', 'mobile_money' => 'Mobile Money'][$payment->channel] ?? $payment->channel }}</strong>
        @if ($payment->reference)
            <span>Référence</span><strong>{{ $payment->reference }}</strong>
        @endif
    </div>

    <h2>Détail de l’imputation</h2>
    <table>
        <thead><tr><th>Rubrique</th><th>Montant</th></tr></thead>
        <tbody>
            @foreach ($payment->allocations as $allocation)
                <tr>
                    <td>{{ $allocation->charge?->schoolFee?->label ?? 'Frais scolaire' }}</td>
                    <td>{{ number_format((float) $allocation->amount_applied, 2, ',', ' ') }} {{ $allocation->currency_applied }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <div class="total">
        <span>Montant encaissé</span>
        <strong>{{ number_format((float) $payment->amount_received, 2, ',', ' ') }} {{ $payment->currency_received }}</strong>
    </div>
    @if ($payment->exchange_rate)
        <p class="notice">Taux appliqué : 1 USD = {{ number_format((float) $payment->exchange_rate, 2, ',', ' ') }} CDF ({{ $payment->exchange_rate_date?->format('d/m/Y') }})</p>
    @endif
    @if ($payment->status !== 'valide' && $payment->cancel_reason)
        <p class="notice status">Motif d’annulation : {{ $payment->cancel_reason }}</p>
    @endif
    <p class="notice">Conservez ce reçu. Écriture enregistrée dans Botangi.</p>
    <button class="print" onclick="window.print()">Imprimer le reçu</button>
</body>
</html>
