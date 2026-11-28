from __future__ import annotations

import asyncio
import unicodedata
from typing import Any

import httpx
from pydantic import BaseModel

from app.core.config import settings

# Mapeamento completo de nichos brasileiros -> termos Nominatim + tags Overpass OSM
OSM_NICHE_CONFIG: dict[str, dict[str, list[str]]] = {
    "odonto": {
        "synonyms": ["dentista", "odontologia", "clinica odontologica", "implante", "ortodontia"],
        "tags": [('amenity', 'dentist'), ('healthcare', 'dentist')],
    },
    "dentista": {
        "synonyms": ["dentist", "odontologia", "clinica odontologica", "consultorio odontologico"],
        "tags": [('amenity', 'dentist'), ('healthcare', 'dentist')],
    },
    "clinica": {
        "synonyms": ["clinica medica", "centro medico", "policlinica", "consultorio", "saude"],
        "tags": [('amenity', 'clinic'), ('amenity', 'doctors'), ('healthcare', 'clinic'), ('healthcare', 'doctor')],
    },
    "medic": {
        "synonyms": ["clinica medica", "consultorio medico", "centro medico", "especialidades"],
        "tags": [('amenity', 'clinic'), ('amenity', 'doctors'), ('healthcare', 'doctor')],
    },
    "estetica": {
        "synonyms": ["clinica de estetica", "estetica facial", "harmonizacao", "depilacao", "biomedicina estetica", "spa"],
        "tags": [('shop', 'beauty'), ('leisure', 'spa'), ('healthcare', 'beauty'), ('shop', 'hairdresser')],
    },
    "salao": {
        "synonyms": ["salao de beleza", "cabeleireiro", "barbearia", "studio beleza", "manicure"],
        "tags": [('shop', 'hairdresser'), ('shop', 'beauty')],
    },
    "barbearia": {
        "synonyms": ["barbearia", "barber shop", "cabeleireiro masculino"],
        "tags": [('shop', 'hairdresser')],
    },
    "advocacia": {
        "synonyms": ["escritorio de advocacia", "advogado", "advogados associados"],
        "tags": [('office', 'lawyer')],
    },
    "advogado": {
        "synonyms": ["advogado", "advocacia", "escritorio juridico"],
        "tags": [('office', 'lawyer')],
    },
    "contabil": {
        "synonyms": ["contabilidade", "contador", "escritorio contabil", "assessoria contabil"],
        "tags": [('office', 'accountant')],
    },
    "imob": {
        "synonyms": ["imobiliaria", "corretor de imoveis", "negocios imobiliarios", "construtora"],
        "tags": [('office', 'estate_agent')],
    },
    "restaurante": {
        "synonyms": ["restaurante", "bistro", "churrascaria", "cantina", "gastronomia"],
        "tags": [('amenity', 'restaurant')],
    },
    "pizzaria": {
        "synonyms": ["pizzaria", "pizza", "cantina italiana"],
        "tags": [('amenity', 'restaurant'), ('cuisine', 'pizza')],
    },
    "hamburgueria": {
        "synonyms": ["hamburgueria", "burger", "lanchonete"],
        "tags": [('amenity', 'fast_food'), ('amenity', 'restaurant')],
    },
    "academia": {
        "synonyms": ["academia", "crossfit", "fitness", "studio funcional", "pilates"],
        "tags": [('leisure', 'fitness_centre'), ('leisure', 'sports_centre')],
    },
    "pilates": {
        "synonyms": ["studio pilates", "fisioterapia", "pilates", "reabilitacao"],
        "tags": [('leisure', 'fitness_centre'), ('healthcare', 'physiotherapist')],
    },
    "fisioterapia": {
        "synonyms": ["fisioterapia", "clinica fisioterapia", "quiropraxia", "pilates"],
        "tags": [('healthcare', 'physiotherapist'), ('healthcare', 'rehabilitation')],
    },
    "psicolog": {
        "synonyms": ["psicologo", "clinica psicologia", "terapia", "psicoterapia"],
        "tags": [('healthcare', 'psychotherapist'), ('amenity', 'doctors')],
    },
    "auto": {
        "synonyms": ["oficina mecanica", "auto center", "centro automotivo", "funilaria", "estetica automotiva"],
        "tags": [('shop', 'car_repair'), ('shop', 'car'), ('shop', 'tyres')],
    },
    "mecanica": {
        "synonyms": ["oficina mecanica", "auto eletrica", "centro automotivo"],
        "tags": [('shop', 'car_repair')],
    },
    "pet": {
        "synonyms": ["pet shop", "clinica veterinaria", "veterinario", "banho e tosa"],
        "tags": [('shop', 'pet'), ('amenity', 'veterinary')],
    },
    "veterin": {
        "synonyms": ["clinica veterinaria", "hospital veterinario", "pet shop"],
        "tags": [('amenity', 'veterinary'), ('shop', 'pet')],
    },
    "energia": {
        "synonyms": ["energia solar", "fotovoltaica", "engenharia eletrica", "solar"],
        "tags": [('office', 'energy_supplier'), ('office', 'company')],
    },
    "solar": {
        "synonyms": ["energia solar", "placas solares", "engenharia solar"],
        "tags": [('office', 'company'), ('office', 'engineer')],
    },
    "arquitetura": {
        "synonyms": ["escritorio arquitetura", "arquiteto", "design de interiores", "construtora"],
        "tags": [('office', 'architect'), ('office', 'construction_company')],
    },
    "otica": {
        "synonyms": ["otica", "relojoaria", "oculos"],
        "tags": [('shop', 'optician')],
    },
    "farmacia": {
        "synonyms": ["farmacia", "drogaria", "farmacia de manipulacao"],
        "tags": [('amenity', 'pharmacy'), ('healthcare', 'pharmacy')],
    },
    "padaria": {
        "synonyms": ["padaria", "panificadora", "confeitaria"],
        "tags": [('shop', 'bakery'), ('amenity', 'cafe')],
    },
    "hotel": {
        "synonyms": ["hotel", "pousada", "hospedagem"],
        "tags": [('tourism', 'hotel'), ('tourism', 'guest_house')],
    },
    "escola": {
        "synonyms": ["escola", "colegio", "curso de idiomas", "treinamento"],
        "tags": [('amenity', 'school'), ('amenity', 'language_school')],
    },
    "loja": {
        "synonyms": ["loja", "comercio", "boutique", "showroom"],
        "tags": [('shop', 'clothes'), ('shop', 'furniture'), ('shop', 'department_store')],
    },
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


def _normalize_text(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text or "")
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower().strip()


def _compute_opportunities(
    website_url: str,
    rating: float | None,
    reviews_count: int,
) -> list[str]:
    flags: list[str] = []
    if not website_url.strip():
        flags.append("Sem site próprio")
    if reviews_count < 15:
        flags.append("Poucas avaliações")
    if rating is not None and rating < 4.2:
        flags.append("Nota abaixo de 4.2")
    return flags


def _match_niche_config(niche: str) -> tuple[list[str], list[tuple[str, str]]]:
    norm = _normalize_text(niche)
    synonyms: list[str] = []
    tags: list[tuple[str, str]] = []
    for key, cfg in OSM_NICHE_CONFIG.items():
        if key in norm or any(key in w for w in norm.split()):
            for s in cfg["synonyms"]:
                if s not in synonyms:
                    synonyms.append(s)
            for t in cfg["tags"]:
                if t not in tags:
                    tags.append(t)
    return synonyms, tags


def _build_osm_queries(niche: str, city: str) -> list[str]:
    clean_niche = niche.strip() or "clinica"
    clean_city = city.strip().split(",")[0].strip() or "Campinas"
    synonyms, _ = _match_niche_config(clean_niche)

    queries = [f"{clean_niche} {clean_city}"]
    # Se o nicho tem mais de uma palavra (ex: "clinica odontologica"), tenta também termos base
    words = [w for w in clean_niche.split() if len(w) > 3]
    for w in words[:2]:
        q = f"{w} {clean_city}"
        if q not in queries:
            queries.append(q)

    for syn in synonyms:
        q = f"{syn} {clean_city}"
        if q not in queries:
            queries.append(q)
    return queries[:7]


async def _geocode_city_bbox(client: httpx.AsyncClient, city: str) -> tuple[float, float, float, float] | None:
    clean_city = city.strip()
    if not clean_city:
        return None
    try:
        resp = await client.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": f"{clean_city}, Brasil",
                "format": "jsonv2",
                "limit": 1,
                "countrycodes": "br",
            },
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        if not data:
            return None
        bbox = data[0].get("boundingbox")
        if not bbox or len(bbox) != 4:
            return None
        south, north, west, east = (float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3]))
        # Expande minimamente cidades pequenas para capturar bairros comerciais próximos
        if abs(north - south) < 0.08:
            south -= 0.04
            north += 0.04
        if abs(east - west) < 0.08:
            west -= 0.04
            east += 0.04
        return (south, north, west, east)
    except Exception:
        return None


async def _query_overpass_pois(
    client: httpx.AsyncClient,
    niche: str,
    city: str,
    bbox: tuple[float, float, float, float],
    tags: list[tuple[str, str]],
) -> list[PlaceCandidate]:
    south, north, west, east = bbox
    niche_norm = _normalize_text(niche)
    niche_tokens = [w for w in niche_norm.split() if len(w) >= 4]
    tag_clauses: list[str] = []

    for k, v in tags[:6]:
        tag_clauses.append(f'node["{k}"="{v}"]({south},{west},{north},{east});')
        tag_clauses.append(f'way["{k}"="{v}"]({south},{west},{north},{east});')

    # Também busca por regex no nome (ex: "odont", "estetica", etc.) dentro de estabelecimentos com nome
    if niche_tokens:
        kw = niche_tokens[0][:8]
        tag_clauses.append(
            f'node["name"~"{kw}",i]["shop"]({south},{west},{north},{east});'
        )
        tag_clauses.append(
            f'node["name"~"{kw}",i]["amenity"]({south},{west},{north},{east});'
        )
        tag_clauses.append(
            f'node["name"~"{kw}",i]["office"]({south},{west},{north},{east});'
        )
        tag_clauses.append(
            f'node["name"~"{kw}",i]["healthcare"]({south},{west},{north},{east});'
        )

    if not tag_clauses:
        return []

    overpass_ql = f"[out:json][timeout:14];({''.join(tag_clauses)});out center 60;"

    endpoints = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
    ]
    elements: list[dict[str, Any]] = []
    for endpoint in endpoints:
        try:
            resp = await client.post(endpoint, data={"data": overpass_ql}, timeout=14.0)
            if resp.status_code == 200:
                elements = resp.json().get("elements", [])
                if elements:
                    break
        except Exception:
            continue

    results: list[PlaceCandidate] = []
    seen: set[str] = set()
    city_label = city.strip() or "Brasil"

    for el in elements:
        tags_map = el.get("tags") or {}
        name = str(tags_map.get("name") or "").strip()
        if not name or len(name) < 3:
            continue
        lower_name = name.lower()
        if lower_name.startswith(("rua ", "avenida ", "av. ", "praça ", "ubs ", "upa ", "hospital municipal")):
            continue
        norm_name = _normalize_text(name)
        if norm_name in seen:
            continue
        seen.add(norm_name)

        website = str(
            tags_map.get("website")
            or tags_map.get("contact:website")
            or tags_map.get("url")
            or ""
        ).strip()
        phone = str(
            tags_map.get("phone")
            or tags_map.get("contact:phone")
            or tags_map.get("contact:whatsapp")
            or tags_map.get("mobile")
            or ""
        ).strip()

        resolved_city = str(
            tags_map.get("addr:city")
            or tags_map.get("addr:suburb")
            or city_label
        ).strip()
        if resolved_city != city_label and city_label:
            resolved_city = f"{resolved_city} ({city_label.split(',')[0].strip()})"

        results.append(
            PlaceCandidate(
                company_name=name,
                niche=niche.strip() or "Negócio Local",
                city=resolved_city,
                phone=phone,
                website_url=website,
                google_rating=None,
                reviews_count=0,
                opportunities=_compute_opportunities(website, None, 0),
            )
        )
        if len(results) >= 35:
            break
    return results


async def _search_openstreetmap(niche: str, city: str) -> list[PlaceCandidate]:
    queries = _build_osm_queries(niche, city)
    _, osm_tags = _match_niche_config(niche)
    seen_names: set[str] = set()
    candidates: list[PlaceCandidate] = []
    excluded_categories = {"highway", "boundary", "place", "railway", "waterway", "natural", "landuse"}

    async with httpx.AsyncClient(
        timeout=12.0,
        headers={"User-Agent": "AgencyOS/1.2 (lead-discovery-radar)"},
    ) as client:
        bbox = await _geocode_city_bbox(client, city)

        # Executa Overpass + Nominatim em paralelo para máxima quantidade de empresas reais
        overpass_task = (
            _query_overpass_pois(client, niche, city, bbox, osm_tags)
            if bbox is not None
            else asyncio.sleep(0, result=[])
        )

        async def _run_nominatim_queries() -> list[dict[str, Any]]:
            all_items: list[dict[str, Any]] = []
            viewbox_param = (
                f"{bbox[2]},{bbox[0]},{bbox[3]},{bbox[1]}" if bbox is not None else None
            )
            for idx, q in enumerate(queries):
                params: dict[str, Any] = {
                    "q": q,
                    "format": "jsonv2",
                    "extratags": 1,
                    "addressdetails": 1,
                    "countrycodes": "br",
                    "limit": 25,
                }
                if viewbox_param:
                    params["viewbox"] = viewbox_param
                    params["bounded"] = 1 if idx < 3 else 0
                try:
                    resp = await client.get(
                        "https://nominatim.openstreetmap.org/search",
                        params=params,
                    )
                    if resp.status_code == 200:
                        batch = resp.json()
                        if isinstance(batch, list):
                            all_items.extend(batch)
                    if len(all_items) >= 45:
                        break
                    await asyncio.sleep(0.25)
                except Exception:
                    continue
            return all_items

        overpass_candidates, nominatim_items = await asyncio.gather(
            overpass_task,
            _run_nominatim_queries(),
        )

        for cand in overpass_candidates:
            key = _normalize_text(cand.company_name)
            if key and key not in seen_names:
                seen_names.add(key)
                candidates.append(cand)

        for item in nominatim_items:
            category = str(item.get("category") or "")
            if category in excluded_categories:
                continue
            name = str(item.get("name") or "").strip()
            if not name or len(name) < 3:
                continue
            if name.lower().startswith(("rua ", "avenida ", "av. ", "praça ", "ubs ", "upa ")):
                continue
            key = _normalize_text(name)
            if key in seen_names:
                continue
            seen_names.add(key)

            extratags = item.get("extratags") or {}
            website = str(
                extratags.get("website")
                or extratags.get("contact:website")
                or extratags.get("url")
                or ""
            ).strip()
            phone = str(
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
            state_code = str(addr.get("ISO3166-2-lvl4") or "").replace("BR-", "")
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
            if len(candidates) >= 40:
                break

    return candidates


async def search_local_businesses(niche: str, city: str) -> PlacesSearchResponse:
    query = f"{niche.strip()} em {city.strip()}".strip()

    # 1. Google Places API (até 40 empresas reais com 2 páginas se houver GOOGLE_PLACES_API_KEY)
    if settings.google_places_api_key:
        url = "https://places.googleapis.com/v1/places:searchText"
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": settings.google_places_api_key,
            "X-Goog-FieldMask": (
                "places.displayName,places.formattedAddress,places.nationalPhoneNumber,"
                "places.websiteUri,places.rating,places.userRatingCount,nextPageToken"
            ),
        }
        results: list[PlaceCandidate] = []
        seen: set[str] = set()
        page_token: str | None = None

        async with httpx.AsyncClient(timeout=15.0) as client:
            for _ in range(2):
                payload: dict[str, Any] = {
                    "textQuery": query,
                    "languageCode": "pt-BR",
                    "maxResultCount": 20,
                }
                if page_token:
                    payload["pageToken"] = page_token
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()

                for place in data.get("places", []):
                    name = (place.get("displayName") or {}).get("text", "").strip()
                    if not name:
                        continue
                    key = _normalize_text(name)
                    if key in seen:
                        continue
                    seen.add(key)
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
                page_token = data.get("nextPageToken")
                if not page_token:
                    break
                await asyncio.sleep(1.0)

        return PlacesSearchResponse(is_mock=False, query=query, results=results)

    # 2. Busca Real Gratuita Combinada: OpenStreetMap Overpass API + Nominatim (até 40 empresas reais)
    osm_results = await _search_openstreetmap(niche, city)
    if osm_results:
        return PlacesSearchResponse(
            is_mock=False,
            query=f"{query} (OpenStreetMap Overpass + Nominatim)",
            results=osm_results,
        )

    return PlacesSearchResponse(is_mock=False, query=query, results=[])
