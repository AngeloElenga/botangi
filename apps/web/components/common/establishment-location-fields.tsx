'use client'

import useSWR from 'swr'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { geographyService, type EstablishmentLocationDraft } from '@/features/geography/service'

export function EstablishmentLocationFields({
  value,
  onChange,
}: {
  value: EstablishmentLocationDraft
  onChange: (value: EstablishmentLocationDraft) => void
}) {
  const provinces = useSWR(['geo-provinces'], () => geographyService.provinces())
  const cities = useSWR(value.provinceId ? ['geo-cities', value.provinceId] : null, () => geographyService.cities(value.provinceId))
  const communes = useSWR(value.cityId ? ['geo-communes', value.cityId] : null, () => geographyService.communes(value.cityId))
  const quartiers = useSWR(value.communeId ? ['geo-quartiers', value.communeId] : null, () => geographyService.quartiers(value.communeId))

  const update = (patch: Partial<EstablishmentLocationDraft>) => onChange({ ...value, ...patch })

  return (
    <fieldset className="grid min-w-0 gap-3 sm:col-span-2 sm:grid-cols-2">
      <legend className="mb-1 text-sm font-medium">Localisation <span className="font-normal text-muted-foreground">(facultative)</span></legend>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="establishment-province">Province</Label>
        <Select
          value={value.provinceId}
          onValueChange={(provinceId) => update({ provinceId: provinceId ?? '', cityId: '', communeId: '', quartierId: '', locality: '', communeName: '', quartierName: '' })}
        >
          <SelectTrigger id="establishment-province" className="w-full"><SelectValue placeholder={provinces.isLoading ? 'Chargement…' : 'Choisir une province'} /></SelectTrigger>
          <SelectContent>{provinces.data?.map((province) => <SelectItem key={province.id} value={province.id}>{province.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {value.provinceId && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="establishment-city">Ville ou cité</Label>
          <Select
            value={value.cityId}
            onValueChange={(cityId) => update({ cityId: cityId ?? '', communeId: '', quartierId: '', locality: '', communeName: '', quartierName: '' })}
            disabled={cities.isLoading || !cities.data?.length}
          >
            <SelectTrigger id="establishment-city" className="w-full"><SelectValue placeholder={cities.isLoading ? 'Chargement…' : 'Choisir une ville ou cité'} /></SelectTrigger>
            <SelectContent>{cities.data?.map((city) => <SelectItem key={city.id} value={city.id}>{city.name}{city.kind === 'cite' ? ' · Cité' : ''}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}

      {value.provinceId && !value.cityId && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="establishment-locality">Autre ville, cité ou localité</Label>
          <Input id="establishment-locality" maxLength={150} value={value.locality} placeholder="Si absente de la liste" onChange={(event) => update({ locality: event.target.value })} />
        </div>
      )}

      {value.cityId && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="establishment-commune">Commune</Label>
          <Select
            value={value.communeId}
            onValueChange={(communeId) => update({ communeId: communeId ?? '', quartierId: '', communeName: '', quartierName: '' })}
            disabled={communes.isLoading || !communes.data?.length}
          >
            <SelectTrigger id="establishment-commune" className="w-full"><SelectValue placeholder={communes.isLoading ? 'Chargement…' : 'Choisir une commune'} /></SelectTrigger>
            <SelectContent>{communes.data?.map((commune) => <SelectItem key={commune.id} value={commune.id}>{commune.name}{commune.district ? ` · ${commune.district}` : ''}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}

      {value.cityId && !value.communeId && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="establishment-commune-name">Autre commune</Label>
          <Input id="establishment-commune-name" maxLength={150} value={value.communeName} placeholder="Si absente de la liste" onChange={(event) => update({ communeName: event.target.value })} />
        </div>
      )}

      {value.communeId && (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="establishment-quartier">Quartier</Label>
          {quartiers.data?.length ? (
            <Select value={value.quartierId} onValueChange={(quartierId) => update({ quartierId: quartierId ?? '', quartierName: '' })}>
              <SelectTrigger id="establishment-quartier" className="w-full"><SelectValue placeholder="Choisir un quartier" /></SelectTrigger>
              <SelectContent>{quartiers.data.map((quartier) => <SelectItem key={quartier.id} value={quartier.id}>{quartier.name}</SelectItem>)}</SelectContent>
            </Select>
          ) : (
            <Input id="establishment-quartier" maxLength={150} value={value.quartierName} placeholder="Nom du quartier" onChange={(event) => update({ quartierName: event.target.value })} />
          )}
        </div>
      )}

      {value.communeId && quartiers.data?.length ? (
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="establishment-other-quartier">Autre quartier</Label>
          <Input id="establishment-other-quartier" maxLength={150} value={value.quartierName} placeholder="Si absent de la liste" onChange={(event) => update({ quartierId: '', quartierName: event.target.value })} />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
        <Label htmlFor="establishment-address">Adresse détaillée</Label>
        <Input id="establishment-address" maxLength={255} value={value.address} placeholder="Avenue, numéro, repère…" onChange={(event) => update({ address: event.target.value })} />
      </div>
      {(provinces.error || cities.error || communes.error || quartiers.error) && (
        <p role="status" className="text-xs text-muted-foreground sm:col-span-2">Le référentiel n’a pas pu être chargé. Vous pouvez continuer sans localisation et compléter cette information plus tard.</p>
      )}
    </fieldset>
  )
}
