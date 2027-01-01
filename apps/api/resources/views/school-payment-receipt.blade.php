<!doctype html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reçu {{ $payment->receipt_no }}</title>
    <style>
        /* Rouleau thermique de 80 mm, hauteur adaptée au contenu, sans marge */
        @page {
            size: 80mm auto;
            margin: 0;
        }

        * { box-sizing: border-box; }

        html, body {
            margin: 0;
            padding: 0;
            background: #fff;
            color: #000;
            font: 9px/1.3 Arial, Helvetica, sans-serif;
        }

        /* Zone utile : 64mm centrée dans les 80mm du rouleau */
        body {
            width: 64mm;
            margin: 0 auto;
            padding: 2mm 0 4mm;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;

        }

        p { margin: 2px 0; overflow-wrap: anywhere; }

        /* ---------- EN-TÊTE ---------- */
        .header {
            text-align: center;
            border-bottom: 1px dashed #111;
            padding-bottom: 5px;
            margin-bottom: 5px;
        }
        .header h1 {
            margin: 0 0 2px;
            font-size: 1.25em;
            font-weight: 700;
            text-transform: uppercase;
            overflow-wrap: anywhere;
        }
        .header .subtitle {
            font-weight: 700;
            text-transform: uppercase;
            margin: 3px 0 2px;
            font-size: 1.05em;
            overflow-wrap: anywhere;
        }
        .header .receipt-number {
            font-weight: 700;
            font-size: 1.05em;
            margin-top: 3px;
            overflow-wrap: anywhere;
        }
        .header .status {
            color: #000;
            font-weight: 800;
            border: 1px solid #111;
            padding: 2px;
            margin-top: 4px;
            display: inline-block;
            text-transform: uppercase;
        }

        /* ---------- MÉTADONNÉES ---------- */
        .meta {
            display: grid;
            grid-template-columns: 20mm 1fr;
            gap: 2px 4px;
            margin: 5px 0;
        }
        .meta span {
            font-weight: 400;
            white-space: nowrap;
        }
        .meta strong {
            text-align: right;
            font-weight: 700;
            overflow-wrap: anywhere;
            word-break: break-word;
        }

        hr.sep {
            border: 0;
            border-top: 1px dashed #111;
            margin: 5px 0;
        }

        /* ---------- TABLEAU ---------- */
        .section-title {
            font-weight: 700;
            font-size: 0.98em;
            margin: 3px 0 2px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 2px;
            table-layout: fixed;
        }
        th, td {
            padding: 3px 0;
            text-align: left;
            vertical-align: top;
            font-size: 0.93em;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        th:first-child, td:first-child {
            width: 55%;
            padding-right: 3px;
        }
        th:last-child, td:last-child {
            width: 45%;
            text-align: right;
        }
        thead th {
            border-bottom: 1px dashed #111;
            text-transform: uppercase;
            font-size: 0.82em;
            letter-spacing: 0.2px;
        }
        tbody tr td {
            border-bottom: 1px dotted #999;
        }

        /* ---------- TOTAL ---------- */
        .total {
            border-top: 1px dashed #111;
            border-bottom: 1px dashed #111;
            padding: 5px 0;
            margin-top: 5px;
        }
        .total .row {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 3px;
            flex-wrap: wrap;
        }
        .total .label {
            font-weight: 700;
            text-transform: uppercase;
            font-size: 0.92em;
        }
        .total .value {
            font-weight: 800;
            font-size: 1.05em;
            text-align: right;
            overflow-wrap: anywhere;
            word-break: break-word;
        }

        /* ---------- NOTES ---------- */
        .notice {
            margin-top: 5px;
            font-size: 0.88em;
            line-height: 1.3;
            overflow-wrap: anywhere;
        }
        .notice.center { text-align: center; }
        .notice.status {
            font-weight: 800;
            border: 1px dashed #111;
            padding: 2px;
            text-align: center;
            text-transform: uppercase;
        }

        /* ---------- PIED DE PAGE ---------- */
        .verification {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 3mm;
            margin-top: 6px;
            border-top: 1px dashed #111;
            padding-top: 5px;
            text-align: left;
            font-size: 0.82em;
        }
        .verification .qr {
            flex: 0 0 24mm;
            width: 24mm;
            height: 24mm;
        }
        .verification svg {
            display: block;
            width: 24mm;
            height: 24mm;
        }
        .verification p { margin: 1px 0; }
        .footer {
            text-align: center;
            margin-top: 7px;
            font-size: 0.88em;
        }
        .footer .thanks {
            font-weight: 700;
            margin-bottom: 2px;
        }
        .footer .printed {
            font-size: 0.82em;
            margin-top: 3px;
        }
        .footer .brand {
            font-size: 0.78em;
            margin-top: 2px;
        }

        /* ---------- BOUTON ÉCRAN ---------- */
        .print {
            display: block;
            margin: 14px auto 0;
            padding: 8px 16px;
            font: inherit;
            cursor: pointer;
        }
        @media print {
            .print { display: none; }
        }
    </style>
</head>
<body>

    {{-- ================= EN-TÊTE ================= --}}
    <div class="header">
        <h1>{{ $payment->establishment->name }}</h1>
        @if ($payment->establishment->address)
            <p>{{ $payment->establishment->address }}</p>
        @endif
        <p class="subtitle">Reçu de paiement scolaire</p>
        <p class="receipt-number">{{ $payment->receipt_no }}</p>
        @if ($payment->status !== 'valide')
            <p class="status">ANNULÉ</p>
        @endif
    </div>

    {{-- ================= ÉLÈVE ================= --}}
    <div class="meta">
        <span>Date</span>
        <strong>{{ $payment->paid_at?->timezone('Africa/Kinshasa')->format('d/m/Y H:i') }}</strong>

        <span>Élève</span>
        <strong>{{ $payment->student_name_snapshot ?: trim($payment->student->last_name.' '.($payment->student->post_name ?? '').' '.$payment->student->first_name) }}</strong>

        <span>Matricule</span>
        <strong>{{ $payment->student_matricule_snapshot ?: $payment->student->matricule }}</strong>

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
            <span>Classe</span>
            <strong>{{ $className }}</strong>
        @endif

        <span>Canal</span>
        <strong>{{ ['especes' => 'Espèces', 'banque' => 'Banque', 'mobile_money' => 'Mobile Money'][$payment->channel] ?? $payment->channel }}</strong>

        @if ($payment->reference)
            <span>Référence</span>
            <strong>{{ $payment->reference }}</strong>
        @endif
    </div>

    <hr class="sep">

    {{-- ================= DÉTAIL ================= --}}
    <p class="section-title">Détail de l’imputation</p>
    <table>
        <thead>
            <tr>
                <th>Rubrique</th>
                <th>Montant</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($payment->allocations as $allocation)
                <tr>
                    <td>{{ $allocation->charge?->schoolFee?->label ?? 'Frais scolaire' }}</td>
                    <td>{{ number_format((float) $allocation->amount_applied, 2, ',', ' ') }} {{ $allocation->currency_applied }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <hr class="sep">

    {{-- ================= TOTAL ================= --}}
    <div class="total">
        <div class="row">
            <span class="label">Montant encaissé</span>
            <span class="value">{{ number_format((float) $payment->amount_received, 2, ',', ' ') }} {{ $payment->currency_received }}</span>
        </div>
    </div>

    {{-- ================= NOTES ================= --}}
    @if ($payment->exchange_rate)
        <p class="notice">Taux appliqué : 1 USD = {{ number_format((float) $payment->exchange_rate, 2, ',', ' ') }} CDF ({{ $payment->exchange_rate_date?->format('d/m/Y') }})</p>
    @endif

    @if ($payment->status !== 'valide' && $payment->cancel_reason)
        <p class="notice status">Motif d’annulation : {{ $payment->cancel_reason }}</p>
    @endif

    <hr class="sep">

    {{-- ================= PIED DE PAGE ================= --}}
    <div class="verification">
        <div class="qr" data-document-verification-token="{{ $verificationToken }}"></div>
        <div>
            <p><strong>Authenticité vérifiable par QR</strong></p>
                        <p>Scannez le code avec l’appareil photo de votre téléphone.</p>
            <p data-local-origin-notice hidden>Pour un scan depuis un autre appareil, ouvrez Botangi avec l’adresse LAN ou Cloudflare avant d’imprimer.</p>
            <p>Référence : {{ $payment->receipt_no }}</p>
        </div>
    </div>
    <div class="footer">
        <p class="thanks">Merci pour votre confiance !</p>
        <p>Conservez ce reçu. Écriture enregistrée dans Botangi.</p>
        <p class="printed">Imprimé le {{ now()->timezone('Africa/Kinshasa')->format('d/m/Y H:i') }}</p>
        <p class="brand">Botangi — Gestion scolaire</p>
    </div>

    <button class="print" onclick="window.print()">Imprimer le reçu</button>
</body>
</html>
