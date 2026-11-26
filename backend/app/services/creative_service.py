from __future__ import annotations

import base64
import ipaddress
import json
import socket
from typing import Literal
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel

from app.core.config import settings


class CreativeGenerationRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    tone_of_voice: str = "Consultivo, direto e focado em resultado."
    primary_color: str = "#3b82f6"
    secondary_color: str = "#18181b"
    accent_color: str = "#f4f4f5"
    type: Literal["image", "video"] = "image"
    format: Literal["feed", "stories_reels"] = "feed"
    objective: str = "Captação de Leads no WhatsApp"
    custom_topic: str = ""


class ReelsScene(BaseModel):
    time_range: str
    visual: str
    narration: str
    on_screen_text: str


class CreativeGenerationResponse(BaseModel):
    is_mock_ai: bool
    type: Literal["image", "video"]
    format: Literal["feed", "stories_reels"]
    headline: str
    subheadline: str
    cta_text: str
    caption: str
    hashtags: list[str]
    prompt_used: str
    visual_prompt: str = ""
    reels_scenes: list[ReelsScene] = []


class PhotoGenerateRequest(BaseModel):
    client_name: str = ""
    niche: str = ""
    topic: str = ""
    visual_prompt: str = ""
    style_preset: Literal["studio", "environment", "macro", "specialist"] = "studio"
    format: Literal["feed", "stories_reels"] = "feed"


class PhotoGenerateResponse(BaseModel):
    configured: bool
    provider: str = ""
    data_url: str = ""
    prompt_used: str = ""
    error: str = ""


class StockPhotoSearchRequest(BaseModel):
    query: str
    orientation: Literal["square", "portrait"] = "square"


class StockPhotoItem(BaseModel):
    id: str
    title: str
    photographer: str
    source: str
    thumb_url: str
    full_url: str


class StockPhotoSearchResponse(BaseModel):
    source: str
    query: str
    photos: list[StockPhotoItem]
    needs_key: bool = False
    error: str = ""


class ProxyImageRequest(BaseModel):
    url: str


class ProxyImageResponse(BaseModel):
    data_url: str


def _build_editorial_photo_prompt(
    niche: str,
    topic: str,
    custom_visual_prompt: str,
    style_preset: str,
) -> str:
    if custom_visual_prompt.strip():
        base_subject = custom_visual_prompt.strip()
    else:
        subject_text = topic.strip() or niche.strip() or "modern premium business service"
        style_directives = {
            "studio": f"high-end commercial studio photography representing {subject_text}, dark moody luxury background, soft directional rim lighting",
            "environment": f"authentic modern upscale business interior for {subject_text}, architectural lighting, warm refined atmosphere, clean composition",
            "macro": f"cinematic macro close-up photography showing premium craftsmanship and detail in {subject_text}, shallow depth of field f/1.8 bokeh",
            "specialist": f"editorial portrait of confident specialist working with client in modern {subject_text} studio, natural smile, soft magazine lighting",
        }
        base_subject = style_directives.get(style_preset, style_directives["studio"])

    return (
        f"{base_subject}. "
        "Shot on Canon EOS R5 85mm f/1.8 lens, ultra sharp commercial advertising photography, "
        "rich contrast, balanced clean negative space in the lower third for typography overlay. "
        "Strictly NO text, NO words, NO logos, NO watermarks, NO letters inside the image."
    )


def _extract_json_block(raw: str) -> dict | None:
    text = raw.strip()
    if "```" in text:
        for chunk in text.split("```"):
            candidate = chunk.strip()
            if candidate.startswith("json"):
                candidate = candidate[4:].strip()
            if candidate.startswith("{"):
                text = candidate
                break
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end <= start:
        return None
    try:
        parsed = json.loads(text[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


async def generate_creative_concept(
    req: CreativeGenerationRequest,
) -> CreativeGenerationResponse:
    topic = req.custom_topic.strip() or req.niche.strip() or "Atendimento Especializado"
    prompt_used = (
        f"Cliente: {req.client_name} | Nicho: {req.niche} | Formato: {req.format} ({req.type}) | "
        f"Objetivo: {req.objective} | Tema: {topic} | Tom: {req.tone_of_voice}"
    )

    visual_prompt = (
        f"Commercial editorial photography for {req.niche or 'local premium service'} focused on {topic}, "
        "clean luxury studio lighting, shallow depth of field, zero text"
    )

    if req.type == "video":
        headline = f"3 sinais de que você precisa de {topic.lower()} agora"
        subheadline = f"Método exclusivo {req.client_name} com agendamento rápido."
        cta_text = "Falar no WhatsApp"
        scenes = [
            ReelsScene(
                time_range="00s - 03s (Gancho)",
                visual="Close dinâmico no especialista ou ambiente premium da empresa com corte rápido.",
                narration=f"Você sabia que a maioria das pessoas adia procurar {topic.lower()} até o problema dobrar de tamanho?",
                on_screen_text=f"Não ignore isso em {req.niche}",
            ),
            ReelsScene(
                time_range="03s - 10s (Problema & Autoridade)",
                visual="B-roll mostrando o atendimento/processo na prática com iluminação limpa.",
                narration=f"Aqui na {req.client_name}, nós estruturamos um diagnóstico rápido para resolver isso com segurança e sem perda de tempo.",
                on_screen_text=f"Por que escolher a {req.client_name}?",
            ),
            ReelsScene(
                time_range="10s - 15s (CTA Direto)",
                visual="Especialista apontando para o botão inferior + tela final com logo e paleta da marca.",
                narration="Toque no botão abaixo agora mesmo e fale direto com a nossa equipe pelo WhatsApp.",
                on_screen_text="Agende pelo WhatsApp ↓",
            ),
        ]
    else:
        headline = f"Padrão superior em {topic}"
        subheadline = f"Atendimento personalizado na {req.client_name} com foco total no seu resultado."
        cta_text = "Agendar Atendimento →"
        scenes = []

    caption = (
        f"{headline}.\n\n"
        f"Na {req.client_name}, unimos atendimento próximo e alta especialização em {req.niche.lower() or 'nosso segmento'} "
        f"para entregar o resultado que você procura.\n\n"
        f"👉 {cta_text} clicando no botão abaixo ou no link da bio."
    )

    clean_tag = "".join(ch for ch in (req.niche or "negociolocal").lower() if ch.isalnum()) or "negociolocal"
    client_tag = "".join(ch for ch in req.client_name.lower() if ch.isalnum()) or "marca"
    hashtags = [f"#{clean_tag}", f"#{client_tag}", "#qualidade"]

    if settings.gemini_api_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            ai_prompt = (
                "Você é diretor de arte e copywriter sênior de anúncios de alta conversão (Meta Ads / Instagram).\n"
                f"Contexto: {prompt_used}\n\n"
                "Retorne APENAS um JSON válido com estas chaves exatas:\n"
                "{\n"
                '  "headline": "Título curto e forte de no máximo 7 palavras em PT-BR",\n'
                '  "subheadline": "Subtítulo complementar de no máximo 14 palavras em PT-BR",\n'
                '  "cta_text": "Botão curto de ação (ex: Agendar pelo WhatsApp)",\n'
                '  "caption": "Legenda pronta para Instagram com até 4 linhas em PT-BR",\n'
                '  "visual_prompt": "Detailed English commercial studio photography prompt (no text/letters in image)"\n'
                "}"
            )
            resp = client.models.generate_content(
                model=settings.gemini_model,
                contents=ai_prompt,
            )
            parsed = _extract_json_block(resp.text or "")
            if parsed:
                return CreativeGenerationResponse(
                    is_mock_ai=False,
                    type=req.type,
                    format=req.format,
                    headline=str(parsed.get("headline") or headline).strip(),
                    subheadline=str(parsed.get("subheadline") or subheadline).strip(),
                    cta_text=str(parsed.get("cta_text") or cta_text).strip(),
                    caption=str(parsed.get("caption") or caption).strip(),
                    hashtags=hashtags,
                    prompt_used=prompt_used,
                    visual_prompt=str(parsed.get("visual_prompt") or visual_prompt).strip(),
                    reels_scenes=scenes,
                )
        except Exception:
            pass

    return CreativeGenerationResponse(
        is_mock_ai=True,
        type=req.type,
        format=req.format,
        headline=headline,
        subheadline=subheadline,
        cta_text=cta_text,
        caption=caption,
        hashtags=hashtags,
        prompt_used=prompt_used,
        visual_prompt=visual_prompt,
        reels_scenes=scenes,
    )


async def generate_creative_photo(req: PhotoGenerateRequest) -> PhotoGenerateResponse:
    final_prompt = _build_editorial_photo_prompt(
        niche=req.niche,
        topic=req.topic,
        custom_visual_prompt=req.visual_prompt,
        style_preset=req.style_preset,
    )

    if not settings.gemini_api_key:
        return PhotoGenerateResponse(
            configured=False,
            prompt_used=final_prompt,
            error="Configure GEMINI_API_KEY no arquivo .env para gerar fotos exclusivas por IA, ou selecione/envie uma foto real abaixo.",
        )

    aspect = "9:16" if req.format == "stories_reels" else "1:1"

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)

        # 1. Tenta Imagen 3 (fotorrealismo editorial dedicado)
        try:
            img_resp = client.models.generate_images(
                model=settings.gemini_image_model,
                prompt=final_prompt,
                config=types.GenerateImagesConfig(
                    number_of_images=1,
                    aspect_ratio=aspect,
                    output_mime_type="image/jpeg",
                    negative_prompt="text, words, letters, typography, watermark, logo, blurry, distorted hands, amateur snapshot",
                ),
            )
            generated = img_resp.generated_images or []
            if generated and generated[0].image and generated[0].image.image_bytes:
                b64 = base64.b64encode(generated[0].image.image_bytes).decode("ascii")
                return PhotoGenerateResponse(
                    configured=True,
                    provider=settings.gemini_image_model,
                    data_url=f"data:image/jpeg;base64,{b64}",
                    prompt_used=final_prompt,
                )
        except Exception:
            pass

        # 2. Fallback para Gemini Native Image Generation (chaves sem acesso ao endpoint Imagen dedicado)
        for fallback_model in ("gemini-2.5-flash-image", "gemini-2.0-flash-preview-image-generation"):
            try:
                gc_resp = client.models.generate_content(
                    model=fallback_model,
                    contents=f"Aspect ratio {aspect}. {final_prompt}",
                    config=types.GenerateContentConfig(
                        response_modalities=["IMAGE"],
                    ),
                )
                for candidate in gc_resp.candidates or []:
                    content = candidate.content
                    if not content or not content.parts:
                        continue
                    for part in content.parts:
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            raw_bytes = inline.data
                            mime = getattr(inline, "mime_type", None) or "image/png"
                            b64 = (
                                base64.b64encode(raw_bytes).decode("ascii")
                                if isinstance(raw_bytes, (bytes, bytearray))
                                else str(raw_bytes)
                            )
                            return PhotoGenerateResponse(
                                configured=True,
                                provider=fallback_model,
                                data_url=f"data:{mime};base64,{b64}",
                                prompt_used=final_prompt,
                            )
            except Exception:
                continue

        return PhotoGenerateResponse(
            configured=True,
            prompt_used=final_prompt,
            error="Sua chave Gemini atual não retornou imagem para esse modelo. Verifique faturamento/modelo de imagem no Google AI Studio ou use o banco de fotos/upload.",
        )
    except Exception as exc:
        return PhotoGenerateResponse(
            configured=True,
            prompt_used=final_prompt,
            error=f"Erro ao gerar imagem IA: {exc}",
        )


async def search_stock_photos(req: StockPhotoSearchRequest) -> StockPhotoSearchResponse:
    query = req.query.strip() or "modern luxury studio"

    # 1. Pexels Curated Commercial Photography (gratuita em pexels.com/api)
    if settings.pexels_api_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    "https://api.pexels.com/v1/search",
                    params={
                        "query": query,
                        "orientation": req.orientation,
                        "per_page": 9,
                        "locale": "pt-BR",
                    },
                    headers={"Authorization": settings.pexels_api_key},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    photos = [
                        StockPhotoItem(
                            id=str(p["id"]),
                            title=str(p.get("alt") or query),
                            photographer=str(p.get("photographer") or "Pexels"),
                            source="Pexels Studio",
                            thumb_url=str(p["src"].get("medium") or p["src"].get("small")),
                            full_url=str(p["src"].get("large2x") or p["src"].get("large")),
                        )
                        for p in data.get("photos", [])
                        if isinstance(p.get("src"), dict)
                    ]
                    return StockPhotoSearchResponse(
                        source="Pexels",
                        query=query,
                        photos=photos,
                    )
        except Exception as exc:
            return StockPhotoSearchResponse(
                source="Pexels",
                query=query,
                photos=[],
                error=f"Falha ao consultar Pexels: {exc}",
            )

    # 2. Fallback Openverse (sem chave, fotos CC comerciais)
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://api.openverse.org/v1/images/",
                params={
                    "q": query,
                    "license_type": "commercial",
                    "page_size": 9,
                },
            )
            if resp.status_code == 200:
                items = resp.json().get("results", [])
                photos = [
                    StockPhotoItem(
                        id=str(item.get("id") or idx),
                        title=str(item.get("title") or query)[:60],
                        photographer=str(item.get("creator") or "Openverse"),
                        source="Openverse",
                        thumb_url=str(item.get("thumbnail") or item.get("url")),
                        full_url=str(item.get("url") or item.get("thumbnail")),
                    )
                    for idx, item in enumerate(items)
                    if item.get("url")
                ]
                return StockPhotoSearchResponse(
                    source="Openverse",
                    query=query,
                    photos=photos,
                    needs_key=len(photos) == 0,
                )
    except Exception:
        pass

    return StockPhotoSearchResponse(
        source="pexels_recommended",
        query=query,
        photos=[],
        needs_key=True,
        error="Configure PEXELS_API_KEY (gratuita) ou GEMINI_API_KEY no .env para buscar/gerar fotos profissionais de estúdio, ou envie uma foto do seu computador.",
    )


def _is_safe_external_url(raw_url: str) -> bool:
    parsed = urlparse(raw_url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        return False
    try:
        resolved = socket.gethostbyname(host)
        ip = ipaddress.ip_address(resolved)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False
    except Exception:
        return False
    return True


async def fetch_image_as_data_url(url: str) -> ProxyImageResponse:
    if not _is_safe_external_url(url):
        raise ValueError("URL de imagem inválida ou não permitida.")

    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        resp = await client.get(
            url,
            headers={"User-Agent": "Mozilla/5.0 AgencyOS/1.0"},
        )
        resp.raise_for_status()
        content_type = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
        if not content_type.startswith("image/"):
            raise ValueError("O link retornado não é uma imagem válida.")
        if len(resp.content) > 12 * 1024 * 1024:
            raise ValueError("Imagem excede o limite de 12 MB.")

        b64 = base64.b64encode(resp.content).decode("ascii")
        return ProxyImageResponse(data_url=f"data:{content_type};base64,{b64}")
