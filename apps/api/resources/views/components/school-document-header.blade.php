@props(['etablissement'])

@php
    $logoDataUri = null;
    $sealDataUri = null;
    $logoPath = $etablissement->logo_path;

    if ($logoPath && \Illuminate\Support\Facades\Storage::disk('public')->exists($logoPath)) {
        $absolutePath = \Illuminate\Support\Facades\Storage::disk('public')->path($logoPath);
        $contents = @file_get_contents($absolutePath);

        if ($contents !== false) {
            $mimeType = mime_content_type($absolutePath) ?: 'image/png';
            $logoDataUri = 'data:'.$mimeType.';base64,'.base64_encode($contents);
        }
    }

    $sealPath = $etablissement->cachet_signature_path;
    if ($sealPath && \Illuminate\Support\Facades\Storage::disk('public')->exists($sealPath)) {
        $absoluteSealPath = \Illuminate\Support\Facades\Storage::disk('public')->path($sealPath);
        $sealContents = @file_get_contents($absoluteSealPath);
        if ($sealContents !== false) {
            $sealMimeType = mime_content_type($absoluteSealPath) ?: 'image/png';
            $sealDataUri = 'data:'.$sealMimeType.';base64,'.base64_encode($sealContents);
        }
    }

    $profile = $etablissement->relationLoaded('schoolProfiles')
        ? $etablissement->schoolProfiles->first()
        : $etablissement->schoolProfiles()->latest('id')->first();
@endphp

<div style="width:100%; margin:0 0 5px; padding:0 0 5px; border-bottom:1px dashed #111; text-align:center; color:#000;">
    @if ($logoDataUri)
        <img src="{{ $logoDataUri }}" alt="Logo {{ $etablissement->name }}" style="display:block; width:24mm; height:18mm; margin:0 auto 3px; object-fit:contain;">
    @endif
    <div style="font-size:1.2em; font-weight:700; text-transform:uppercase; overflow-wrap:anywhere;">{{ $etablissement->name }}</div>
    @if ($etablissement->devise_slogan ?: $etablissement->motto)<div style="margin-top:2px; font-style:italic;">{{ $etablissement->devise_slogan ?: $etablissement->motto }}</div>@endif
    @if ($etablissement->proved_sous_division || $etablissement->statut_tutelle || $etablissement->education_authority || $etablissement->reseau || $profile?->management_network)
        <div style="margin-top:2px;">{{ collect([$etablissement->proved_sous_division, $etablissement->statut_tutelle, $etablissement->education_authority, $etablissement->reseau ?: $profile?->management_network])->filter()->join(' · ') }}</div>
    @endif
    @if ($etablissement->address)<div style="margin-top:2px;">{{ $etablissement->address }}</div>@endif
    @if ($etablissement->telephone || $etablissement->telephone_secondaire || $etablissement->email)
        <div style="margin-top:2px;">{{ collect([$etablissement->telephone, $etablissement->telephone_secondaire, $etablissement->email])->filter()->join(' · ') }}</div>
    @endif
    @if ($etablissement->zone_sante)<div style="margin-top:2px;">Zone de santé : {{ $etablissement->zone_sante }}</div>@endif
    @if ($etablissement->approval_number || $etablissement->secope_number)
        <div style="margin-top:2px;">
            @if ($etablissement->approval_number) Agrément : {{ $etablissement->approval_number }} @endif
            @if ($etablissement->secope_number) · SECOPE : {{ $etablissement->secope_number }} @endif
        </div>
    @endif
    @if ($etablissement->directeur_nom || $etablissement->director?->name)
        <div style="margin-top:3px;">Chef d’établissement : {{ $etablissement->directeur_nom ?: $etablissement->director?->name }}</div>
    @endif
    @if ($sealDataUri)
        <img src="{{ $sealDataUri }}" alt="Cachet et signature" style="display:block; max-width:32mm; max-height:18mm; margin:4px auto 0; object-fit:contain;">
    @endif
</div>
