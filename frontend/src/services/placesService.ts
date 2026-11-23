import { API_BASE_URL } from '../lib/supabase'
import type { PlaceCandidate, PlacesSearchResult } from '../types/agency'

function buildLocalMockResults(niche: string, city: string): PlacesSearchResult {
  const cleanNiche = niche.trim() || 'Serviços Locais'
  const cleanCity = city.trim() || 'São Paulo, SP'
  const titleNiche = cleanNiche.charAt(0).toUpperCase() + cleanNiche.slice(1)

  const candidates: PlaceCandidate[] = [
    {
      company_name: `${titleNiche} Essencial`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 98412-3301',
      website_url: '',
      google_rating: 4.8,
      reviews_count: 9,
      opportunities: ['Sem site', 'Poucas avaliações'],
    },
    {
      company_name: `Instituto ${titleNiche} Prime`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 97220-4190',
      website_url: 'https://institutoprime.com.br',
      google_rating: 4.1,
      reviews_count: 14,
      opportunities: ['Poucas avaliações', 'Nota abaixo de 4.2'],
    },
    {
      company_name: `Centro ${titleNiche} Nova Era`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 96331-8812',
      website_url: '',
      google_rating: 4.5,
      reviews_count: 6,
      opportunities: ['Sem site', 'Poucas avaliações'],
    },
    {
      company_name: `${titleNiche} Referência ${cleanCity.split(',')[0]}`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 99104-5520',
      website_url: 'https://referencialocal.com.br',
      google_rating: 4.9,
      reviews_count: 86,
      opportunities: [],
    },
  ]

  return {
    is_mock: true,
    query: `${cleanNiche} em ${cleanCity}`,
    results: candidates,
  }
}

export const placesService = {
  async searchBusinesses(niche: string, city: string): Promise<PlacesSearchResult> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/prospects/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ niche, city }),
        signal: AbortSignal.timeout(8000),
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      return (await response.json()) as PlacesSearchResult
    } catch {
      // Fallback isolado caso o backend FastAPI não esteja iniciado ainda
      return buildLocalMockResults(niche, city)
    }
  },
}
