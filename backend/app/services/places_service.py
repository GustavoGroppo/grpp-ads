from __future__ import annotations

import httpx
from pydantic import BaseModel
from app.core.config import settings

OSM_NICHE_SYNONYMS: dict[str, list[str]] = {
    "odonto": ["dentist", "odonto", "clinica odontologica"],
    "dentista": ["dentist", "odonto"],
    "clinica": ["clinic", "clinica"],
    "estetica": ["beauty", "estetica", "salao"],
    "advocacia": ["lawyer", "advocacia", "escritorio"],
    "advogado": ["lawyer", "advocacia"],
    "imob": ["estate_agent", "imobiliaria"],
    "restaurante": ["restaurant", "restaurante"],
    "academia": ["fitness_centre", "academia"],
    "auto": ["car_repair", "oficina", "auto center"],
}


class PlaceCandidate(BaseModel):
    company_name: str
    niche: str
    city: str
    phone: str = ""
    website_url: str = ""
    google_rating: float | None = None
    reviews_count: int = 0
    opportunities: list[str] = []


class PlacesSearchResponse(BaseModel):
    is_mock: bool
    query: str
    results: list[PlaceCandidate]


def _compute_opportunities(
    website_url: str,
    rating: float | None,
    reviews_count: int,
) -> list[str]:
    flags: list[str] = []
    if not website_url.strip():
        flags.append("Sem site")
    if reviews_count < 15:
        flags.append("Poucas avaliações")
    if rating is not None and rating < 4.2:
        flags.append("Nota abaixo de 4.2")
    return flags


def _build_osm_queries(niche: str, city: str) -> list[str]:
    clean_niche = niche.strip() or "clinica"
    clean_city = city.strip().split(",")[0].strip() or "Campinas"
    lower = clean_niche.lower()

    queries = [f"{clean_niche} {clean_city}"]
    for key, synonyms in OSM_NICHE_SYNONYMS.items():
        if key in lower:
            for syn in synonyms:
                q = f"{syn} {clean_city}"
                if q not in queries:
                    queries.append(q)
    return queries[:3]


async def _search_openstreetmap(niche: str, city: str) -> list[PlaceCandidate]:
    queries = _build_osm_queries(niche, city)
    seen_names: set[str] = set()
    candidates: list[PlaceCandidate] = []

    excluded_categories = {"highway", "boundary", "place", "railway", "waterway", "natural"}

    async with httpx.AsyncClient(
        timeout=8.0,
        headers={"User-Agent": "AgencyOS/1.0 (internal-lead-discovery)"},
    ) as client:
        for q in queries:
            try:
                resp = await client.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={
                        "q": q,
                        "format": "jsonv2",
                        "extratags": 1,
                        "addressdetails": 1,
                        "countrycodes": "br",
                        "limit": 15,
                    },
                )
                if resp.status_code != 200:
                    continue
                items = resp.json()
            except Exception:
                continue

            for item in items:
                category = str(item.get("category") or "")
                if category in excluded_categories:
                    continue
                name = str(item.get("name") or "").strip()
                if not name or name.lower().startswith(("rua ", "avenida ", "praça ", "ubs ")):
                    continue
                key = name.lower()
                if key in seen_names:
                    continue
                seen_names.add(key)

                extratags = item.get("extratags") or {}
                website = (
                    extratags.get("website")
                    or extratags.get("contact:website")
                    or extratags.get("url")
                    or ""
                ).strip()
                phone = (
                    extratags.get("phone")
                    or extratags.get("contact:phone")
                    or extratags.get("contact:whatsapp")
                    or ""
                ).strip()

                addr = item.get("address") or {}
                resolved_city = (
                    addr.get("city")
                    or addr.get("town")
                    or addr.get("municipality")
                    or city.strip()
                )
                state_code = addr.get("ISO3166-2-lvl4", "").replace("BR-", "")
                city_display = (
                    f"{resolved_city}, {state_code}"
                    if state_code and "," not in str(resolved_city)
                    else str(resolved_city)
                )

                candidates.append(
                    PlaceCandidate(
                        company_name=name,
                        niche=niche.strip() or "Negócio Local",
                        city=city_display,
                        phone=phone,
                        website_url=website,
                        google_rating=None,
                        reviews_count=0,
                        opportunities=_compute_opportunities(website, None, 0),
                    )
                )

                if len(candidates) >= 10:
                    return candidates

    return candidates


async def search_local_businesses(niche: str, city: str) -> PlacesSearchResponse:
    query = f"{niche.strip()} em {city.strip()}".strip()

    # 1. Google Places API (caso a chave GOOGLE_PLACES_API_KEY esteja configurada)
    if settings.google_places_api_key:
        url = "https://places.googleapis.com/v1/places:searchText"
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": settings.google_places_api_key,
            "X-Goog-FieldMask": (
                "places.displayName,places.formattedAddress,places.nationalPhoneNumber,"
                "places.websiteUri,places.rating,places.userRatingCount"
            ),
        }
        payload = {"textQuery": query, "languageCode": "pt-BR", "maxResultCount": 12}

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()

        results: list[PlaceCandidate] = []
        for place in data.get("places", []):
            name = (place.get("displayName") or {}).get("text", "").strip()
            if not name:
                continue
            website = place.get("websiteUri", "") or ""
            rating = place.get("rating")
            reviews = int(place.get("userRatingCount") or 0)
            results.append(
                PlaceCandidate(
                    company_name=name,
                    niche=niche.strip(),
                    city=city.strip(),
                    phone=place.get("nationalPhoneNumber", "") or "",
                    website_url=website,
                    google_rating=rating,
                    reviews_count=reviews,
                    opportunities=_compute_opportunities(website, rating, reviews),
                )
            )
        return PlacesSearchResponse(is_mock=False, query=query, results=results)

    # 2. Busca Real Gratuita via OpenStreetMap Nominatim (Sem API Key)
    osm_results = await _search_openstreetmap(niche, city)
    if osm_results:
        return PlacesSearchResponse(
            is_mock=False,
            query=f"{query} (OpenStreetMap Real)",
            results=osm_results,
        )

    # 3. Fallback Mock caso a cidade/nicho não retorne resultados no OSM ou esteja sem internet
    niche_label = niche.strip() or "Serviços Locais"
    city_label = city.strip() or "São Paulo, SP"
    mock_raw = [
        {
            "company_name": f"{niche_label.title()} Essencial",
            "phone": "(11) 98412-3301",
            "website_url": "",
            "google_rating": 4.8,
            "reviews_count": 9,
        },
        {
            "company_name": f"Instituto {niche_label.title()} Prime",
            "phone": "(11) 97220-4190",
            "website_url": "https://institutoprime.com.br",
            "google_rating": 4.1,
            "reviews_count": 14,
        },
        {
            "company_name": f"Centro {niche_label.title()} Nova Era",
            "phone": "(11) 96331-8812",
            "website_url": "",
            "google_rating": 4.5,
            "reviews_count": 6,
        },
    ]

    results = [
        PlaceCandidate(
            company_name=item["company_name"],
            niche=niche_label,
            city=city_label,
            phone=item["phone"],
            website_url=item["website_url"],
            google_rating=item["google_rating"],
            reviews_count=item["reviews_count"],
            opportunities=_compute_opportunities(
                item["website_url"], item["google_rating"], item["reviews_count"]
            ),
        )
        for item in mock_raw
    ]
    return PlacesSearchResponse(is_mock=True, query=query, results=results)
