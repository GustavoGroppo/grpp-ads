from __future__ import annotations

from typing import Literal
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
    reels_scenes: list[ReelsScene] = []


async def generate_creative_concept(
    req: CreativeGenerationRequest,
) -> CreativeGenerationResponse:
    topic = req.custom_topic.strip() or req.niche.strip() or "Atendimento Especializado"
    prompt_used = (
        f"Cliente: {req.client_name} | Nicho: {req.niche} | Formato: {req.format} ({req.type}) | "
        f"Objetivo: {req.objective} | Tema: {topic} | Tom: {req.tone_of_voice}"
    )

    if req.type == "video":
        headline = f"3 sinais de que você precisa de {topic.lower()} agora"
        subheadline = f"Método exclusivo {req.client_name} com agendamento rápido."
        cta_text = "Toque em Saiba Mais e chame no WhatsApp"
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
        headline = f"Excelência em {topic} com atendimento imediato"
        subheadline = f"Diagnóstico personalizado na {req.client_name} — tecnologia, precisão e resultado."
        cta_text = "Agendar pelo WhatsApp"
        scenes = []

    caption = (
        f"{headline}.\n\n"
        f"Na {req.client_name}, unimos atendimento próximo e alta especialização em {req.niche.lower() or 'nosso segmento'} "
        f"para entregar o resultado que você procura.\n\n"
        f"👉 {cta_text} clicando no link da bio ou no botão deste anúncio."
    )

    if settings.gemini_api_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            ai_prompt = (
                f"Crie uma copy curta e persuasiva para Instagram Ads ({req.format}) em português.\n"
                f"{prompt_used}\n"
                "Retorne apenas a legenda pronta para postar (máximo 4 linhas)."
            )
            resp = client.models.generate_content(
                model=settings.gemini_model,
                contents=ai_prompt,
            )
            if resp.text and resp.text.strip():
                caption = resp.text.strip()
                return CreativeGenerationResponse(
                    is_mock_ai=False,
                    type=req.type,
                    format=req.format,
                    headline=headline,
                    subheadline=subheadline,
                    cta_text=cta_text,
                    caption=caption,
                    hashtags=["#marketingdigital", f"#{req.niche.lower().replace(' ', '') or 'negociolocal'}"],
                    prompt_used=prompt_used,
                    reels_scenes=scenes,
                )
        except Exception:
            pass

    clean_tag = "".join(ch for ch in (req.niche or "negociolocal").lower() if ch.isalnum())
    return CreativeGenerationResponse(
        is_mock_ai=True,
        type=req.type,
        format=req.format,
        headline=headline,
        subheadline=subheadline,
        cta_text=cta_text,
        caption=caption,
        hashtags=[f"#{clean_tag}", f"#{req.client_name.lower().replace(' ', '')}", "#atendimentopremium"],
        prompt_used=prompt_used,
        reels_scenes=scenes,
    )
