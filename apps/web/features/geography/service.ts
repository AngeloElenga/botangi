import { apiClient } from '@/lib/api/client'

export interface GeographyOption {
  id: string
  name: string
  kind?: 'ville' | 'cite'
  district?: string | null
}

interface GeographyCollection {
  data: Array<Omit<GeographyOption, 'id'> & { id: string | number }>
}

function mapCollection(response: GeographyCollection): GeographyOption[] {
  if (!Array.isArray(response?.data)) {
    throw new Error('Le référentiel géographique reçu est invalide. Réessayez plus tard.')
  }

  return response.data.map((item) => ({ ...item, id: String(item.id) }))
}

export const geographyService = {
  async provinces(): Promise<GeographyOption[]> {
    return mapCollection(await apiClient.get<GeographyCollection>('/v1/geo/provinces'))
  },

  async cities(provinceId: string): Promise<GeographyOption[]> {
    return mapCollection(await apiClient.get<GeographyCollection>('/v1/geo/cities', { query: { province_id: provinceId } }))
  },

  async communes(cityId: string): Promise<GeographyOption[]> {
    return mapCollection(await apiClient.get<GeographyCollection>('/v1/geo/communes', { query: { city_id: cityId } }))
  },

  async quartiers(communeId: string): Promise<GeographyOption[]> {
    return mapCollection(await apiClient.get<GeographyCollection>(`/v1/geo/communes/${communeId}/quartiers`))
  },
}

export interface EstablishmentLocationInput {
  province_id: string | null
  city_id: string | null
  commune_id: string | null
  quartier_id: string | null
  locality: string | null
  commune_name: string | null
  quartier_name: string | null
  address: string | null
}

export interface EstablishmentLocationDraft {
  provinceId: string
  cityId: string
  communeId: string
  quartierId: string
  locality: string
  communeName: string
  quartierName: string
  address: string
}

export const emptyEstablishmentLocationDraft: EstablishmentLocationDraft = {
  provinceId: '', cityId: '', communeId: '', quartierId: '',
  locality: '', communeName: '', quartierName: '', address: '',
}

export function toEstablishmentLocationInput(draft: EstablishmentLocationDraft): EstablishmentLocationInput {
  return {
    province_id: draft.provinceId || null,
    city_id: draft.cityId || null,
    commune_id: draft.communeId || null,
    quartier_id: draft.quartierId || null,
    locality: draft.locality.trim() || null,
    commune_name: draft.communeName.trim() || null,
    quartier_name: draft.quartierName.trim() || null,
    address: draft.address.trim() || null,
  }
}
