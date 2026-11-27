from __future__ import annotations

import asyncio
import base64
import datetime
import html as html_lib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
from typing import Literal
from urllib.parse import quote

import httpx
from pydantic import BaseModel

from app.core.config import settings
from app.services.creative_service import (
    StockPhotoSearchRequest,
    _gen_single_cloudflare,
    _gen_single_pollinations,
    _is_safe_external_url,
    search_stock_photos,
)


VisualModeType = Literal["auto", "ai", "stock", "none"]
LovablePresetType = Literal[
    "matched",
    "luxury_editorial",
    "clean_minimal",
    "high_conversion",
]


class LandingPageGenerateRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    city: str = ""
    offer: str = ""
    target_audience: str = ""
    whatsapp_number: str = ""
    instagram_handle: str = ""
    primary_color: str = "#3b82f6"
    secondary_color: str = "#09090b"
    accent_color: str = "#f4f4f5"
    logo_url: str = ""
    hero_image_url: str = ""
    style: str = "luxury_dark"  # "luxury_dark" | "clean_clinic" | "direct_conversion"
    visual_mode: VisualModeType = "auto"
    lovable_preset: LovablePresetType = "matched"
    lovable_notes: str = ""
    use_ai: bool = True


class LandingPageSectionCopy(BaseModel):
    hero_badge: str
    hero_headline: str
    hero_subheadline: str
    hero_cta: str
    benefits: list[dict[str, str]]
    steps: list[dict[str, str]]
    testimonials: list[dict[str, str]]
    faqs: list[dict[str, str]]


class LandingPageGenerateResponse(BaseModel):
    is_mock_ai: bool
    style: str
    copy: LandingPageSectionCopy
    html_code: str
    preview_image_data_url: str = ""
    mobile_image_data_url: str = ""
    visual_sources_used: list[str] = []
    lovable_prompt: str = ""
    whatsapp_pitch: str
    why_landing_page_sells: str = ""
    element_explanations: list[dict[str, str]] = []
    client_explanation_whatsapp: str = ""


class LandingPageRenderImageRequest(BaseModel):
    html_code: str
    viewport: Literal["desktop", "mobile"] = "desktop"


class LandingPageRenderImageResponse(BaseModel):
    ok: bool
    image_data_url: str = ""
    viewport: str = "desktop"
    error: str = ""


class LandingPageLovablePromptRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    city: str = ""
    offer: str = ""
    target_audience: str = ""
    whatsapp_number: str = ""
    instagram_handle: str = ""
    primary_color: str = "#3b82f6"
    secondary_color: str = "#09090b"
    logo_url: str = ""
    style: str = "luxury_dark"
    lovable_preset: LovablePresetType = "matched"
    lovable_notes: str = ""
    hero_headline: str = ""
    hero_subheadline: str = ""
    hero_cta: str = ""
    benefits: list[dict[str, str]] = []
    use_ai: bool = True


class LandingPageLovablePromptResponse(BaseModel):
    lovable_prompt: str
    is_mock_ai: bool = True


_NICHE_ENGLISH_MAP: list[tuple[tuple[str, ...], str]] = [
    (("semijoia", "joia", "aliança", "alianca", "relogio", "prata", "ouro", "folhead"), "luxury gold jewelry rings necklace studio macro dark"),
    (("estetica", "harmoniz", "botox", "skincare", "biomed", "laser", "depil"), "luxury aesthetic skin clinic skincare spa modern"),
    (("odont", "dent", "ortodont", "implante", "sorriso"), "modern dental clinic smile care bright luxury interior"),
    (("medic", "clinica", "saude", "dermato", "psicolog", "fisio", "pilates", "nutri"), "modern boutique medical wellness clinic bright consultation"),
    (("barbear", "barber", "corte"), "modern luxury barbershop haircut grooming editorial"),
    (("salao", "cabelo", "hair", "maquiag", "sobrancelha", "cilios", "unha"), "luxury beauty hair salon styling editorial warm"),
    (("advoc", "jurid", "direito", "contab", "consultor"), "modern executive law firm glass office architectural"),
    (("imob", "arquitet", "engenh", "interiores", "marcenaria", "moveis"), "luxury modern architectural interior living room"),
    (("restaurante", "hamburg", "pizza", "café", "cafe", "gastron", "bistro", "doce", "confeit"), "artisan gourmet restaurant table fine dining warm light"),
    (("academ", "fitness", "personal", "crossfit", "treino"), "modern boutique fitness studio gym training lighting"),
    (("auto", "carro", "oficina", "funilaria", "estetica automotiva", "detailing"), "luxury sports car automotive detailing dark studio"),
    (("pet", "veterin", "banho e tosa", "cachorro", "gato"), "happy groomed dog veterinary pet boutique clean"),
    (("solar", "energia", "eletric"), "modern home rooftop solar panels sunlight architecture"),
    (("moda", "roupa", "boutique", "loja", "calcad"), "editorial fashion boutique clothing minimalist store"),
]


def _strip_accents(text: str) -> str:
    return "".join(
        ch for ch in unicodedata.normalize("NFD", text or "") if unicodedata.category(ch) != "Mn"
    ).lower()


def _infer_visual_query(niche: str, offer: str) -> str:
    combined = _strip_accents(f"{niche} {offer}")
    for keywords, eng_query in _NICHE_ENGLISH_MAP:
        if any(k in combined for k in keywords):
            return eng_query
    return "modern luxury studio business interior architectural editorial lighting"


def _hex_to_rgb(color: str, fallback: tuple[int, int, int] = (59, 130, 246)) -> tuple[int, int, int]:
    cleaned = (color or "").strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(ch * 2 for ch in cleaned)
    if len(cleaned) != 6:
        return fallback
    try:
        return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))
    except ValueError:
        return fallback


def _rgba(color: str, alpha: float) -> str:
    r, g, b = _hex_to_rgb(color)
    return f"rgba({r}, {g}, {b}, {alpha:.3f})"


def _relative_luminance(color: str) -> float:
    r, g, b = [c / 255.0 for c in _hex_to_rgb(color)]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contrast_ink(bg_hex: str) -> str:
    return "#0a0c10" if _relative_luminance(bg_hex) > 0.62 else "#ffffff"


def _clean_wa_digits(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if digits and not digits.startswith("55") and len(digits) in (10, 11):
        digits = f"55{digits}"
    return digits


def _clean_wa_link(phone: str, client_name: str, offer: str) -> str:
    digits = _clean_wa_digits(phone)
    msg = f"Olá! Vim pela página da {client_name} e gostaria de saber mais sobre {offer}."
    if digits:
        return f"https://wa.me/{digits}?text={quote(msg)}"
    return f"https://wa.me/?text={quote(msg)}"


def _resolve_instagram(handle: str, client_name: str) -> tuple[str, str]:
    raw = (handle or "").strip().lstrip("@").split("/")[-1].split("?")[0]
    if not raw:
        slug = re.sub(r"[^a-z0-9]", "", _strip_accents(client_name)) or "suaempresa"
        raw = slug
    return f"@{raw}", f"https://instagram.com/{raw}"


def _compress_raw_bytes_to_data_url(
    raw_bytes: bytes,
    content_type: str = "image/jpeg",
    max_width: int = 960,
    quality: int = 82,
) -> str:
    try:
        from PIL import Image, ImageOps

        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "P", "LA"):
                # Preserva PNG se for logo transparente pequena; caso contrário achata p/ JPEG leve
                if "png" in content_type and max_width <= 420:
                    img.thumbnail((max_width, max_width))
                    buf = io.BytesIO()
                    img.save(buf, format="PNG", optimize=True)
                    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
                    return f"data:image/png;base64,{b64}"
                bg = Image.new("RGB", img.size, (16, 16, 20))
                if img.mode == "P":
                    img = img.convert("RGBA")
                bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
                img = bg
            elif img.mode != "RGB":
                img = img.convert("RGB")

            if img.width > max_width:
                ratio = max_width / float(img.width)
                new_h = max(1, int(img.height * ratio))
                img = img.resize((max_width, new_h), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=quality, optimize=True)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/jpeg;base64,{b64}"
    except Exception:
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        clean_ct = content_type if content_type.startswith("image/") else "image/jpeg"
        return f"data:{clean_ct};base64,{b64}"


def _recompress_data_url(data_url: str, max_width: int = 960, quality: int = 82) -> str:
    if not data_url.startswith("data:image/"):
        return data_url
    try:
        header, payload = data_url.split(",", 1)
        ct = header.split(";")[0].replace("data:", "").strip().lower()
        raw = base64.b64decode(payload)
        return _compress_raw_bytes_to_data_url(raw, ct, max_width=max_width, quality=quality)
    except Exception:
        return data_url


async def _fetch_remote_image_compressed(url: str, max_width: int = 960) -> str:
    raw_url = (url or "").strip()
    if not raw_url:
        return ""
    if raw_url.startswith("data:image/"):
        return _recompress_data_url(raw_url, max_width=max_width)
    if not _is_safe_external_url(raw_url):
        return ""
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.get(raw_url, headers={"User-Agent": "Mozilla/5.0 AgencyOS/1.0"})
            if resp.status_code != 200 or not resp.content:
                return ""
            ct = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip().lower()
            if not ct.startswith("image/") or len(resp.content) > 12 * 1024 * 1024:
                return ""
            return _compress_raw_bytes_to_data_url(resp.content, ct, max_width=max_width)
    except Exception:
        return ""


def _build_svg_art_fallback(label: str, primary: str, idx: int = 0) -> str:
    r, g, b = _hex_to_rgb(primary)
    dark_bg = f"rgb({max(10, r // 7)}, {max(12, g // 7)}, {max(18, b // 6)})"
    mid = f"rgb({min(255, int(r * 0.88))}, {min(255, int(g * 0.88))}, {min(255, int(b * 0.88))})"
    c1x = 90 + (idx * 75) % 260
    c1y = 110 + (idx * 55) % 180
    c2x = 380 - (idx * 65) % 240
    c2y = 430 - (idx * 45) % 180
    initials = html_lib.escape((label.strip()[:2] or "LP").upper())
    center_mark = (
        f'<circle cx="240" cy="270" r="54" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>'
        f'<text x="240" y="280" text-anchor="middle" fill="rgba(255,255,255,0.72)" font-family="Georgia,serif" font-size="28" font-weight="700">{initials}</text>'
        if idx == 0
        else f'<path d="M90 {340 - idx * 18} Q 240 {170 + idx * 22} 390 {310 - idx * 12}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>'
    )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 600">'
        f'<defs>'
        f'<linearGradient id="g{idx}" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0%" stop-color="{mid}" stop-opacity="0.62"/>'
        f'<stop offset="55%" stop-color="{dark_bg}" stop-opacity="0.96"/>'
        f'<stop offset="100%" stop-color="#07080b" stop-opacity="1"/>'
        f"</linearGradient>"
        f'<radialGradient id="rg{idx}" cx="0.5" cy="0.35" r="0.6">'
        f'<stop offset="0%" stop-color="{primary}" stop-opacity="0.34"/>'
        f'<stop offset="100%" stop-color="{primary}" stop-opacity="0"/>'
        f"</radialGradient>"
        f"</defs>"
        f'<rect width="480" height="600" fill="{dark_bg}"/>'
        f'<rect width="480" height="600" fill="url(#g{idx})"/>'
        f'<rect width="480" height="600" fill="url(#rg{idx})"/>'
        f'<circle cx="{c1x}" cy="{c1y}" r="145" fill="{primary}" fill-opacity="0.16"/>'
        f'<circle cx="{c2x}" cy="{c2y}" r="165" fill="#ffffff" fill-opacity="0.04"/>'
        f'<rect x="34" y="34" width="412" height="532" rx="22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>'
        f"{center_mark}"
        f"</svg>"
    )
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


async def _resolve_landing_page_visuals(
    req: LandingPageGenerateRequest,
    visual_queries: list[str],
    hero_prompt_hint: str,
) -> tuple[str, str, list[str], list[str]]:
    """Retorna (logo_data_url, hero_img, ig_4_imgs, sources_used)."""
    sources_used: list[str] = []
    primary = req.primary_color if req.primary_color.startswith("#") else "#3b82f6"
    offer_display = req.offer.strip() or req.niche.strip() or req.client_name
    eng_query = visual_queries[0] if visual_queries else _infer_visual_query(req.niche, offer_display)

    # 1. Logo inline segura
    logo_task = (
        _fetch_remote_image_compressed(req.logo_url, max_width=240)
        if req.logo_url.strip()
        else asyncio.sleep(0, result="")
    )

    if req.visual_mode == "none":
        logo_inlined = await logo_task
        hero_svg = _build_svg_art_fallback(req.client_name, primary, idx=0)
        ig_svgs = [_build_svg_art_fallback(req.client_name, primary, idx=i + 1) for i in range(4)]
        return logo_inlined, hero_svg, ig_svgs, ["Grafismo Marca (Sem Fotos Externas)"]

    has_cloudflare = bool(settings.cloudflare_account_id and settings.cloudflare_api_token)
    has_pollinations = bool(settings.pollinations_api_key)
    use_ai_visuals = (req.visual_mode == "ai" and (has_cloudflare or has_pollinations)) or (
        req.visual_mode == "auto" and has_cloudflare
    )

    style_mood = (
        "bright warm minimalist luxury commercial interior, natural sunlight, clean cream & soft tones"
        if req.style == "clean_clinic"
        else "vibrant sharp commercial studio lifestyle photography, crisp depth of field"
        if req.style == "direct_conversion"
        else "moody editorial luxury studio photography, architectural lighting, rich contrast"
    )

    async def _gen_ai_slot(prompt_txt: str, fmt: Literal["feed", "portrait_4_5"], max_w: int) -> str:
        try:
            if has_cloudflare:
                _, data_url = await asyncio.wait_for(_gen_single_cloudflare(prompt_txt, fmt), timeout=24.0)
                if "Cloudflare AI Grátis" not in sources_used:
                    sources_used.append("Cloudflare AI Grátis")
                return _recompress_data_url(data_url, max_width=max_w)
            if has_pollinations:
                _, data_url = await asyncio.wait_for(_gen_single_pollinations(prompt_txt, fmt), timeout=24.0)
                if "Pollinations IA" not in sources_used:
                    sources_used.append("Pollinations IA")
                return _recompress_data_url(data_url, max_width=max_w)
        except Exception:
            return ""
        return ""

    # 2. Hero image (explícita OU AI OU Stock)
    async def _resolve_hero() -> str:
        if req.hero_image_url.strip():
            inlined = await _fetch_remote_image_compressed(req.hero_image_url.strip(), max_width=1024)
            if inlined:
                sources_used.append("Foto Hero Customizada")
                return inlined
        if use_ai_visuals:
            prompt = (
                f"Hero showcase editorial photograph for business offering {hero_prompt_hint or eng_query}, "
                f"{style_mood}, accent palette inspired by {primary}, ultra crisp 8k commercial photography, "
                "zero text, no words, no letters, no watermark, clean composition"
            )
            ai_hero = await _gen_ai_slot(prompt, "portrait_4_5", 980)
            if ai_hero:
                return ai_hero
        return ""

    # 3. Stock photos em paralelo (usadas para preencher IG e eventual fallback do Hero)
    async def _fetch_stock_urls() -> list[str]:
        candidates: list[str] = []
        seen_creators: dict[str, int] = {}
        fallback_dupes: list[str] = []
        for q in (visual_queries[:2] or [eng_query]):
            try:
                res = await asyncio.wait_for(
                    search_stock_photos(StockPhotoSearchRequest(query=q, orientation="portrait")),
                    timeout=11.0,
                )
                if res.photos:
                    if res.source and res.source not in sources_used:
                        sources_used.append(res.source)
                    for p in res.photos:
                        url = p.full_url or p.thumb_url
                        if not url or url in candidates or url in fallback_dupes:
                            continue
                        creator_key = (p.photographer or "").strip().lower()
                        count = seen_creators.get(creator_key, 0)
                        if creator_key and count >= 1:
                            fallback_dupes.append(url)
                        else:
                            if creator_key:
                                seen_creators[creator_key] = count + 1
                            candidates.append(url)
                if len(candidates) >= 6:
                    break
            except Exception:
                continue
        for url in fallback_dupes:
            if len(candidates) >= 6:
                break
            candidates.append(url)
        return candidates

    # 4. Para IG: se AI estiver ativa no modo 'ai', gera 2-4 cards IA + stock para o restante; em 'auto' usa 1-2 AI + Stock ou pure Stock
    ig_slots: list[str] = ["", "", "", ""]

    logo_inlined, hero_resolved, stock_urls = await asyncio.gather(
        logo_task,
        _resolve_hero(),
        _fetch_stock_urls(),
    )

    # Baixa rapidamente fotos stock p/ inline base64
    fetched_stock: list[str] = []
    if stock_urls:
        dl_tasks = [
            _fetch_remote_image_compressed(u, max_width=920 if idx == 0 and not hero_resolved else 560)
            for idx, u in enumerate(stock_urls[:6])
        ]
        dl_results = await asyncio.gather(*dl_tasks, return_exceptions=True)
        for item in dl_results:
            if isinstance(item, str) and item:
                fetched_stock.append(item)

    if not hero_resolved:
        if fetched_stock:
            hero_resolved = fetched_stock.pop(0)
        elif has_pollinations and req.visual_mode != "stock":
            hero_resolved = await _gen_ai_slot(
                f"Editorial commercial photography for {hero_prompt_hint or eng_query}, {style_mood}, no text, no watermark",
                "portrait_4_5",
                960,
            )

    # Preenche IG Feed (4 cards) com AI dedicada quando solicitado ou ausência de stock, sempre preferindo imagens reais
    ai_ig_count = 4 if (req.visual_mode == "ai" or (use_ai_visuals and len(fetched_stock) < 4)) else 0
    if ai_ig_count > 0:
        ig_topics = [
            f"Close up detail craftsmanship and quality of {eng_query}, {style_mood}, no text, no watermark",
            f"Modern studio environment atmosphere of {eng_query}, warm architectural detail, no text",
            f"Satisfied lifestyle result wearing or enjoying {eng_query}, shallow depth of field, no text",
            f"Premium consultation experience desk detail for {eng_query}, editorial photography, no text",
        ]
        ai_tasks = [_gen_ai_slot(ig_topics[i], "portrait_4_5", 560) for i in range(ai_ig_count)]
        ai_results = await asyncio.gather(*ai_tasks, return_exceptions=True)
        for i, res in enumerate(ai_results):
            if isinstance(res, str) and res:
                ig_slots[i] = res

    stock_idx = 0
    for i in range(4):
        if not ig_slots[i] and stock_idx < len(fetched_stock):
            ig_slots[i] = fetched_stock[stock_idx]
            stock_idx += 1

    if not hero_resolved:
        hero_resolved = _build_svg_art_fallback(req.client_name, primary, idx=0)
    for i in range(4):
        if not ig_slots[i]:
            ig_slots[i] = _build_svg_art_fallback(req.client_name, primary, idx=i + 1)

    if not sources_used:
        sources_used.append("Composição Studio SVG")

    return logo_inlined, hero_resolved, ig_slots, sources_used


def _render_landing_page_html(
    req: LandingPageGenerateRequest,
    copy_data: LandingPageSectionCopy,
    logo_data_url: str = "",
    hero_img_src: str = "",
    ig_imgs: list[str] | None = None,
) -> str:
    esc = html_lib.escape
    ig_imgs = ig_imgs or []
    style_key = req.style or "luxury_dark"
    is_clinic = style_key == "clean_clinic"
    is_direct = style_key == "direct_conversion"
    is_luxury = style_key == "luxury_dark"

    primary = req.primary_color if req.primary_color.startswith("#") else "#3b82f6"
    btn_ink = _contrast_ink(primary)
    offer_display = req.offer.strip() or req.niche.strip() or "Atendimento VIP"
    wa_digits = _clean_wa_digits(req.whatsapp_number)
    wa_url = _clean_wa_link(req.whatsapp_number, req.client_name, offer_display)
    ig_handle, ig_url = _resolve_instagram(req.instagram_handle, req.client_name)
    slug = re.sub(r"[^a-z0-9]", "", _strip_accents(req.client_name)) or "suaempresa"
    city_label = req.city.strip()
    city_badge = f" · {esc(city_label)}" if city_label else ""

    # Tokens refinados por tema (100% pure CSS, sem dependência de CDN Tailwind!)
    if is_clinic:
        bg_page = "#faf9f6"
        bg_surface = "#ffffff"
        bg_alt = "#f2f1ec"
        bg_dark_band = "#11161f"
        ink_main = "#111827"
        ink_muted = "#4b5563"
        border_col = "rgba(17, 24, 39, 0.10)"
        glass_bg = "rgba(255, 255, 255, 0.88)"
        heading_font = "'Playfair Display', Georgia, serif"
        hero_bg = f"radial-gradient(circle at 80% 10%, {_rgba(primary, 0.12)}, transparent 50%), linear-gradient(180deg, #ffffff 0%, #faf9f6 100%)"
    elif is_direct:
        bg_page = "#0b0f17"
        bg_surface = "#131926"
        bg_alt = "#0f1420"
        bg_dark_band = "#070a10"
        ink_main = "#f8fafc"
        ink_muted = "#94a3b8"
        border_col = "rgba(255, 255, 255, 0.10)"
        glass_bg = "rgba(15, 20, 32, 0.84)"
        heading_font = "'Plus Jakarta Sans', system-ui, sans-serif"
        hero_bg = f"radial-gradient(circle at 75% 18%, {_rgba(primary, 0.24)}, transparent 52%), radial-gradient(circle at 15% 0%, {_rgba(primary, 0.10)}, transparent 45%), #0b0f17"
    else:  # luxury_dark
        bg_page = "#08090c"
        bg_surface = "#111319"
        bg_alt = "#0d0f14"
        bg_dark_band = "#050608"
        ink_main = "#f7f5f0"
        ink_muted = "#a1a1aa"
        border_col = "rgba(255, 255, 255, 0.09)"
        glass_bg = "rgba(17, 19, 25, 0.82)"
        heading_font = "'Playfair Display', Georgia, serif"
        hero_bg = f"radial-gradient(circle at 78% 15%, {_rgba(primary, 0.22)}, transparent 54%), radial-gradient(circle at 20% 85%, {_rgba(primary, 0.09)}, transparent 46%), #08090c"

    resolved_logo = logo_data_url or (req.logo_url.strip() if req.logo_url.strip().startswith("data:") else "")
    if resolved_logo:
        logo_el = f'<img src="{resolved_logo}" alt="{esc(req.client_name)}" class="brand-logo-img" />'
    else:
        initials = esc(req.client_name.strip()[:2].upper() or "LP")
        logo_el = f'<div class="brand-logo-monogram" style="background:linear-gradient(135deg, {primary}, {_rgba(primary, 0.72)});color:{btn_ink}">{initials}</div>'

    if not hero_img_src:
        hero_img_src = _build_svg_art_fallback(req.client_name, primary, idx=0)

    # Headline editorial: destaca as 2 últimas palavras com itálico/accent
    words = (copy_data.hero_headline or "").strip().split()
    if len(words) >= 4:
        split_at = len(words) - 2
        hl_main = esc(" ".join(words[:split_at]))
        hl_accent = esc(" ".join(words[split_at:]))
        headline_html = f'{hl_main} <em class="hl-accent" style="color:{primary}">{hl_accent}</em>'
    else:
        headline_html = esc(copy_data.hero_headline)

    # Bento Grid Cards (4 blocos: Cards 1..3 + Card 4 com mockup real de conversa WhatsApp)
    bento_icons = [
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/></svg>',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>',
    ]
    benefits = list(copy_data.benefits[:4])
    while len(benefits) < 4:
        benefits.append({"title": "Atendimento VIP", "desc": "Equipe pronta para responder no WhatsApp em minutos."})

    bento_html = f"""
      <article class="bento-card bento-wide bento-glow" style="background:linear-gradient(135deg, {_rgba(primary, 0.14)}, {bg_surface} 62%);border-color:{_rgba(primary, 0.32)}">
        <div class="bento-top">
          <div class="bento-icon" style="background:{_rgba(primary, 0.16)};color:{primary};border-color:{_rgba(primary, 0.35)}">{bento_icons[0]}</div>
          <span class="bento-num">01</span>
        </div>
        <span class="bento-pill" style="background:{_rgba(primary, 0.15)};color:{primary}">Diferencial Principal</span>
        <h3 class="bento-title">{esc(benefits[0].get('title', ''))}</h3>
        <p class="bento-desc">{esc(benefits[0].get('desc', ''))}</p>
      </article>

      <article class="bento-card bento-narrow">
        <div class="bento-top">
          <div class="bento-icon" style="background:{_rgba(primary, 0.14)};color:{primary};border-color:{_rgba(primary, 0.28)}">{bento_icons[1]}</div>
          <span class="bento-num">02</span>
        </div>
        <h3 class="bento-title">{esc(benefits[1].get('title', ''))}</h3>
        <p class="bento-desc">{esc(benefits[1].get('desc', ''))}</p>
      </article>

      <article class="bento-card bento-narrow">
        <div class="bento-top">
          <div class="bento-icon" style="background:{_rgba(primary, 0.14)};color:{primary};border-color:{_rgba(primary, 0.28)}">{bento_icons[2]}</div>
          <span class="bento-num">03</span>
        </div>
        <h3 class="bento-title">{esc(benefits[2].get('title', ''))}</h3>
        <p class="bento-desc">{esc(benefits[2].get('desc', ''))}</p>
      </article>

      <article class="bento-card bento-wide bento-wa-split">
        <div class="bento-wa-copy">
          <div class="bento-top">
            <div class="bento-icon" style="background:rgba(22,163,74,0.16);color:#22c55e;border-color:rgba(22,163,74,0.35)">{bento_icons[3]}</div>
            <span class="bento-num">04</span>
          </div>
          <h3 class="bento-title">{esc(benefits[3].get('title', ''))}</h3>
          <p class="bento-desc">{esc(benefits[3].get('desc', ''))}</p>
        </div>
        <div class="wa-mini-phone">
          <div class="wa-mini-head">
            <span class="wa-dot"></span>
            <span>{esc(req.client_name)} · Concierge WhatsApp</span>
          </div>
          <div class="wa-bubble wa-in">Olá! Vi a página e gostaria de saber mais sobre {esc(offer_display)}.</div>
          <div class="wa-bubble wa-out" style="background:{primary};color:{btn_ink}">Oi! Que ótimo falar com você 😊 Já vou enviar opções e disponibilidade agora!</div>
        </div>
      </article>
    """

    # Instagram Feed Cards (4 fotos reais / IA)
    ig_captions = [
        ("Bastidores & Padrão", f"Detalhes do nosso dia a dia em {offer_display}", "428"),
        ("Resultado Destaque", "Acabamento de alto nível com atendimento consultivo", "612"),
        ("Guia Rápido", f"Como escolher o melhor em {req.niche.lower()}", "359"),
        ("Clientes Reais ★", "Experiência aprovada do primeiro contato ao resultado", "514"),
    ]
    ig_cards_html = "\n".join(
        f"""
        <a href="{esc(ig_url)}" target="_blank" rel="noopener" class="ig-card">
          <img src="{ig_imgs[i] if i < len(ig_imgs) and ig_imgs[i] else _build_svg_art_fallback(req.client_name, primary, i + 1)}" alt="{esc(title_txt)}" class="ig-photo" />
          <div class="ig-scrim"></div>
          <div class="ig-top-badges">
            <span class="ig-demo-chip">Demonstração</span>
            <span class="ig-type-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
            </span>
          </div>
          <div class="ig-caption-wrap">
            <p class="ig-title">{esc(title_txt)}</p>
            <p class="ig-sub">{esc(sub_txt)}</p>
            <div class="ig-meta">
              <span>♥ {likes} curtidas</span>
              <span>Ver post &rarr;</span>
            </div>
          </div>
        </a>"""
        for i, (title_txt, sub_txt, likes) in enumerate(ig_captions)
    )

    steps_html = "\n".join(
        f"""
        <div class="step-card">
          <div class="step-badge-row">
            <span class="step-circle" style="background:{primary};color:{btn_ink}">0{idx + 1}</span>
            <span class="step-tag" style="color:{primary}">Etapa {idx + 1}</span>
          </div>
          <h4 class="step-title">{esc(s.get('title', ''))}</h4>
          <p class="step-desc">{esc(s.get('desc', ''))}</p>
        </div>"""
        for idx, s in enumerate(copy_data.steps[:3])
    )

    testimonials_html = "\n".join(
        f"""
        <div class="review-card">
          <div class="review-head">
            <span class="stars">★★★★★</span>
            <span class="demo-chip-soft" style="background:{_rgba(primary, 0.14)};color:{primary}">Modelo Ilustrativo</span>
          </div>
          <p class="review-quote">&ldquo;{esc(t.get('quote', ''))}&rdquo;</p>
          <div class="review-author">
            <span class="author-avatar" style="background:{primary};color:{btn_ink}">{esc((t.get('author', 'CL')[:2]).upper())}</span>
            <div>
              <p class="author-name">{esc(t.get('author', ''))}</p>
              <p class="author-sub">Avaliação exemplo Google / WhatsApp</p>
            </div>
          </div>
        </div>"""
        for t in copy_data.testimonials[:3]
    )

    faqs_html = "\n".join(
        f"""
        <div class="faq-card">
          <div class="faq-q-row">
            <span class="faq-badge" style="background:{_rgba(primary, 0.14)};color:{primary}">?</span>
            <h4 class="faq-q">{esc(f.get('q', ''))}</h4>
          </div>
          <p class="faq-a">{esc(f.get('a', ''))}</p>
        </div>"""
        for f in copy_data.faqs[:4]
    )

    year_now = datetime.datetime.now().year

    return f"""<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{esc(req.client_name)} | {esc(offer_display)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}
    html {{ scroll-behavior: smooth; }}
    body {{
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: {bg_page};
      color: {ink_main};
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
      padding-bottom: 84px;
    }}
    a {{ color: inherit; text-decoration: none; }}
    img {{ display: block; max-width: 100%; }}
    .container {{ width: 100%; max-width: 1160px; margin: 0 auto; padding: 0 24px; }}

    /* Studio Chrome Case Presentation Bar */
    .studio-chrome {{
      background: #0b0d12;
      color: #cbd5e1;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      padding: 10px 20px;
      font-size: 11px;
    }}
    .studio-chrome-inner {{
      max-width: 1160px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }}
    .chrome-dots {{ display: flex; align-items: center; gap: 6px; }}
    .chrome-dot {{ width: 9px; height: 9px; border-radius: 50%; display: inline-block; }}
    .chrome-url {{
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.09);
      padding: 4px 12px;
      border-radius: 999px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      color: #e2e8f0;
      font-size: 11px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }}
    .chrome-badge {{
      color: {primary};
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-size: 10px;
    }}

    /* Header */
    .site-header {{
      position: sticky;
      top: 0;
      z-index: 40;
      background: {glass_bg};
      backdrop-filter: blur(16px);
      border-bottom: 1px solid {border_col};
    }}
    .header-inner {{
      max-width: 1160px;
      margin: 0 auto;
      padding: 14px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }}
    .brand-group {{ display: flex; align-items: center; gap: 12px; min-width: 0; }}
    .brand-logo-img {{
      width: 42px; height: 42px; border-radius: 12px; object-fit: cover;
      border: 1px solid {border_col}; background: #ffffff;
    }}
    .brand-logo-monogram {{
      width: 42px; height: 42px; border-radius: 12px; display: flex;
      align-items: center; justify-content: center; font-weight: 800; font-size: 14px;
      box-shadow: 0 8px 20px {_rgba(primary, 0.25)};
    }}
    .brand-name {{ font-weight: 800; font-size: 16px; letter-spacing: -0.02em; line-height: 1.15; }}
    .brand-sub {{ font-size: 11.5px; color: {ink_muted}; }}
    .header-actions {{ display: flex; align-items: center; gap: 10px; flex-shrink: 0; }}
    .btn-ig-pill {{
      display: inline-flex; align-items: center; gap: 6px;
      border: 1px solid {border_col}; background: {bg_surface}; color: {ink_main};
      border-radius: 12px; padding: 9px 14px; font-size: 12px; font-weight: 600;
    }}
    .btn-primary-sm {{
      display: inline-flex; align-items: center; gap: 8px;
      border-radius: 12px; padding: 10px 18px; font-size: 12.5px; font-weight: 700;
      box-shadow: 0 10px 24px {_rgba(primary, 0.28)};
    }}

    /* Hero Editorial */
    .hero-section {{
      background: {hero_bg};
      padding: 58px 0 42px;
      position: relative;
      overflow: hidden;
    }}
    .hero-grid {{
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
      gap: 44px;
      align-items: center;
    }}
    .hero-eyebrow {{
      display: inline-flex; align-items: center; gap: 8px;
      font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.16em;
      color: {primary}; margin-bottom: 16px;
    }}
    .eyebrow-bar {{ width: 22px; height: 2px; background: {primary}; border-radius: 2px; }}
    .hero-h1 {{
      font-family: {heading_font};
      font-size: clamp(2.1rem, 3.85vw, 3.25rem);
      font-weight: 700;
      line-height: 1.09;
      letter-spacing: -0.025em;
      margin-bottom: 18px;
    }}
    .hl-accent {{ font-style: italic; font-weight: 700; }}
    .hero-sub {{
      font-size: 16.5px;
      color: {ink_muted};
      max-width: 540px;
      line-height: 1.65;
      margin-bottom: 26px;
    }}
    .hero-cta-row {{ display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 12px; }}
    .btn-hero-main {{
      display: inline-flex; align-items: center; justify-content: center; gap: 10px;
      padding: 15px 28px; border-radius: 14px; font-size: 14.5px; font-weight: 800;
      box-shadow: 0 16px 34px {_rgba(primary, 0.34)};
    }}
    .btn-hero-ghost {{
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 15px 22px; border-radius: 14px; font-size: 13.5px; font-weight: 600;
      border: 1px solid {border_col}; background: {bg_surface}; color: {ink_main};
    }}
    .micro-trust {{ font-size: 12px; color: {ink_muted}; margin-bottom: 26px; }}
    .hero-kpis {{
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px; padding-top: 20px; border-top: 1px solid {border_col}; max-width: 500px;
    }}
    .kpi-val {{ font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }}
    .kpi-lbl {{ font-size: 11.5px; color: {ink_muted}; margin-top: 2px; }}

    /* Hero Visual Photo Frame */
    .hero-frame-wrap {{ position: relative; }}
    .hero-aura {{
      position: absolute; inset: -16px; border-radius: 32px;
      background: {primary}; opacity: 0.16; filter: blur(36px); pointer-events: none;
    }}
    .hero-visual-card {{
      position: relative;
      border-radius: 26px;
      overflow: hidden;
      border: 1px solid {border_col};
      aspect-ratio: 4 / 4.35;
      background: {bg_surface};
      box-shadow: 0 28px 60px rgba(0, 0, 0, 0.35);
    }}
    .hero-photo {{ width: 100%; height: 100%; object-fit: cover; }}
    .hero-photo-scrim {{
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(8,9,12,0.12) 0%, transparent 45%, rgba(8,9,12,0.88) 100%);
    }}
    .hero-top-pill {{
      position: absolute; top: 16px; left: 16px; right: 16px;
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
    }}
    .glass-tag {{
      background: rgba(10, 12, 16, 0.72); backdrop-filter: blur(10px);
      border: 1px solid rgba(255,255,255,0.16); color: #ffffff;
      border-radius: 999px; padding: 6px 12px; font-size: 11px; font-weight: 600;
    }}
    .hero-bottom-widget {{
      position: absolute; bottom: 16px; left: 16px; right: 16px;
      background: rgba(12, 14, 20, 0.84); backdrop-filter: blur(14px);
      border: 1px solid rgba(255,255,255,0.15); border-radius: 18px;
      padding: 13px 15px; color: #ffffff;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
    }}
    .widget-title {{ font-size: 13px; font-weight: 700; color: #ffffff; }}
    .widget-status {{
      font-size: 11px; color: #4ade80; font-weight: 600;
      display: flex; align-items: center; gap: 6px; margin-top: 2px;
    }}
    .pulse-green {{
      width: 7px; height: 7px; border-radius: 50%; background: #22c55e;
      box-shadow: 0 0 0 3px rgba(34,197,94,0.28);
    }}
    .widget-cta {{
      background: #16a34a; color: #ffffff; border-radius: 999px;
      padding: 8px 14px; font-size: 11.5px; font-weight: 700; white-space: nowrap;
    }}

    /* VIP Inline Pre-Qualification Strip */
    .vip-strip-wrap {{ margin-top: -12px; position: relative; z-index: 10; padding-bottom: 48px; }}
    .vip-strip {{
      background: {bg_surface};
      border: 1px solid {border_col};
      border-radius: 20px;
      padding: 18px 22px;
      box-shadow: 0 18px 42px rgba(0, 0, 0, { '0.06' if is_clinic else '0.32' });
      display: grid;
      grid-template-columns: 240px 1fr;
      gap: 18px;
      align-items: center;
    }}
    .vip-strip-label {{ font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: {primary}; }}
    .vip-strip-title {{ font-size: 14px; font-weight: 700; margin-top: 2px; }}
    .vip-form-row {{ display: grid; grid-template-columns: 1fr 1fr 1.2fr auto; gap: 10px; }}
    .vip-input {{
      width: 100%; border-radius: 11px; border: 1px solid { 'rgba(17,24,39,0.18)' if is_clinic else 'rgba(255,255,255,0.16)' };
      background: {bg_alt}; color: {ink_main}; padding: 11px 13px;
      font-size: 12.5px; font-family: inherit; outline: none;
    }}
    .vip-submit {{
      border: 0; border-radius: 11px; padding: 11px 20px; font-size: 12.5px; font-weight: 800;
      cursor: pointer; white-space: nowrap;
    }}

    /* Sections */
    .band {{ padding: 62px 0; border-top: 1px solid {border_col}; }}
    .band-alt {{ background: {bg_alt}; }}
    .sec-head {{ max-width: 650px; margin-bottom: 34px; }}
    .sec-head-center {{ text-align: center; margin-left: auto; margin-right: auto; }}
    .sec-eyebrow {{
      font-size: 11px; font-weight: 800; text-transform: uppercase;
      letter-spacing: 0.14em; color: {primary}; display: block; margin-bottom: 8px;
    }}
    .sec-h2 {{
      font-family: {heading_font};
      font-size: clamp(1.65rem, 2.9vw, 2.35rem);
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -0.02em;
    }}
    .sec-sub {{ font-size: 14.5px; color: {ink_muted}; margin-top: 10px; }}

    /* Bento Grid */
    .bento-grid {{ display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }}
    .bento-wide {{ grid-column: span 7; }}
    .bento-narrow {{ grid-column: span 5; }}
    .bento-card {{
      background: {bg_surface};
      border: 1px solid {border_col};
      border-radius: 22px;
      padding: 26px;
      display: flex; flex-direction: column; justify-content: flex-start;
    }}
    .bento-top {{ display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 18px; }}
    .bento-icon {{
      width: 44px; height: 44px; border-radius: 13px; border: 1px solid transparent;
      display: flex; align-items: center; justify-content: center; padding: 10px;
    }}
    .bento-num {{ font-family: ui-monospace, monospace; font-size: 12px; font-weight: 700; color: {ink_muted}; opacity: 0.55; }}
    .bento-pill {{
      display: inline-block; align-self: flex-start; border-radius: 999px;
      padding: 4px 10px; font-size: 10.5px; font-weight: 700; margin-bottom: 10px;
    }}
    .bento-title {{ font-size: 18px; font-weight: 700; letter-spacing: -0.01em; margin-bottom: 8px; }}
    .bento-desc {{ font-size: 13.5px; color: {ink_muted}; line-height: 1.6; }}

    .bento-wa-split {{
      display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 18px; align-items: center;
    }}
    .wa-mini-phone {{
      background: #0b141a; border: 1px solid rgba(255,255,255,0.12);
      border-radius: 16px; padding: 12px; display: flex; flex-direction: column; gap: 8px;
    }}
    .wa-mini-head {{
      display: flex; align-items: center; gap: 7px; font-size: 10.5px; font-weight: 700;
      color: #e2e8f0; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 7px;
    }}
    .wa-dot {{ width: 7px; height: 7px; border-radius: 50%; background: #22c55e; }}
    .wa-bubble {{ font-size: 11px; line-height: 1.4; padding: 8px 10px; border-radius: 10px; max-width: 92%; }}
    .wa-in {{ background: #202c33; color: #f1f5f9; align-self: flex-start; border-top-left-radius: 2px; }}
    .wa-out {{ align-self: flex-end; border-top-right-radius: 2px; font-weight: 600; }}

    /* Instagram Vitrine Integrada */
    .ig-profile-bar {{
      background: {bg_surface};
      border: 1px solid {border_col};
      border-radius: 22px;
      padding: 18px 22px;
      margin-bottom: 20px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
    }}
    .ig-profile-left {{ display: flex; align-items: center; gap: 14px; }}
    .ig-avatar-ring {{
      padding: 3px; border-radius: 50%;
      background: linear-gradient(135deg, #f59e0b, #ec4899, #8b5cf6);
    }}
    .ig-avatar-inner {{
      width: 46px; height: 46px; border-radius: 50%; background: {bg_page};
      display: flex; align-items: center; justify-content: center; overflow: hidden;
      font-weight: 800; font-size: 14px; color: {ink_main};
    }}
    .ig-avatar-inner img {{ width: 100%; height: 100%; object-fit: cover; }}
    .ig-handle-line {{ display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 800; }}
    .ig-verified {{ width: 15px; height: 15px; color: #38bdf8; }}
    .ig-bio {{ font-size: 12px; color: {ink_muted}; margin-top: 2px; }}
    .btn-ig-grad {{
      background: linear-gradient(135deg, #f59e0b, #ec4899, #6366f1);
      color: #ffffff; border-radius: 12px; padding: 11px 20px;
      font-size: 12.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 7px;
      box-shadow: 0 10px 24px rgba(236, 72, 153, 0.25);
    }}

    .ig-grid {{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }}
    .ig-card {{
      position: relative; aspect-ratio: 4 / 5; border-radius: 18px; overflow: hidden;
      border: 1px solid {border_col}; display: flex; flex-direction: column; justify-content: space-between;
      background: {bg_surface};
    }}
    .ig-photo {{ position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }}
    .ig-scrim {{
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(0,0,0,0.28) 0%, transparent 38%, rgba(6,8,12,0.92) 100%);
    }}
    .ig-top-badges {{
      position: relative; z-index: 2; padding: 12px;
      display: flex; align-items: center; justify-content: space-between;
    }}
    .ig-demo-chip {{
      background: rgba(0,0,0,0.58); backdrop-filter: blur(8px); color: #ffffff;
      border: 1px solid rgba(255,255,255,0.18); border-radius: 999px;
      font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
      padding: 3px 8px;
    }}
    .ig-type-icon {{ width: 18px; height: 18px; color: rgba(255,255,255,0.88); }}
    .ig-caption-wrap {{ position: relative; z-index: 2; padding: 14px; color: #ffffff; }}
    .ig-title {{ font-size: 13px; font-weight: 700; line-height: 1.25; }}
    .ig-sub {{ font-size: 11px; color: rgba(255,255,255,0.78); margin-top: 4px; line-height: 1.35; }}
    .ig-meta {{
      margin-top: 9px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.16);
      display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 700; color: #fbcfe8;
    }}

    /* Comparativo + Passos */
    .comp-grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin-bottom: 44px; }}
    .comp-card {{ background: {bg_surface}; border: 1px solid {border_col}; border-radius: 20px; padding: 24px; }}
    .comp-title-bad {{ font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #fb7185; margin-bottom: 14px; }}
    .comp-title-good {{ font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 14px; }}
    .comp-list {{ list-style: none; display: flex; flex-direction: column; gap: 10px; font-size: 13.5px; }}
    .comp-list-bad {{ color: {ink_muted}; }}

    .steps-grid {{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }}
    .step-card {{ background: {bg_surface}; border: 1px solid {border_col}; border-radius: 20px; padding: 22px; }}
    .step-badge-row {{ display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }}
    .step-circle {{
      width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      font-size: 12px; font-weight: 800;
    }}
    .step-tag {{ font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; }}
    .step-title {{ font-size: 16px; font-weight: 700; margin-bottom: 6px; }}
    .step-desc {{ font-size: 13px; color: {ink_muted}; line-height: 1.55; }}

    /* Prova Social + FAQ */
    .reviews-grid {{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }}
    .review-card {{
      background: {bg_surface}; border: 1px solid {border_col}; border-radius: 20px;
      padding: 22px; display: flex; flex-direction: column; justify-content: space-between;
    }}
    .review-head {{ display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }}
    .stars {{ color: #fbbf24; font-size: 13px; letter-spacing: 2px; }}
    .demo-chip-soft {{ font-size: 10px; font-weight: 700; padding: 3px 9px; border-radius: 999px; }}
    .review-quote {{ font-size: 13.5px; line-height: 1.6; margin-bottom: 18px; }}
    .review-author {{ display: flex; align-items: center; gap: 10px; padding-top: 14px; border-top: 1px solid {border_col}; }}
    .author-avatar {{
      width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      font-size: 11px; font-weight: 800; flex-shrink: 0;
    }}
    .author-name {{ font-size: 12.5px; font-weight: 700; }}
    .author-sub {{ font-size: 10.5px; color: {ink_muted}; }}

    .faq-grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }}
    .faq-card {{ background: {bg_surface}; border: 1px solid {border_col}; border-radius: 18px; padding: 20px; }}
    .faq-q-row {{ display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }}
    .faq-badge {{
      width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
      font-size: 12px; font-weight: 800; flex-shrink: 0;
    }}
    .faq-q {{ font-size: 14.5px; font-weight: 700; line-height: 1.3; }}
    .faq-a {{ font-size: 13px; color: {ink_muted}; line-height: 1.55; padding-left: 34px; }}

    /* Final CTA */
    .final-cta-box {{
      background: linear-gradient(135deg, {_rgba(primary, 0.22)}, {bg_surface} 62%);
      border: 1px solid {_rgba(primary, 0.42)};
      border-radius: 28px;
      padding: 46px 32px;
      text-align: center;
    }}
    .final-h2 {{ font-family: {heading_font}; font-size: clamp(1.65rem, 3vw, 2.3rem); font-weight: 700; margin-bottom: 12px; }}
    .final-sub {{ font-size: 14.5px; color: {ink_muted}; max-width: 560px; margin: 0 auto 24px; }}
    .final-actions {{ display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; }}

    /* Footer */
    .site-footer {{
      border-top: 1px solid {border_col};
      background: {bg_dark_band};
      color: #94a3b8;
      padding: 28px 24px;
      text-align: center;
      font-size: 12px;
    }}

    /* Botão Flutuante WhatsApp (Desktop & Mobile) */
    .wa-float-btn {{
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 60;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: #16a34a;
      color: #ffffff;
      border-radius: 999px;
      padding: 13px 20px;
      font-size: 13px;
      font-weight: 800;
      box-shadow: 0 14px 34px rgba(22, 163, 74, 0.45), 0 0 0 4px rgba(22, 163, 74, 0.20);
    }}
    .wa-float-btn svg {{ width: 22px; height: 22px; flex-shrink: 0; }}

    @media (max-width: 960px) {{
      .hero-grid, .vip-strip, .bento-wa-split, .comp-grid, .faq-grid {{ grid-template-columns: 1fr; }}
      .bento-wide, .bento-narrow {{ grid-column: span 12; }}
      .ig-grid {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
      .steps-grid, .reviews-grid {{ grid-template-columns: 1fr; }}
      .vip-form-row {{ grid-template-columns: 1fr; }}
      .btn-ig-pill {{ display: none; }}
    }}
  </style>
</head>
<body>
  <div class="studio-chrome">
    <div class="studio-chrome-inner">
      <div class="chrome-dots">
        <span class="chrome-dot" style="background:#ef4444"></span>
        <span class="chrome-dot" style="background:#f59e0b"></span>
        <span class="chrome-dot" style="background:#22c55e"></span>
      </div>
      <div class="chrome-url">
        <span>🔒</span>
        <span>https://www.{esc(slug)}.com.br</span>
      </div>
      <span class="chrome-badge">Modelo Demonstrativo · {esc(req.client_name)}</span>
    </div>
  </div>

  <header class="site-header">
    <div class="header-inner">
      <div class="brand-group">
        {logo_el}
        <div>
          <p class="brand-name">{esc(req.client_name)}</p>
          <p class="brand-sub">{esc(req.niche)}{city_badge}</p>
        </div>
      </div>
      <div class="header-actions">
        <a href="{esc(ig_url)}" target="_blank" rel="noopener" class="btn-ig-pill">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
          {esc(ig_handle)}
        </a>
        <a href="{esc(wa_url)}" target="_blank" rel="noopener" class="btn-primary-sm" style="background:{primary};color:{btn_ink}">
          {esc(copy_data.hero_cta)}
        </a>
      </div>
    </div>
  </header>

  <section class="hero-section">
    <div class="container hero-grid">
      <div>
        <div class="hero-eyebrow">
          <span class="eyebrow-bar"></span>
          <span>{esc(copy_data.hero_badge)}</span>
        </div>
        <h1 class="hero-h1">{headline_html}</h1>
        <p class="hero-sub">{esc(copy_data.hero_subheadline)}</p>
        <div class="hero-cta-row">
          <a href="{esc(wa_url)}" target="_blank" rel="noopener" class="btn-hero-main" style="background:{primary};color:{btn_ink}">
            <span>{esc(copy_data.hero_cta)}</span>
            <span>&rarr;</span>
          </a>
          <a href="#instagram" class="btn-hero-ghost">
            Ver Vitrine Instagram
          </a>
        </div>
        <p class="micro-trust">✓ Orçamento sem compromisso · Resposta ágil em horário comercial · Equipe especializada</p>

        <div class="hero-kpis">
          <div>
            <p class="kpi-val">4.9 ★</p>
            <p class="kpi-lbl">Avaliação média</p>
          </div>
          <div>
            <p class="kpi-val">&lt; 5 min</p>
            <p class="kpi-lbl">Retorno no WhatsApp</p>
          </div>
          <div>
            <p class="kpi-val">+Vendas</p>
            <p class="kpi-lbl">Página de alta conversão</p>
          </div>
        </div>
      </div>

      <div class="hero-frame-wrap">
        <div class="hero-aura"></div>
        <div class="hero-visual-card">
          <img src="{hero_img_src}" alt="{esc(req.client_name)}" class="hero-photo" />
          <div class="hero-photo-scrim"></div>
          <div class="hero-top-pill">
            <span class="glass-tag">{esc(offer_display)}</span>
            <span class="glass-tag">{esc(city_label or 'Atendimento VIP')}</span>
          </div>
          <div class="hero-bottom-widget">
            <div>
              <p class="widget-title">{esc(req.client_name)}</p>
              <p class="widget-status"><span class="pulse-green"></span> WhatsApp Online Agora</p>
            </div>
            <a href="{esc(wa_url)}" target="_blank" rel="noopener" class="widget-cta">Chamar &rarr;</a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="vip-strip-wrap">
    <div class="container">
      <div class="vip-strip">
        <div>
          <p class="vip-strip-label">Pré-atendimento em 15s</p>
          <p class="vip-strip-title">Já direciona pronto para o WhatsApp:</p>
        </div>
        <form id="waHeroForm" class="vip-form-row">
          <input id="waNome" type="text" required placeholder="Seu nome" class="vip-input" />
          <input id="waTel" type="tel" required placeholder="WhatsApp (DDD)" class="vip-input" />
          <input id="waAssunto" type="text" value="{esc(offer_display)}" placeholder="Assunto / interesse" class="vip-input" />
          <button type="submit" class="vip-submit" style="background:{primary};color:{btn_ink}">Enviar no WhatsApp &rarr;</button>
        </form>
      </div>
    </div>
  </section>

  <section id="diferenciais" class="band band-alt">
    <div class="container">
      <div class="sec-head">
        <span class="sec-eyebrow">Diferenciais Exclusivos</span>
        <h2 class="sec-h2">Por que escolher a {esc(req.client_name)}</h2>
        <p class="sec-sub">Apresentação pensada para transmitir valor real antes mesmo da conversa sobre orçamento.</p>
      </div>
      <div class="bento-grid">
        {bento_html}
      </div>
    </div>
  </section>

  <section id="instagram" class="band">
    <div class="container">
      <div class="sec-head">
        <span class="sec-eyebrow">Vitrine Integrada · Demonstração</span>
        <h2 class="sec-h2">Instagram {esc(ig_handle)} conectado direto na página</h2>
        <p class="sec-sub">O cliente comprova bastidores e resultados sem sair do funil de vendas da sua página.</p>
      </div>

      <div class="ig-profile-bar">
        <div class="ig-profile-left">
          <div class="ig-avatar-ring">
            <div class="ig-avatar-inner">
              {logo_el}
            </div>
          </div>
          <div>
            <p class="ig-handle-line">
              <span>{esc(ig_handle)}</span>
              <svg class="ig-verified" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.39 2.39 3.38-.49.49 3.38L20.65 9.67l-1.56 3.04.88 3.29-3.04 1.56-2.39 2.39-3.29-.88L8.21 20.65 5.82 18.26l-3.38.49-.49-3.38L0 13l1.56-3.04L.68 6.67 3.72 5.11 6.11 2.72l3.29.88L12 2zm-1.1 12.6l5.3-5.3-1.4-1.4-3.9 3.88-1.9-1.88-1.4 1.4 3.3 3.3z"/></svg>
            </p>
            <p class="ig-bio">{esc(req.client_name)} · {esc(req.niche)}{city_badge} · Bastidores &amp; Portfólio Oficial</p>
          </div>
        </div>
        <a href="{esc(ig_url)}" target="_blank" rel="noopener" class="btn-ig-grad">
          <span>Seguir {esc(ig_handle)}</span>
          <span>&rarr;</span>
        </a>
      </div>

      <div class="ig-grid">
        {ig_cards_html}
      </div>
    </div>
  </section>

  <section id="como-funciona" class="band band-alt">
    <div class="container">
      <div class="comp-grid">
        <div class="comp-card">
          <p class="comp-title-bad">✕ O que você evita aqui</p>
          <ul class="comp-list comp-list-bad">
            <li>• Mensagens no WhatsApp sem resposta ou sem clareza</li>
            <li>• Atendimento genérico sem entender sua necessidade</li>
            <li>• Falta de transparência sobre etapas, prazos e condições</li>
          </ul>
        </div>
        <div class="comp-card" style="border-color:{_rgba(primary, 0.45)}">
          <p class="comp-title-good" style="color:{primary}">✓ Padrão {esc(req.client_name)}</p>
          <ul class="comp-list">
            <li>✓ Atendimento ágil, próximo e 100% consultivo no WhatsApp</li>
            <li>✓ Solução personalizada em {esc(offer_display)}</li>
            <li>✓ Clareza total e acompanhamento dedicado em cada etapa</li>
          </ul>
        </div>
      </div>

      <div class="sec-head sec-head-center">
        <span class="sec-eyebrow">Jornada Sem Atrito</span>
        <h2 class="sec-h2">Como funciona em 3 passos simples</h2>
      </div>
      <div class="steps-grid">
        {steps_html}
      </div>
    </div>
  </section>

  <section id="provas-faq" class="band">
    <div class="container">
      <div class="sec-head sec-head-center">
        <span class="sec-eyebrow">Confiança Comprovada</span>
        <h2 class="sec-h2">Avaliações de clientes que recomendam</h2>
      </div>
      <div class="reviews-grid" style="margin-bottom: 54px;">
        {testimonials_html}
      </div>

      <div class="sec-head sec-head-center">
        <span class="sec-eyebrow">Quebra de Objeções</span>
        <h2 class="sec-h2">Perguntas frequentes</h2>
      </div>
      <div class="faq-grid">
        {faqs_html}
      </div>
    </div>
  </section>

  <section class="band band-alt">
    <div class="container">
      <div class="final-cta-box">
        <h2 class="final-h2">Pronto para atender seus novos clientes com a {esc(req.client_name)}?</h2>
        <p class="final-sub">Toque no botão abaixo para abrir o WhatsApp agora mesmo e receber atendimento prioritário da nossa equipe.</p>
        <div class="final-actions">
          <a href="{esc(wa_url)}" target="_blank" rel="noopener" class="btn-hero-main" style="background:{primary};color:{btn_ink}">
            {esc(copy_data.hero_cta)} &rarr;
          </a>
          <a href="{esc(ig_url)}" target="_blank" rel="noopener" class="btn-hero-ghost">
            Ver Instagram {esc(ig_handle)}
          </a>
        </div>
      </div>
    </div>
  </section>

  <footer class="site-footer">
    <p>© {year_now} {esc(req.client_name)} · {esc(req.niche)}{city_badge} · Instagram: {esc(ig_handle)}</p>
    <p style="margin-top:6px;opacity:0.75">Modelo visual demonstrativo de alto impacto para visualização de potencial comercial.</p>
  </footer>

  <a href="{esc(wa_url)}" target="_blank" rel="noopener" class="wa-float-btn" aria-label="Chamar no WhatsApp agora">
    <svg fill="currentColor" viewBox="0 0 24 24"><path d="M20.52 3.48A11.86 11.86 0 0012.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.33-1.66a11.86 11.86 0 005.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42zM12.07 21.8h-.01a9.86 9.86 0 01-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.87 9.87 0 01-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 012.9 6.99c0 5.45-4.44 9.9-9.88 9.9zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.03-1.05 2.5 0 1.48 1.08 2.9 1.23 3.1.15.2 2.12 3.24 5.14 4.54.72.31 1.28.5 1.72.64.72.23 1.38.2 1.9.12.58-.09 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35z"/></svg>
    <span>Chamar no WhatsApp</span>
  </a>

  <script>
    (function() {{
      var form = document.getElementById('waHeroForm');
      if (!form) return;
      form.addEventListener('submit', function(e) {{
        e.preventDefault();
        var nome = (document.getElementById('waNome') || {{}}).value || '';
        var tel = (document.getElementById('waTel') || {{}}).value || '';
        var assunto = (document.getElementById('waAssunto') || {{}}).value || '';
        var text = 'Olá! Meu nome é ' + nome + ' (' + tel + '). Vim pela página da {esc(req.client_name)} e tenho interesse em: ' + assunto;
        var base = '{("https://wa.me/" + wa_digits) if wa_digits else "https://wa.me/"}';
        window.open(base + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
      }});
    }})();
  </script>
</body>
</html>"""


def _find_chromium_binary() -> str | None:
    for name in ("google-chrome", "chromium", "chromium-browser", "msedge", "microsoft-edge"):
        found = shutil.which(name)
        if found:
            return found

    if sys.platform == "win32":
        local_app = os.environ.get("LOCALAPPDATA", "")
        win_candidates = [
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            os.path.join(local_app, r"Google\Chrome\Application\chrome.exe") if local_app else "",
            os.path.join(local_app, r"Microsoft\Edge\Application\msedge.exe") if local_app else "",
        ]
        for path in win_candidates:
            if path and os.path.exists(path):
                return path
    elif sys.platform == "darwin":
        mac_candidates = [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ]
        for path in mac_candidates:
            if os.path.exists(path):
                return path
    return None


async def capture_html_to_png_data_url(
    html_code: str,
    width: int = 1240,
    scale: float = 1.5,
) -> str:
    browser_bin = _find_chromium_binary()
    if not browser_bin:
        return ""

    try:
        import websockets
    except Exception:
        return ""

    proc = None
    try:
        with tempfile.TemporaryDirectory() as tmp_dir:
            html_path = os.path.join(tmp_dir, "landing.html")
            with open(html_path, "w", encoding="utf-8") as f:
                f.write(html_code)

            profile_dir = os.path.join(tmp_dir, "chrome-profile")
            file_uri = f"file:///{html_path.lstrip('/').replace(os.sep, '/')}"

            cmd = [
                browser_bin,
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                "--disable-dev-shm-usage",
                "--remote-debugging-port=0",
                f"--user-data-dir={profile_dir}",
            ]
            if sys.platform != "win32":
                cmd.append("--no-sandbox")
            cmd.append(file_uri)

            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )

            # Aguarda porta DevTools na saída de stderr
            ws_url = None
            loop = asyncio.get_running_loop()
            deadline = loop.time() + 10.0
            while loop.time() < deadline:
                if proc.poll() is not None:
                    break
                line = await loop.run_in_executor(None, proc.stderr.readline)  # type: ignore[arg-type]
                if not line:
                    await asyncio.sleep(0.05)
                    continue
                m = re.search(r"(ws://127\.0\.0\.1:\d+/\S+|ws://localhost:\d+/\S+)", line)
                if m:
                    ws_url = m.group(1)
                    break

            if not ws_url:
                return ""

            port_match = re.search(r":(\d+)/", ws_url)
            if not port_match:
                return ""
            port = port_match.group(1)

            def _fetch_targets() -> list[dict[str, str]]:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=4) as r:
                    return json.loads(r.read().decode("utf-8"))

            targets = await loop.run_in_executor(None, _fetch_targets)
            page_ws = next((t.get("webSocketDebuggerUrl") for t in targets if t.get("type") == "page"), None)
            if not page_ws:
                return ""

            async with websockets.connect(page_ws, max_size=60 * 1024 * 1024) as ws:
                msg_id = 0

                async def cdp(method: str, params: dict[str, object] | None = None) -> dict:
                    nonlocal msg_id
                    msg_id += 1
                    cid = msg_id
                    await ws.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
                    while True:
                        raw_msg = await asyncio.wait_for(ws.recv(), timeout=15.0)
                        parsed = json.loads(raw_msg)
                        if parsed.get("id") == cid:
                            return parsed.get("result") or {}

                await cdp("Page.enable")
                await cdp(
                    "Emulation.setDeviceMetricsOverride",
                    {
                        "width": width,
                        "height": 900,
                        "deviceScaleFactor": scale,
                        "mobile": width < 600,
                    },
                )
                # Aguarda fontes + imagens decodificarem antes de medir a altura real
                await cdp(
                    "Runtime.evaluate",
                    {
                        "expression": (
                            "(async () => {"
                            "  if (document.fonts && document.fonts.ready) { try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2200))]); } catch {} }"
                            "  const imgs = Array.from(document.images || []);"
                            "  await Promise.race([Promise.all(imgs.map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r; }))), new Promise(r => setTimeout(r, 2000))]);"
                            "  return document.documentElement.scrollHeight;"
                            "})()"
                        ),
                        "awaitPromise": True,
                    },
                )
                await asyncio.sleep(0.18)
                metrics = await cdp("Runtime.evaluate", {"expression": "Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)"})
                scroll_h = int((metrics.get("result") or {}).get("value") or 2600)
                clamped_h = max(800, min(scroll_h, 9500))

                await cdp(
                    "Emulation.setDeviceMetricsOverride",
                    {
                        "width": width,
                        "height": clamped_h,
                        "deviceScaleFactor": scale,
                        "mobile": width < 600,
                    },
                )
                await asyncio.sleep(0.12)
                shot = await cdp(
                    "Page.captureScreenshot",
                    {"format": "png", "captureBeyondViewport": True, "fromSurface": True},
                )
                b64_png = str(shot.get("data") or "")
                if not b64_png:
                    return ""

                return f"data:image/png;base64,{b64_png}"
    except Exception:
        return ""
    finally:
        if proc and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=2)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


def build_lovable_prompt(
    client_name: str,
    niche: str,
    city: str,
    offer: str,
    target_audience: str,
    whatsapp_number: str,
    instagram_handle: str,
    primary_color: str,
    secondary_color: str,
    logo_url: str,
    style: str,
    lovable_preset: str,
    lovable_notes: str,
    copy_data: LandingPageSectionCopy | None = None,
) -> str:
    ig_handle, ig_url = _resolve_instagram(instagram_handle, client_name)
    wa_digits = _clean_wa_digits(whatsapp_number)
    wa_base = f"https://wa.me/{wa_digits}" if wa_digits else "https://wa.me/"
    offer_display = offer.strip() or niche.strip() or "Atendimento Especializado"
    city_txt = f" em {city.strip()}" if city.strip() else ""

    preset_direction = {
        "luxury_editorial": "Visual Editorial de Luxo: fundo obsidian (#08090c), tipografia serifada elegante (Playfair Display) para headlines combinada com Plus Jakarta Sans para leitura, bordas ultrafinas rgba(255,255,255,0.09), iluminação radial suave e fotos com alto contraste editorial.",
        "clean_minimal": "Visual Clean Studio / Apple Minimalist: fundo off-white porcelana (#faf9f6), cartões brancos elevados com sombra difusa sutil, muito respiro, tipografia precisa, tons neutros e destaque cirúrgico na cor da marca.",
        "high_conversion": "Visual Direto de Alta Conversão: dobra escura cinematográfica contrastando com blocos claros escaneáveis, hierarquia de leitura agressiva focada no botão do WhatsApp, badges de confiança e senso de urgência elegante.",
    }.get(
        lovable_preset,
        (
            "Visual Clean & Minimalista Premium (#faf9f6 com cartões brancos elegantes e tipografia Playfair Display + Plus Jakarta Sans)."
            if style == "clean_clinic"
            else "Visual Contraste Alto Focado em Conversão Direta."
            if style == "direct_conversion"
            else "Visual Editorial Escuro Alto Padrão (#08090c, tipografia Playfair Display + Plus Jakarta Sans, brilho sutil na cor da marca)."
        ),
    )

    headline_example = copy_data.hero_headline if copy_data else f"Solução completa em {offer_display} com padrão superior"
    sub_example = copy_data.hero_subheadline if copy_data else f"Atendimento consultivo e ágil na {client_name}{city_txt}."
    cta_example = copy_data.hero_cta if copy_data else "Falar no WhatsApp Agora"

    benefits_block = ""
    if copy_data and copy_data.benefits:
        benefits_block = "\n".join(f"  - {b.get('title')}: {b.get('desc')}" for b in copy_data.benefits[:4])
    else:
        benefits_block = (
            "  - Atendimento Consultivo Personalizado\n"
            "  - Agilidade Real no WhatsApp (resposta em minutos)\n"
            "  - Qualidade e Acabamento Comprovados\n"
            "  - Transparência Total de Prazos e Valores"
        )

    extra_block = f"\n7. REQUISITOS EXTRAS PERSONALIZADOS DO CLIENTE:\n{lovable_notes.strip()}\n" if lovable_notes.strip() else ""
    logo_note = f"- URL da Logo oficial para o Header e Footer: {logo_url.strip()}" if logo_url.strip() else f"- Crie um monograma/logo elegante para '{client_name}' no Header."

    return (
        f"Crie uma Landing Page de altíssima conversão (padrão agência premium / Framer / Webflow, 100% em Português do Brasil) para a empresa abaixo, estruturada com React, Tailwind CSS, Lucide Icons e animações suaves de scroll:\n\n"
        f"1. DADOS DO NEGÓCIO:\n"
        f"- Empresa: {client_name}\n"
        f"- Nicho / Segmento: {niche}{city_txt}\n"
        f"- Oferta / Serviço Principal: {offer_display}\n"
        f"- Público-Alvo: {target_audience.strip() or 'Clientes locais buscando qualidade e atendimento rápido'}\n"
        f"- WhatsApp de Conversão: {wa_base} (preencher mensagem automática com nome e interesse)\n"
        f"- Instagram Oficial: {ig_handle} ({ig_url})\n"
        f"{logo_note}\n\n"
        f"2. DIREÇÃO VISUAL & PALETA DE CORES (OBRIGATÓRIO):\n"
        f"- Cor Primária / Acento: {primary_color}\n"
        f"- Cor Secundária / Base: {secondary_color}\n"
        f"- Estética: {preset_direction}\n"
        f"- Gere/use imagens fotográficas reais e coerentes com o nicho '{niche}' (nunca deixe caixas cinzas ou ícones vazios sem foto no Hero e no Instagram!).\n\n"
        f"3. ARQUITETURA OBRIGATÓRIA EM 7 SEÇÕES DE ALTA CONVERSÃO:\n"
        f"- SEÇÃO 1 (Navbar Minimalista Sticky): Logo/nome, botão discreto levando ao {ig_handle} e botão CTA principal '{cta_example}'.\n"
        f"- SEÇÃO 2 (Hero Split Cinematográfico 2 Colunas): Esquerda com eyebrow limpa, Headline '{headline_example}', subtítulo '{sub_example}', CTA principal + botão secundário, e 3 KPIs rápidos (4.9★, <5 min resposta, +Conversão). Direita com foto editorial grande de '{offer_display}' + selo flutuante 'WhatsApp Online Agora'.\n"
        f"- SEÇÃO 3 (Barra VIP de Pré-Qualificação): Logo abaixo da dobra do Hero, crie um mini formulário horizontal elegante (Nome, WhatsApp, Interesse) que, ao enviar, abre {wa_base}?text=... com os dados já preenchidos.\n"
        f"- SEÇÃO 4 (Bento Grid Assimétrico 'Por que escolher a {client_name}'): 4 blocos modernos com estes diferenciais:\n{benefits_block}\n"
        f"  *No 4º bloco do Bento, inclua uma miniatura visual simulando 2 balões de conversa no WhatsApp para tangibilizar a rapidez do atendimento.*\n"
        f"- SEÇÃO 5 (Vitrine Integrada do Instagram {ig_handle} - Demonstração): Mostre barra de perfil elegante (avatar com anel gradiente Instagram, '{ig_handle}', selo verificado e botão colorido 'Seguir {ig_handle}') seguida de um grid de 4 cards 4:5 com fotos reais do nicho e micro-discreta tag 'Exemplo demonstrativo — conectaremos seu feed real'.\n"
        f"- SEÇÃO 6 (Comparativo + Passo a Passo em 3 Etapas): Coluna esquerda 'O que você evita' vs Coluna direita 'Padrão {client_name}', seguida dos 3 passos simples até o atendimento.\n"
        f"- SEÇÃO 7 (Depoimentos 5★ + FAQ em Acordeão + CTA Final): 3 avaliações ilustrativas 5 estrelas (com tag clara de exemplo ilustrativo), 4 perguntas frequentes respondendo objeções de preço/horário/pagamento/localização e bloco final de fechamento.\n\n"
        f"4. ELEMENTOS FIXOS DE CONVERSÃO (DESKTOP E CELULAR):\n"
        f"- Botão Flutuante Verde do WhatsApp no canto inferior direito SEMPRE visível com animação pulse discreta levando para {wa_base}.\n"
        f"- No mobile, barra fixa inferior com CTA de fácil toque no polegar.\n"
        f"{extra_block}\n"
        f"5. REGRAS DE QUALIDADE:\n"
        f"- Contraste perfeito em todos os textos e botões, responsividade impecável mobile-first e micro-interações suaves no hover."
    )


def _build_client_conversion_guide(
    req: LandingPageGenerateRequest,
    offer: str,
    ig_handle: str,
) -> tuple[str, list[dict[str, str]], str]:
    why_sells = (
        f"Diferente de um site comum cheio de menus ou de mandar tráfego pago direto para o perfil do Instagram "
        f"(onde o cliente se distrai com dezenas de outros posts), uma Landing Page profissional conduz 100% da atenção "
        f"do visitante interessado em {offer} até o clique no WhatsApp da {req.client_name}. "
        "Na prática, páginas estruturadas com essa arquitetura convertem de 2x a 4x mais visitantes em orçamentos reais, "
        "fazendo o mesmo investimento em Google Ads ou Meta Ads gerar muito mais vendas."
    )

    elements = [
        {
            "element": "1. Dobra Inicial Cinematográfica (Headline + Foto do Nicho)",
            "what_it_is": "O título principal, prova social (4.9★) e fotografia editorial logo que a página abre — antes de rolar.",
            "how_it_converts": (
                f"Quem clica em um anúncio decide em menos de 5 segundos se fica ou sai. Unir uma chamada forte para {offer} "
                "com imagem profissional e botão direto prende o cliente certo e reduz cliques desperdiçados."
            ),
        },
        {
            "element": "2. Barra VIP de Pré-Qualificação no Topo",
            "what_it_is": "Mini formulário horizontal onde o visitante informa Nome, WhatsApp e o que procura antes de conversar.",
            "how_it_converts": (
                "Filtra curiosos e faz o contato chegar no WhatsApp da equipe já com os dados preenchidos e interesse claro, "
                "economizando tempo e acelerando o fechamento."
            ),
        },
        {
            "element": "3. Botão Flutuante do WhatsApp (Sempre Visível)",
            "what_it_is": "Botão verde no canto inferior da tela acompanhando toda a navegação no celular e no computador.",
            "how_it_converts": (
                "Vários clientes decidem chamar no meio da leitura, quando veem um benefício ou tiram uma dúvida. "
                "Com o botão sempre visível, você não perde vendas quentes por atrito de rolagem."
            ),
        },
        {
            "element": f"4. Vitrine Integrada do Instagram ({ig_handle})",
            "what_it_is": "Bloco com cabeçalho do perfil + 4 destaques visuais demonstrando como o Instagram aparece na página.",
            "how_it_converts": (
                "Quem vem do Google costuma conferir se a empresa é ativa antes de mandar mensagem. Exibir o Instagram "
                "dentro da página traz credibilidade imediata sem tirar o foco do orçamento."
            ),
        },
        {
            "element": "5. Bento Grid + Miniatura WhatsApp Concierge + Comparativo",
            "what_it_is": "Blocos visuais assimétricos explicando os diferenciais e contrastando o padrão da empresa.",
            "how_it_converts": (
                "Faz o visitante enxergar valor real e atendimento humanizado antes de perguntar preço — fugindo da guerra de desconto."
            ),
        },
        {
            "element": "6. Passo a Passo + Avaliações + FAQ Anti-Objeção",
            "what_it_is": "Etapas simples (01, 02, 03), depoimentos 5★ e perguntas frequentes abertas para leitura rápida.",
            "how_it_converts": (
                "Responde na hora dúvidas sobre agendamento, pagamento e garantia para o lead chamar pronto para fechar."
            ),
        },
    ]

    wa_script = (
        f"Olá! Preparei uma *imagem prévia exclusiva de como ficaria a nova Landing Page* da *{req.client_name}* "
        f"(com as cores da marca, fotos do segmento, vitrine para o Instagram {ig_handle} e botões de WhatsApp).\n\n"
        f"⚠️ _Importante:_ Os textos, números e depoimentos desse modelo são *ilustrativos do potencial* — ao aprovar, colocamos as fotos reais, links e avaliações verdadeiras da empresa.\n\n"
        f"*Por que ter uma página assim faz a {req.client_name} vender mais?*\n"
        f"Mandar anúncios direto para o feed do Instagram ou um site institucional faz o cliente se distrair e sair sem chamar. "
        f"Essa Landing Page conduz 100% da atenção do interessado em *{offer}* até enviar mensagem no seu WhatsApp.\n\n"
        f"*Para que serve cada item dessa prévia:*\n"
        f"1️⃣ *Dobra Principal + Foto Profissional:* Nos primeiros 5 segundos o visitante entende o diferencial da {req.client_name} e já vê o botão de contato.\n"
        f"2️⃣ *Barra VIP de Pré-Atendimento:* A pessoa coloca nome e interesse e já abre o seu WhatsApp com a mensagem pronta — economiza tempo e filtra curiosos.\n"
        f"3️⃣ *Botão Flutuante do WhatsApp:* Fica visível o tempo todo na tela; na hora que o cliente decide falar com vocês, o botão está a um toque.\n"
        f"4️⃣ *Vitrine Instagram ({ig_handle}):* Mostra estrutura e portfólio na própria página, gerando confiança sem tirar a pessoa do funil de vendas.\n"
        f"5️⃣ *Diferenciais + Comparativo + Perguntas Frequentes:* Quebra dúvidas e mostra por que escolher vocês antes mesmo do orçamento.\n\n"
        f"Dá uma olhada na imagem que enviei e me diz o que achou desse visual para evoluirmos para a versão oficial da *{req.client_name}*!"
    )

    return why_sells, elements, wa_script


async def generate_landing_page_model(
    req: LandingPageGenerateRequest,
) -> LandingPageGenerateResponse:
    offer = req.offer.strip() or req.niche.strip() or "Atendimento Especializado"
    city_txt = f" em {req.city.strip()}" if req.city.strip() else ""
    ig_handle, _ = _resolve_instagram(req.instagram_handle, req.client_name)

    copy_data = LandingPageSectionCopy(
        hero_badge=f"Especialista em {req.niche}{city_txt}",
        hero_headline=f"Solução completa em {offer} com padrão superior e ágil",
        hero_subheadline=(
            f"Na {req.client_name}, unimos atendimento próximo, transparência e alta especialização para entregar "
            f"exatamente o que {req.target_audience.strip() or 'você procura'}."
        ),
        hero_cta="Falar no WhatsApp Agora",
        benefits=[
            {
                "title": "Atendimento Consultivo Personalizado",
                "desc": f"Avaliação individual para indicar a melhor opção em {offer.lower()}, entendendo sua necessidade real.",
            },
            {
                "title": "Agilidade Real no WhatsApp",
                "desc": "Resposta rápida, orientação clara e agendamento simples direto com a equipe.",
            },
            {
                "title": "Qualidade e Acabamento Superiores",
                "desc": f"Referência em {req.niche.lower()} com foco em resultado visível e satisfação.",
            },
            {
                "title": "Transparência do Início ao Fim",
                "desc": "Você acompanha prazos, valores e condições de forma clara antes de qualquer decisão.",
            },
        ],
        steps=[
            {"title": "Toque no botão de WhatsApp", "desc": "Inicie uma conversa direta com nossa equipe em segundos."},
            {"title": "Entendimento rápido", "desc": "Fazemos uma triagem simples e tiramos todas as dúvidas."},
            {"title": "Atendimento & Resultado", "desc": f"Agendamos ou iniciamos seu atendimento na {req.client_name}."},
        ],
        testimonials=[
            {"author": "Mariana S.", "quote": f"Atendimento impecável da {req.client_name}! Desde o primeiro contato no WhatsApp me senti super segura."},
            {"author": "Ricardo M.", "quote": "Superou minhas expectativas em qualidade, agilidade e atenção aos detalhes. Recomendo muito!"},
            {"author": "Camila F.", "quote": "Excelente experiência do início ao fim. Equipe muito preparada e transparente."},
        ],
        faqs=[
            {"q": "Como funciona o primeiro atendimento?", "a": "Clique em qualquer botão de WhatsApp desta página para falar direto com a equipe e receber orientação sem compromisso."},
            {"q": "Vocês atendem com horário marcado?", "a": "Sim! Organizamos os horários pelo WhatsApp para garantir atendimento pontual e exclusivo."},
            {"q": "Quais são as formas de pagamento?", "a": "Trabalhamos com Pix, cartões de crédito e condições facilitadas apresentadas na avaliação."},
            {"q": "Onde fica localizada a empresa?", "a": f"Atendemos{city_txt or ' em nossa região'} com fácil acesso. Chame no WhatsApp para receber a localização exata."},
        ],
    )
    is_mock = True
    visual_queries: list[str] = [_infer_visual_query(req.niche, offer)]
    hero_prompt_hint = visual_queries[0]

    if req.use_ai and settings.gemini_api_key:
        try:
            from google import genai

            prompt = (
                "Você é diretor de criação e copywriter especialista em Landing Pages de alta conversão.\n"
                f"Empresa: {req.client_name}\nNicho: {req.niche}\nOferta: {offer}\nCidade: {req.city or 'Brasil'}\n"
                f"Público: {req.target_audience or 'Público qualificado'}\n\n"
                "Retorne APENAS um JSON válido com estas chaves exatas:\n"
                "{\n"
                '  "hero_badge": "curta de 3 a 6 palavras em PT-BR",\n'
                '  "hero_headline": "headline forte de até 11 palavras em PT-BR",\n'
                '  "hero_subheadline": "subtítulo de até 22 palavras em PT-BR",\n'
                '  "hero_cta": "texto curto do botão (ex: Solicitar Orçamento no WhatsApp)",\n'
                '  "benefits": [{"title": "...", "desc": "..."} (4 itens em PT-BR)],\n'
                '  "steps": [{"title": "...", "desc": "..."} (3 itens em PT-BR)],\n'
                '  "testimonials": [{"author": "...", "quote": "..."} (3 itens em PT-BR)],\n'
                '  "faqs": [{"q": "...", "a": "..."} (4 itens curtos em PT-BR)],\n'
                '  "visual_queries_en": ["consulta fotográfica em inglês específica do nicho", "segunda variação em inglês"],\n'
                '  "hero_visual_prompt_en": "short photographic scene description in English without text"\n'
                "}"
            )
            gclient = genai.Client(api_key=settings.gemini_api_key)
            resp = await asyncio.to_thread(
                gclient.models.generate_content,
                model=settings.gemini_model,
                contents=prompt,
            )
            raw = (resp.text or "").strip()
            s_idx, e_idx = raw.find("{"), raw.rfind("}")
            if s_idx != -1 and e_idx > s_idx:
                parsed = json.loads(raw[s_idx : e_idx + 1])
                if isinstance(parsed, dict) and parsed.get("hero_headline"):
                    copy_data = LandingPageSectionCopy(
                        hero_badge=str(parsed.get("hero_badge") or copy_data.hero_badge),
                        hero_headline=str(parsed.get("hero_headline") or copy_data.hero_headline),
                        hero_subheadline=str(parsed.get("hero_subheadline") or copy_data.hero_subheadline),
                        hero_cta=str(parsed.get("hero_cta") or copy_data.hero_cta),
                        benefits=parsed.get("benefits") or copy_data.benefits,
                        steps=parsed.get("steps") or copy_data.steps,
                        testimonials=parsed.get("testimonials") or copy_data.testimonials,
                        faqs=parsed.get("faqs") or copy_data.faqs,
                    )
                    vq = parsed.get("visual_queries_en")
                    if isinstance(vq, list) and vq:
                        visual_queries = [str(item) for item in vq if item]
                    if parsed.get("hero_visual_prompt_en"):
                        hero_prompt_hint = str(parsed["hero_visual_prompt_en"])
                    is_mock = False
        except Exception:
            pass

    logo_inlined, hero_img_src, ig_imgs, sources_used = await _resolve_landing_page_visuals(
        req,
        visual_queries,
        hero_prompt_hint,
    )

    html_code = _render_landing_page_html(
        req,
        copy_data,
        logo_data_url=logo_inlined,
        hero_img_src=hero_img_src,
        ig_imgs=ig_imgs,
    )

    # Gera automaticamente a imagem única da página completa (Desktop PNG)
    preview_image_data_url = await capture_html_to_png_data_url(
        html_code,
        width=1240,
        scale=1.2,
    )

    lovable_prompt = build_lovable_prompt(
        client_name=req.client_name,
        niche=req.niche,
        city=req.city,
        offer=offer,
        target_audience=req.target_audience,
        whatsapp_number=req.whatsapp_number,
        instagram_handle=req.instagram_handle,
        primary_color=req.primary_color,
        secondary_color=req.secondary_color,
        logo_url=req.logo_url,
        style=req.style,
        lovable_preset=req.lovable_preset,
        lovable_notes=req.lovable_notes,
        copy_data=copy_data,
    )

    why_sells, elements, client_explanation_wa = _build_client_conversion_guide(
        req,
        offer,
        ig_handle,
    )
    whatsapp_pitch = (
        f"Olá! Preparei uma *imagem prévia exclusiva de como ficaria a nova Landing Page* da *{req.client_name}* "
        f"(com as cores da marca, Instagram {ig_handle} integrado e botão flutuante do WhatsApp).\n\n"
        f"Confira a imagem e me diga o que achou!"
    )

    return LandingPageGenerateResponse(
        is_mock_ai=is_mock,
        style=req.style,
        copy=copy_data,
        html_code=html_code,
        preview_image_data_url=preview_image_data_url,
        mobile_image_data_url="",
        visual_sources_used=sources_used,
        lovable_prompt=lovable_prompt,
        whatsapp_pitch=whatsapp_pitch,
        why_landing_page_sells=why_sells,
        element_explanations=elements,
        client_explanation_whatsapp=client_explanation_wa,
    )


async def regenerate_lovable_prompt_only(
    req: LandingPageLovablePromptRequest,
) -> LandingPageLovablePromptResponse:
    offer = req.offer.strip() or req.niche.strip() or "Atendimento Especializado"
    base_copy = LandingPageSectionCopy(
        hero_badge=f"Especialista em {req.niche}",
        hero_headline=req.hero_headline.strip() or f"Solução completa em {offer} com padrão superior",
        hero_subheadline=req.hero_subheadline.strip() or f"Atendimento próximo e ágil na {req.client_name}.",
        hero_cta=req.hero_cta.strip() or "Falar no WhatsApp Agora",
        benefits=req.benefits or [],
        steps=[],
        testimonials=[],
        faqs=[],
    )
    prompt_str = build_lovable_prompt(
        client_name=req.client_name,
        niche=req.niche,
        city=req.city,
        offer=offer,
        target_audience=req.target_audience,
        whatsapp_number=req.whatsapp_number,
        instagram_handle=req.instagram_handle,
        primary_color=req.primary_color,
        secondary_color=req.secondary_color,
        logo_url=req.logo_url,
        style=req.style,
        lovable_preset=req.lovable_preset,
        lovable_notes=req.lovable_notes,
        copy_data=base_copy,
    )
    is_mock = True

    if req.use_ai and settings.gemini_api_key and req.lovable_notes.strip():
        try:
            from google import genai

            gclient = genai.Client(api_key=settings.gemini_api_key)
            refine_msg = (
                "Aprimore este Prompt para colar no Lovable.dev incorporando perfeitamente as instruções personalizadas extras do usuário, "
                "sem remover nenhuma regra de arquitetura, cores hexadecimais, Instagram ou WhatsApp flutuante. "
                "Retorne APENAS o texto final do prompt pronto para copiar e colar no Lovable:\n\n"
                f"{prompt_str}"
            )
            resp = await asyncio.to_thread(
                gclient.models.generate_content,
                model=settings.gemini_model,
                contents=refine_msg,
            )
            text = (resp.text or "").strip()
            if len(text) > 250:
                prompt_str = text
                is_mock = False
        except Exception:
            pass

    return LandingPageLovablePromptResponse(lovable_prompt=prompt_str, is_mock_ai=is_mock)
