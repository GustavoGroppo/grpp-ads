from __future__ import annotations

from pydantic import BaseModel
from app.core.config import settings


class PitchRequest(BaseModel):
    company_name: str
    niche: str = ""
    city: str = ""
    website_url: str = ""
    google_rating: float | None = None
    reviews_count: int = 0
    audit_notes: str = ""


class PitchResponse(BaseModel):
    is_mock: bool
    message: str
    audit_points: list[str]


def _build_audit_points(req: PitchRequest) -> list[str]:
    points: list[str] = []
    if not req.website_url.strip():
        points.append("Empresa sem site próprio — alto potencial para landing page de conversão + Google Ads.")
    else:
        points.append("Possui site, mas pode estar perdendo demanda local sem campanhas de pesquisa no Google Ads.")

    if req.reviews_count < 20:
        points.append(
            f"Apenas {req.reviews_count} avaliações no Google — oportunidade clara de otimização de Perfil da Empresa (GBP)."
        )
    else:
        points.append(
            f"Boa base de prova social ({req.reviews_count} avaliações) que aumenta a taxa de conversão de anúncios pagos."
        )

    if req.google_rating is not None and req.google_rating < 4.3:
        points.append(
            f"Nota média {req.google_rating:.1f} pode estar reduzindo cliques orgânicos frente aos concorrentes diretos."
        )
    return points


async def generate_prospect_pitch(req: PitchRequest) -> PitchResponse:
    audit_points = _build_audit_points(req)

    if settings.gemini_api_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            prompt = (
                "Você é um estrategista de agência de marketing digital e tráfego pago no Brasil.\n"
                "Escreva uma mensagem curta, natural e consultiva para WhatsApp (máximo 5 linhas, sem clichês ou tom robótico) "
                "para prospectar a empresa abaixo, além de 3 pontos rápidos de pré-auditoria.\n\n"
                f"Empresa: {req.company_name}\n"
                f"Nicho: {req.niche or 'Negócio local'}\n"
                f"Cidade: {req.city or 'Não informada'}\n"
                f"Site: {req.website_url or 'Não possui site cadastrado'}\n"
                f"Nota Google: {req.google_rating if req.google_rating is not None else 'N/A'} "
                f"({req.reviews_count} avaliações)\n"
                f"Observações: {req.audit_notes or 'Nenhuma'}\n\n"
                "Responda apenas com a mensagem de abordagem direta em português do Brasil."
            )
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=prompt,
            )
            text = (response.text or "").strip()
            if text:
                return PitchResponse(is_mock=False, message=text, audit_points=audit_points)
        except Exception:
            # Em caso de erro temporário na chave/cota, cai graciosamente no gerador local
            pass

    city_part = f" em {req.city}" if req.city else ""
    niche_part = req.niche.lower() if req.niche else "seu segmento"

    if not req.website_url.strip():
        hook = (
            f"Notei que a {req.company_name} tem excelente potencial para buscas de {niche_part}{city_part}, "
            "mas ainda não conta com uma página dedicada para capturar quem pesquisa no Google."
        )
    elif req.reviews_count < 20:
        hook = (
            f"Analisei rapidamente o posicionamento da {req.company_name}{city_part} no Google e vi que vocês têm "
            f"apenas {req.reviews_count} avaliações até o momento — um ponto simples de destravar para gerar mais contatos orgânicos e pagos."
        )
    else:
        hook = (
            f"Vi que a {req.company_name} já tem uma boa reputação no Google{city_part} "
            f"({req.google_rating or 4.8}★ e {req.reviews_count} avaliações), o que é um ótimo ativo para escalar agendamentos com Google Ads."
        )

    message = (
        f"Olá, tudo bem? Aqui é da {settings.agency_name}.\n\n"
        f"{hook}\n\n"
        "Montei um diagnóstico rápido de 3 minutos mostrando quanto tráfego qualificado existe hoje na sua região "
        "e como estruturar a captação. Posso te enviar por aqui mesmo?"
    )
    return PitchResponse(is_mock=True, message=message, audit_points=audit_points)
