from __future__ import annotations

import asyncio
import base64
import ipaddress
import json
import random
import socket
from typing import Literal
from urllib.parse import quote, urlparse

import httpx
from pydantic import BaseModel

from app.core.config import settings

CreativeFormatType = Literal["feed", "portrait_4_5", "stories_reels"]
ImageProviderType = Literal["auto", "cloudflare", "pollinations", "gemini", "openai", "fal"]
PhotoStyleType = Literal[
    "studio",
    "environment",
    "specialist",
    "product",
    "macro",
    "lifestyle",
    "tech",
    "before_after",
]


class CreativeGenerationRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    tone_of_voice: str = "Consultivo, direto e focado em resultado."
    primary_color: str = "#3b82f6"
    secondary_color: str = "#18181b"
    accent_color: str = "#f4f4f5"
    type: Literal["image", "video"] = "image"
    format: CreativeFormatType = "feed"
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
    format: CreativeFormatType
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
    primary_color: str = "#3b82f6"
    provider: ImageProviderType = "auto"
    style_preset: PhotoStyleType = "studio"
    lighting: str = "Softbox Comercial Clean"
    lens: str = "85mm f/1.8 Retrato Bokeh"
    color_mood: str = "Paleta Elegante da Marca"
    format: CreativeFormatType = "feed"
    variations: int = 1
    enhance_with_ai: bool = True


class PhotoGenerateResponse(BaseModel):
    configured: bool
    provider: str = ""
    data_url: str = ""
    images: list[str] = []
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


LIGHTING_DIRECTIVES: dict[str, str] = {
    "Softbox Comercial Clean": "soft diffused commercial studio softbox lighting, crisp shadows, luxury editorial aesthetic",
    "Rembrandt Dramática": "dramatic Rembrandt directional studio lighting, deep sculpted shadows, high-contrast magazine campaign",
    "Golden Hour Natural": "warm golden hour natural sunlight streaming through floor-to-ceiling windows, organic soft lens flare",
    "Rim Light Neon Marca": "sleek dark editorial studio with subtle colored rim lighting matching brand palette, ultra-modern look",
    "High-Key Minimalista Claro": "bright airy architectural daylight, clean soft white and neutral surfaces, minimalist luxury",
}

LENS_DIRECTIVES: dict[str, str] = {
    "85mm f/1.8 Retrato Bokeh": "shot on Canon EOS R5 with 85mm f/1.4L lens, creamy background bokeh, tactile skin and surface detail",
    "35mm Editorial Ambiente": "shot on Sony A7RV with 35mm f/1.8 GM lens, wide architectural interior framing with crisp depth",
    "Macro 100mm Detalhes": "shot with 100mm f/2.8 macro cinema lens, extreme tactile close-up, razor-sharp subject highlight",
    "Vista Aérea Flat Lay": "overhead precision flat-lay studio composition, clean geometric balance, zero clutter",
    "Ângulo Hero Baixo": "low hero cinematic camera angle imparting authority and presence, anamorphic depth",
}


def _build_base_editorial_prompt(req: PhotoGenerateRequest) -> str:
    if req.visual_prompt.strip():
        base_subject = req.visual_prompt.strip()
    else:
        subject_text = req.topic.strip() or req.niche.strip() or "modern premium business service"
        style_directives = {
            "studio": f"high-end commercial studio campaign photography representing {subject_text}, clean dark editorial backdrop",
            "environment": f"authentic luxury architectural interior for {subject_text}, refined atmosphere, clean contemporary furnishings",
            "specialist": f"editorial portrait of a confident experienced specialist consulting a happy client in a modern {subject_text} studio",
            "product": f"commercial hero packshot photography featuring flagship {subject_text} craftsmanship on stone or dark brushed surface",
            "macro": f"intimate cinematic macro close-up photography highlighting precision details of {subject_text}",
            "lifestyle": f"aspirational candid lifestyle photograph of a smiling person experiencing {subject_text} results in bright authentic light",
            "tech": f"sleek minimalist modern corporate and technological environment themed around {subject_text}",
            "before_after": f"clean split-mood refined transformation photograph representing the uplifting outcome of {subject_text}",
        }
        base_subject = style_directives.get(req.style_preset, style_directives["studio"])

    light_desc = LIGHTING_DIRECTIVES.get(req.lighting, req.lighting)
    lens_desc = LENS_DIRECTIVES.get(req.lens, req.lens)
    color_desc = (
        f"subtle color grading accents harmonizing with {req.primary_color}"
        if "Marca" in req.color_mood
        else req.color_mood
    )

    return (
        f"{base_subject}. "
        f"{light_desc}. {lens_desc}. {color_desc}. "
        "Clean breathable negative space in the lower third for ad headline placement. "
        "Strictly NO text, NO words, NO letters, NO logos, NO watermarks, NO typography inside the photograph."
    )


async def _enhance_prompt_with_llm(base_prompt: str, req: PhotoGenerateRequest) -> str:
    if not req.enhance_with_ai:
        return base_prompt

    instruction = (
        "You are a world-class commercial advertising Art Director. "
        "Rewrite the visual description below into a single, vivid, photorealistic English prompt "
        "for an ad image model (no conversational intro, return ONLY the improved prompt, max 85 words). "
        "Keep strictly NO text, NO words, NO logos, NO letters inside the scene, and keep clean lower negative space.\n\n"
        f"Client niche: {req.niche or 'Local business'} | Topic: {req.topic or 'Premium service'}\n"
        f"Base direction: {base_prompt}"
    )

    if settings.openai_api_key:
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": instruction}],
                        "temperature": 0.7,
                        "max_tokens": 140,
                    },
                )
                if r.status_code == 200:
                    text = r.json()["choices"][0]["message"]["content"].strip()
                    if text:
                        return text
        except Exception:
            pass

    if settings.gemini_api_key:
        try:
            from google import genai

            gclient = genai.Client(api_key=settings.gemini_api_key)
            resp = gclient.models.generate_content(
                model=settings.gemini_model,
                contents=instruction,
            )
            if resp.text and resp.text.strip():
                return resp.text.strip()
        except Exception:
            pass

    return base_prompt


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
        cta_text = "Agendar Atendimento"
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

    if settings.gemini_api_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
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

    if settings.openai_api_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": ai_prompt}],
                        "temperature": 0.7,
                    },
                )
                if resp.status_code == 200:
                    raw_text = resp.json()["choices"][0]["message"]["content"]
                    parsed = _extract_json_block(raw_text or "")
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


async def _gen_single_openai(prompt: str, fmt: CreativeFormatType) -> tuple[str, str]:
    size_gpt = (
        "1024x1536"
        if fmt in ("stories_reels", "portrait_4_5")
        else "1024x1024"
    )
    size_dalle = "1024x1792" if fmt == "stories_reels" else "1024x1024"

    async with httpx.AsyncClient(timeout=60.0) as client:
        for model, payload in (
            (
                settings.openai_image_model,
                {
                    "model": settings.openai_image_model,
                    "prompt": prompt,
                    "size": size_gpt if settings.openai_image_model.startswith("gpt-image") else size_dalle,
                    "quality": "high" if settings.openai_image_model.startswith("gpt-image") else "hd",
                },
            ),
            (
                "dall-e-3",
                {
                    "model": "dall-e-3",
                    "prompt": prompt,
                    "size": size_dalle,
                    "quality": "hd",
                    "response_format": "b64_json",
                },
            ),
        ):
            r = await client.post(
                "https://api.openai.com/v1/images/generations",
                headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                json=payload,
            )
            if r.status_code == 200:
                items = r.json().get("data") or []
                if items:
                    b64 = items[0].get("b64_json")
                    if b64:
                        return model, f"data:image/png;base64,{b64}"
                    url = items[0].get("url")
                    if url:
                        proxied = await fetch_image_as_data_url(url)
                        return model, proxied.data_url
    raise RuntimeError("OpenAI não retornou imagem para a chave configurada.")


async def _gen_single_fal(prompt: str, fmt: CreativeFormatType) -> tuple[str, str]:
    image_size = (
        "portrait_16_9"
        if fmt == "stories_reels"
        else "portrait_4_3"
        if fmt == "portrait_4_5"
        else "square_hd"
    )

    async with httpx.AsyncClient(timeout=60.0) as client:
        for model in (settings.fal_image_model, "fal-ai/flux/schnell"):
            r = await client.post(
                f"https://fal.run/{model}",
                headers={"Authorization": f"Key {settings.fal_api_key}"},
                json={
                    "prompt": prompt,
                    "image_size": image_size,
                    "num_images": 1,
                    "safety_tolerance": "2",
                },
            )
            if r.status_code == 200:
                imgs = r.json().get("images") or []
                if imgs and imgs[0].get("url"):
                    proxied = await fetch_image_as_data_url(imgs[0]["url"])
                    return model, proxied.data_url
    raise RuntimeError("Fal.ai não retornou imagem.")


def _gen_single_gemini_sync(prompt: str, fmt: CreativeFormatType) -> tuple[str, str]:
    from google import genai
    from google.genai import types

    aspect = (
        "9:16"
        if fmt == "stories_reels"
        else "3:4"
        if fmt == "portrait_4_5"
        else "1:1"
    )
    client = genai.Client(api_key=settings.gemini_api_key)

    try:
        img_resp = client.models.generate_images(
            model=settings.gemini_image_model,
            prompt=prompt,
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
            return settings.gemini_image_model, f"data:image/jpeg;base64,{b64}"
    except Exception:
        pass

    for fallback_model in ("gemini-2.5-flash-image", "gemini-2.0-flash-preview-image-generation"):
        try:
            gc_resp = client.models.generate_content(
                model=fallback_model,
                contents=f"Aspect ratio {aspect}. {prompt}",
                config=types.GenerateContentConfig(response_modalities=["IMAGE"]),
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
                        return fallback_model, f"data:{mime};base64,{b64}"
        except Exception:
            continue
    raise RuntimeError("Chave Gemini não retornou imagem para esse modelo.")


async def _gen_single_cloudflare(prompt: str, fmt: CreativeFormatType) -> tuple[str, str]:
    w, h = (
        (768, 1344)
        if fmt == "stories_reels"
        else (896, 1120)
        if fmt == "portrait_4_5"
        else (1024, 1024)
    )
    account_id = settings.cloudflare_account_id
    token = settings.cloudflare_api_token
    headers = {"Authorization": f"Bearer {token}"}

    candidates: list[tuple[str, dict[str, object]]] = [
        (
            settings.cloudflare_image_model or "@cf/black-forest-labs/flux-1-schnell",
            (
                {
                    "prompt": prompt[:2048],
                    "width": w,
                    "height": h,
                    "steps": 20,
                    "seed": random.randint(1, 2_147_483_647),
                }
                if "lucid" in (settings.cloudflare_image_model or "")
                or "phoenix" in (settings.cloudflare_image_model or "")
                else {
                    "prompt": prompt[:2048],
                    "steps": 8,
                    "seed": random.randint(1, 2_147_483_647),
                }
            ),
        ),
        (
            "@cf/black-forest-labs/flux-1-schnell",
            {
                "prompt": prompt[:2048],
                "steps": 6,
                "seed": random.randint(1, 2_147_483_647),
            },
        ),
    ]

    last_detail = ""
    async with httpx.AsyncClient(timeout=65.0) as client:
        seen_models: set[str] = set()
        for model, payload in candidates:
            if model in seen_models:
                continue
            seen_models.add(model)
            r = await client.post(
                f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}",
                headers=headers,
                json=payload,
            )
            if r.status_code == 200:
                ct = r.headers.get("content-type", "").split(";")[0].strip().lower()
                if ct.startswith("image/") and r.content:
                    b64 = base64.b64encode(r.content).decode("ascii")
                    return f"cloudflare/{model.split('/')[-1]}", f"data:{ct};base64,{b64}"
                try:
                    data = r.json()
                    b64_str = (
                        (data.get("result") or {}).get("image")
                        if isinstance(data.get("result"), dict)
                        else None
                    ) or data.get("image")
                    if isinstance(b64_str, str) and b64_str.strip():
                        clean_b64 = b64_str.strip()
                        if clean_b64.startswith("data:image"):
                            return f"cloudflare/{model.split('/')[-1]}", clean_b64
                        return f"cloudflare/{model.split('/')[-1]}", f"data:image/jpeg;base64,{clean_b64}"
                except Exception:
                    pass
            else:
                last_detail = f"HTTP {r.status_code}: {r.text[:160]}"
    raise RuntimeError(last_detail or "Cloudflare Workers AI não retornou imagem. Verifique Account ID e Token.")


async def _gen_single_pollinations(prompt: str, fmt: CreativeFormatType) -> tuple[str, str]:
    w, h = (
        (768, 1344)
        if fmt == "stories_reels"
        else (896, 1120)
        if fmt == "portrait_4_5"
        else (1024, 1024)
    )
    seed = random.randint(1, 2_147_483_647)
    encoded_prompt = quote(prompt[:680], safe="")
    url = f"https://gen.pollinations.ai/image/{encoded_prompt}?model=flux&width={w}&height={h}&seed={seed}&nologo=true"

    async with httpx.AsyncClient(timeout=65.0, follow_redirects=True) as client:
        r = await client.get(
            url,
            headers={"Authorization": f"Bearer {settings.pollinations_api_key}"},
        )
        if r.status_code == 200:
            ct = r.headers.get("content-type", "image/jpeg").split(";")[0].strip().lower()
            if ct.startswith("image/") and r.content:
                b64 = base64.b64encode(r.content).decode("ascii")
                return "pollinations/flux", f"data:{ct};base64,{b64}"
        raise RuntimeError(f"Pollinations retornou HTTP {r.status_code}. Confira sua chave em enter.pollinations.ai.")


async def _gen_single_gemini(prompt: str, fmt: CreativeFormatType) -> tuple[str, str]:
    return await asyncio.to_thread(_gen_single_gemini_sync, prompt, fmt)


async def generate_creative_photo(req: PhotoGenerateRequest) -> PhotoGenerateResponse:
    base_prompt = _build_base_editorial_prompt(req)
    final_prompt = await _enhance_prompt_with_llm(base_prompt, req)

    count = max(1, min(3, req.variations))

    # Decide cadeia de motores conforme seleção e chaves conectadas
    order: list[ImageProviderType]
    if req.provider != "auto":
        order = [req.provider]
    else:
        order = []
        if settings.fal_api_key:
            order.append("fal")
        if settings.openai_api_key:
            order.append("openai")
        if settings.cloudflare_account_id and settings.cloudflare_api_token:
            order.append("cloudflare")
        if settings.pollinations_api_key:
            order.append("pollinations")
        if settings.gemini_api_key:
            order.append("gemini")

    available_map = {
        "fal": bool(settings.fal_api_key),
        "openai": bool(settings.openai_api_key),
        "cloudflare": bool(settings.cloudflare_account_id and settings.cloudflare_api_token),
        "pollinations": bool(settings.pollinations_api_key),
        "gemini": bool(settings.gemini_api_key),
    }

    usable = [p for p in order if available_map.get(p)]
    if not usable:
        return PhotoGenerateResponse(
            configured=False,
            prompt_used=final_prompt,
            error=(
                "Nenhuma chave de geração de imagem conectada ainda. "
                "Abra Conexões & .env e conecte Cloudflare Workers AI (~170 fotos/dia GRÁTIS sem cartão) ou Pollinations."
            ),
        )

    last_err = ""
    for prov in usable:
        try:
            if prov == "fal":
                tasks = [_gen_single_fal(final_prompt, req.format) for _ in range(count)]
            elif prov == "openai":
                tasks = [_gen_single_openai(final_prompt, req.format) for _ in range(count)]
            elif prov == "cloudflare":
                tasks = [_gen_single_cloudflare(final_prompt, req.format) for _ in range(count)]
            elif prov == "pollinations":
                tasks = [_gen_single_pollinations(final_prompt, req.format) for _ in range(count)]
            else:
                tasks = [_gen_single_gemini(final_prompt, req.format) for _ in range(count)]

            results = await asyncio.gather(*tasks, return_exceptions=True)
            valid_images: list[str] = []
            used_model = prov
            for item in results:
                if isinstance(item, tuple) and len(item) == 2:
                    used_model, data_url = item
                    valid_images.append(data_url)
                elif isinstance(item, Exception):
                    last_err = str(item)

            if valid_images:
                return PhotoGenerateResponse(
                    configured=True,
                    provider=used_model,
                    data_url=valid_images[0],
                    images=valid_images,
                    prompt_used=final_prompt,
                )
        except Exception as exc:
            last_err = str(exc)
            continue

    if usable == ["gemini"] and last_err:
        last_err = (
            f"{last_err} — Dica 100% grátis: sua chave Gemini já gera Copy/Roteiro grátis, "
            "mas o Google exige cartão para gerar imagens. Conecte Cloudflare Workers AI (grátis, sem cartão) em Conexões & .env!"
        )

    return PhotoGenerateResponse(
        configured=True,
        prompt_used=final_prompt,
        error=last_err or "Não foi possível gerar a fotografia. Verifique sua chave em Conexões & .env.",
    )


async def search_stock_photos(req: StockPhotoSearchRequest) -> StockPhotoSearchResponse:
    query = req.query.strip() or "modern luxury studio"
    collected: list[StockPhotoItem] = []
    sources_used: list[str] = []

    async with httpx.AsyncClient(timeout=10.0) as client:
        # 1. Pixabay Curated Commercial Photography (grátis e sem burocracia)
        if settings.pixabay_api_key:
            try:
                resp = await client.get(
                    "https://pixabay.com/api/",
                    params={
                        "key": settings.pixabay_api_key,
                        "q": query,
                        "image_type": "photo",
                        "orientation": "vertical" if req.orientation == "portrait" else "all",
                        "per_page": 9,
                        "safesearch": "true",
                    },
                )
                if resp.status_code == 200:
                    hits = resp.json().get("hits", [])
                    if hits:
                        sources_used.append("Pixabay")
                    for h in hits:
                        thumb = h.get("webformatURL") or h.get("previewURL")
                        full = h.get("largeImageURL") or h.get("webformatURL")
                        if thumb and full:
                            collected.append(
                                StockPhotoItem(
                                    id=f"pb-{h['id']}",
                                    title=str(h.get("tags") or query)[:70],
                                    photographer=str(h.get("user") or "Pixabay"),
                                    source="Pixabay Grátis",
                                    thumb_url=str(thumb),
                                    full_url=str(full),
                                )
                            )
            except Exception:
                pass

        # 2. Pexels Curated Commercial Photography
        if settings.pexels_api_key:
            try:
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
                    photos_raw = resp.json().get("photos", [])
                    if photos_raw:
                        sources_used.append("Pexels")
                    for p in photos_raw:
                        if isinstance(p.get("src"), dict):
                            collected.append(
                                StockPhotoItem(
                                    id=f"px-{p['id']}",
                                    title=str(p.get("alt") or query),
                                    photographer=str(p.get("photographer") or "Pexels"),
                                    source="Pexels Studio",
                                    thumb_url=str(p["src"].get("medium") or p["src"].get("small")),
                                    full_url=str(p["src"].get("large2x") or p["src"].get("large")),
                                )
                            )
            except Exception:
                pass

        # 3. Unsplash Editorial Photography (opcional)
        if settings.unsplash_access_key:
            try:
                resp = await client.get(
                    "https://api.unsplash.com/search/photos",
                    params={
                        "query": query,
                        "orientation": "portrait" if req.orientation == "portrait" else "squarish",
                        "per_page": 9,
                    },
                    headers={"Authorization": f"Client-ID {settings.unsplash_access_key}"},
                )
                if resp.status_code == 200:
                    results_raw = resp.json().get("results", [])
                    if results_raw:
                        sources_used.append("Unsplash")
                    for u in results_raw:
                        urls = u.get("urls") or {}
                        user = u.get("user") or {}
                        if urls.get("regular"):
                            collected.append(
                                StockPhotoItem(
                                    id=f"us-{u['id']}",
                                    title=str(u.get("alt_description") or query),
                                    photographer=str(user.get("name") or "Unsplash"),
                                    source="Unsplash Pro",
                                    thumb_url=str(urls.get("small") or urls.get("thumb")),
                                    full_url=str(urls.get("regular") or urls.get("full")),
                                )
                            )
            except Exception:
                pass

        if collected:
            return StockPhotoSearchResponse(
                source=" + ".join(sources_used),
                query=query,
                photos=collected,
            )

        # 4. Fallback Openverse (100% sem chave, fotos CC comerciais)
        try:
            short_terms = [w for w in query.split() if len(w) > 3][:2]
            short_q = " ".join(short_terms) if short_terms else query
            items = []
            for candidate_q in (query, short_q):
                resp = await client.get(
                    "https://api.openverse.org/v1/images/",
                    params={
                        "q": candidate_q,
                        "license_type": "commercial",
                        "page_size": 9,
                    },
                    headers={"User-Agent": "AgencyOS/1.0 (+https://github.com/GustavoGroppo/grpp-ads)"},
                )
                if resp.status_code == 200:
                    items = resp.json().get("results", [])
                    if items:
                        break
            if items:
                photos = [
                    StockPhotoItem(
                        id=str(item.get("id") or idx),
                        title=str(item.get("title") or query)[:60],
                        photographer=str(item.get("creator") or "Openverse"),
                        source="Openverse (Grátis)",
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
        source="stock_recommended",
        query=query,
        photos=[],
        needs_key=True,
        error="Conecte Pixabay ou Pexels (grátis e sem cartão) em Conexões & .env para buscar fotos HD, ou use Cloudflare IA Grátis.",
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

    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        resp = await client.get(
            url,
            headers={"User-Agent": "Mozilla/5.0 AgencyOS/1.0"},
        )
        resp.raise_for_status()
        content_type = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
        if not content_type.startswith("image/"):
            raise ValueError("O link retornado não é uma imagem válida.")
        if len(resp.content) > 16 * 1024 * 1024:
            raise ValueError("Imagem excede o limite de 16 MB.")

        b64 = base64.b64encode(resp.content).decode("ascii")
        return ProxyImageResponse(data_url=f"data:{content_type};base64,{b64}")
