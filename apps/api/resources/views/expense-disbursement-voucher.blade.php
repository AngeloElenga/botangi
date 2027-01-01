<!doctype html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Bon de sortie BS-{{ str_pad((string) $payment->getKey(), 6, '0', STR_PAD_LEFT) }}</title>
    <style>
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

        body {
            width: 64mm;
            margin: 0 auto;
            padding: 2mm 0 4mm;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            text-align: center; /* centre le bouton .print */
        }

        p { margin: 2px 0; overflow-wrap: anywhere; }
        h1, h2 { margin: 0; }

        .header,
        .meta,
        .section-title,
        .description,
        .amounts,
        .rate,
        .signatures,
        .verification,
        .footer {
            text-align: left;
        }

        /* ---------- EN-TÊTE ---------- */
        .header {
            text-align: center;
            border-bottom: 1px dashed #111;
            padding-bottom: 5px;
            margin-bottom: 5px;
        }
        .header .school {
            margin: 0 0 2px;
            font-size: 1.25em;
            font-weight: 700;
            text-transform: uppercase;
            overflow-wrap: anywhere;
        }
        .header .address {
            margin: 0;
            font-size: 0.95em;
        }
        .header .title {
            margin: 3px 0 2px;
            font-size: 1.05em;
            font-weight: 800;
            text-transform: uppercase;
            overflow-wrap: anywhere;
        }
        .header .reference {
            margin: 3px 0 0;
            font-weight: 700;
            font-size: 1.05em;
            overflow-wrap: anywhere;
        }

        hr.sep {
            border: 0;
            border-top: 1px dashed #111;
            margin: 5px 0;
        }

        /* ---------- MÉTADONNÉES ---------- */
        .meta {
            display: grid;
            grid-template-columns: 20mm 1fr;
            gap: 2px 4px;
            margin: 5px 0;
        }
        .meta .label {
            white-space: nowrap;
            font-weight: 400;
        }
        .meta .value {
            text-align: right;
            font-weight: 700;
            overflow-wrap: anywhere;
            word-break: break-word;
        }

        /* ---------- MOTIF + MONTANTS ---------- */
        .section-title {
            font-weight: 700;
            font-size: 0.98em;
            margin: 3px 0 2px;
            text-transform: uppercase;
        }
        .description {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            word-break: break-word;
            margin: 2px 0 4px;
        }
        .amounts {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4px;
            margin-top: 4px;
        }
        .amount {
            border: 1px solid #111;
            padding: 3px;
            font-size: 0.9em;
        }
        .amount .label {
            display: block;
            font-size: 0.85em;
        }
        .amount strong {
            display: block;
            margin-top: 2px;
            font-size: 1.05em;
            font-weight: 800;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        .rate {
            margin-top: 4px;
            font-size: 0.88em;
            overflow-wrap: anywhere;
        }

        /* ---------- SIGNATURES ---------- */
        .signatures {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
            margin-top: 8px;
            font-size: 0.85em;
        }
        .signature {
            border-top: 1px dotted #111;
            padding-top: 2px;
            text-align: center;
            min-height: 26px;
        }

        /* ---------- VÉRIFICATION QR ---------- */
        .verification {
            display: flex;
            align-items: center;
            gap: 3mm;
            margin-top: 6px;
            border-top: 1px dashed #111;
            padding-top: 5px;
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
        .verification p { margin: 1px 0; overflow-wrap: anywhere; }

        /* ---------- PIED DE PAGE ---------- */
        .footer {
            text-align: center;
            margin-top: 7px;
            font-size: 0.88em;
        }
        .footer .thanks { font-weight: 700; margin-bottom: 2px; }
        .footer .printed { font-size: 0.82em; margin-top: 3px; }
        .footer .brand { font-size: 0.78em; margin-top: 2px; }

        /* ---------- BOUTON ÉCRAN (noir élégant) ---------- */
        .print {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            margin: 18px auto 0;
            padding: 10px 18px;
            background: #0b0f14;
            color: #fff;
            border: 1px solid #0b0f14;
            border-radius: 10px;
            font: 600 13px/1 Arial, Helvetica, sans-serif;
            letter-spacing: 0.2px;
            cursor: pointer;
            box-shadow:
                0 1px 0 rgba(255,255,255,.12) inset,
                0 6px 16px rgba(0,0,0,.18);
            transition: transform .12s ease, box-shadow .12s ease, background .12s ease;
        }
        .print:hover {
            background: #111821;
            box-shadow:
                0 1px 0 rgba(255,255,255,.15) inset,
                0 10px 22px rgba(0,0,0,.24);
            transform: translateY(-1px);
        }
        .print:active { transform: translateY(0); box-shadow: 0 3px 10px rgba(0,0,0,.22); }
        .print:focus-visible {
            outline: 3px solid rgba(59,130,246,.45);
            outline-offset: 2px;
        }
        .print svg { width: 16px; height: 16px; stroke: #fff; }

        @media print {
            .print { display: none; }
        }
    </style>
</head>
<body>
    @php
        $expense = $payment->expense;
        $voucherReference = 'BS-'.str_pad((string) $payment->getKey(), 6, '0', STR_PAD_LEFT);
    @endphp

    <div class="header">
        <x-school-document-header :etablissement="$expense->establishment" />
        <h1 class="title">Bon de sortie de caisse</h1>
        <p class="reference">{{ $voucherReference }}</p>
    </div>

    <div class="meta">
        <span class="label">Dépense</span>
        <span class="value">{{ $expense->reference }}</span>

        <span class="label">Date de sortie</span>
        <span class="value">{{ $payment->paid_at?->timezone('Africa/Kinshasa')->format('d/m/Y H:i') }}</span>

        <span class="label">Rubrique</span>
        <span class="value">{{ $expense->category?->name ?? '—' }}</span>

        <span class="label">Caisse</span>
        <span class="value">{{ $payment->cashbox->name }} · {{ ['especes' => 'Espèces', 'banque' => 'Banque', 'mobile_money' => 'Mobile Money'][$payment->cashbox->channel] ?? $payment->cashbox->channel }}</span>

        <span class="label">Bénéficiaire</span>
        <span class="value">{{ $expense->beneficiary }}</span>

        <span class="label">Enregistré par</span>
        <span class="value">{{ $payment->recordedBy?->name ?? 'Utilisateur' }}</span>
    </div>

    <hr class="sep">

    <p class="section-title">Motif de la dépense</p>
    <p class="description">{{ $expense->description }}</p>

    <div class="amounts">
        <div class="amount">
            <span class="label">Montant sorti de la caisse</span>
            <strong>{{ number_format((float) $payment->amount_received, 2, ',', ' ') }} {{ $payment->currency_received }}</strong>
        </div>
        <div class="amount">
            <span class="label">Montant imputé à la dépense</span>
            <strong>{{ number_format((float) $payment->amount_applied, 2, ',', ' ') }} {{ $payment->currency_applied }}</strong>
        </div>
    </div>

    @if ($payment->exchange_rate)
        <p class="rate">Taux enregistré : 1 USD = {{ number_format((float) $payment->exchange_rate, 2, ',', ' ') }} CDF · {{ $payment->exchange_rate_date?->format('d/m/Y') }}</p>
    @endif

    <hr class="sep">

    <div class="signatures">
        <div class="signature">Préparé par le caissier</div>
        <div class="signature">Reçu par le bénéficiaire</div>
    </div>

    <div class="verification">
        <div class="qr" data-document-verification-token="{{ $verificationToken }}"></div>
        <div>
            <p><strong>Authenticité vérifiable par QR</strong></p>
            <p>Le QR permet de vérifier ce décaissement auprès de Botangi.</p>
            <p data-local-origin-notice hidden>Pour scanner depuis un autre appareil, utilisez l’adresse LAN ou le tunnel configuré pour Botangi.</p>
            <p>Document {{ $voucherReference }} · sortie enregistrée dans la caisse.</p>
        </div>
    </div>

    <div class="footer">
        <p class="thanks">Merci pour votre confiance !</p>
        <p>Conservez ce bon. Écriture enregistrée dans Botangi.</p>
        <p class="printed">Imprimé le {{ now()->timezone('Africa/Kinshasa')->format('d/m/Y H:i') }}</p>
        <p class="brand">Botangi — Gestion scolaire</p>
    </div>

    <button class="print" type="button" onclick="window.print()">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 9V3h12v6"/>
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
            <rect x="6" y="14" width="12" height="7" rx="1"/>
        </svg>
        Imprimer le bon de sortie
    </button>
</body>
</html>