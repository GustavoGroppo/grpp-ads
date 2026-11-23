from __future__ import annotations

import httpx
from pydantic import BaseModel
from app.core.config import settings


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


def _compute_opportunities(website_url: str, rating: float | None, reviews_count: int) -> list[str]:
    flags: list[str] = []
    if not website_url.strip():
        flags.append("Sem site")
    if reviews_count < 15:
        flags.append("Poucas avaliações")
    if rating is not None and rating < 4.2:
        flags.append("Nota abaixo de 4.2")
    return flags


async def search_local_businesses(niche: str, city: str) -> PlacesSearchResponse:
    query = f"{niche.strip()} em {city.strip()}".strip()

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

    # Fallback isolado em Modo Mock quando GOOGLE_PLACES_API_KEY não está configurada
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
        {
            "company_name": f"{niche_label.title()} & Cia {city_label.split(',')[0]}",
            "phone": "(11) 99104-5520",
            "website_url": "https://empresaexemplo.com.br",
            "google_rating": 4.9,
            "reviews_count": 118,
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
