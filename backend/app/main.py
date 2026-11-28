from pathlib import Path
from dotenv import dotenv_values
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.core.config import ROOT_ENV, settings
from app.routers import creatives, metrics, operations, prospects, reports

app = FastAPI(
    title="Agency OS API",
    version="0.1.0",
    description="Micro-backend de automações, integrações e IA para o Agency OS.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_url,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(prospects.router)
app.include_router(metrics.router)
app.include_router(reports.router)
app.include_router(creatives.router)
app.include_router(operations.router)


class EnvSaveRequest(BaseModel):
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    gemini_api_key: str = ""
    openai_api_key: str = ""
    fal_api_key: str = ""
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""
    pollinations_api_key: str = ""
    pixabay_api_key: str = ""
    pexels_api_key: str = ""
    unsplash_access_key: str = ""
    google_places_api_key: str = ""
    google_ads_developer_token: str = ""
    google_ads_client_id: str = ""
    google_ads_client_secret: str = ""
    google_ads_refresh_token: str = ""
    google_ads_mcc_customer_id: str = ""
    ga4_credentials_json_path: str = ""
    agency_name: str = ""


def _clean_env_val(value: str) -> str:
    return value.replace("\r", "").replace("\n", "").strip()


@app.get("/health")
async def health_check() -> dict:
    existing = dotenv_values(ROOT_ENV) if ROOT_ENV.exists() else {}
    supa_url = _clean_env_val(settings.supabase_url or str(existing.get("VITE_SUPABASE_URL") or ""))
    supa_anon = _clean_env_val(str(existing.get("VITE_SUPABASE_ANON_KEY") or ""))
    return {
        "status": "ok",
        "services": {
            "supabase_configured": bool(
                supa_url
                and not "seu-projeto.supabase.co" in supa_url
                and (settings.supabase_service_role_key or supa_anon)
            ),
            "gemini_configured": bool(settings.gemini_api_key),
            "openai_configured": bool(settings.openai_api_key),
            "fal_configured": bool(settings.fal_api_key),
            "cloudflare_configured": bool(settings.cloudflare_account_id and settings.cloudflare_api_token),
            "pollinations_configured": bool(settings.pollinations_api_key),
            "google_places_configured": bool(settings.google_places_api_key),
            "pixabay_configured": bool(settings.pixabay_api_key),
            "pexels_configured": bool(settings.pexels_api_key),
            "unsplash_configured": bool(settings.unsplash_access_key),
            "google_ads_configured": bool(
                settings.google_ads_client_id
                and settings.google_ads_client_secret
                and settings.google_ads_refresh_token
            ),
            "ga4_configured": bool(settings.ga4_credentials_json_path),
        },
    }


@app.get("/api/system/public-config")
async def get_public_config() -> dict:
    existing = dotenv_values(ROOT_ENV) if ROOT_ENV.exists() else {}
    supa_url = _clean_env_val(settings.supabase_url or str(existing.get("VITE_SUPABASE_URL") or ""))
    supa_anon = _clean_env_val(str(existing.get("VITE_SUPABASE_ANON_KEY") or ""))
    if "seu-projeto.supabase.co" in supa_url:
        supa_url = ""
    if "sua-anon-key-aqui" in supa_anon:
        supa_anon = ""

    return {
        "supabase_url": supa_url,
        "supabase_anon_key": supa_anon,
        "agency_name": _clean_env_val(settings.agency_name or str(existing.get("AGENCY_NAME") or "Agency OS")),
        "services": {
            "supabase_configured": bool(supa_url and supa_anon),
            "supabase_service_role_configured": bool(settings.supabase_service_role_key),
            "gemini_configured": bool(settings.gemini_api_key),
            "openai_configured": bool(settings.openai_api_key),
            "fal_configured": bool(settings.fal_api_key),
            "cloudflare_configured": bool(settings.cloudflare_account_id and settings.cloudflare_api_token),
            "pollinations_configured": bool(settings.pollinations_api_key),
            "google_places_configured": bool(settings.google_places_api_key),
            "pixabay_configured": bool(settings.pixabay_api_key),
            "pexels_configured": bool(settings.pexels_api_key),
            "unsplash_configured": bool(settings.unsplash_access_key),
            "google_ads_configured": bool(
                settings.google_ads_client_id
                and settings.google_ads_client_secret
                and settings.google_ads_refresh_token
            ),
            "ga4_configured": bool(settings.ga4_credentials_json_path),
        },
    }


@app.get("/api/system/schema")
async def get_schema_sql() -> dict:
    schema_path = ROOT_ENV.parent / "schema.sql"
    if not schema_path.exists():
        return {"sql": ""}
    return {"sql": schema_path.read_text(encoding="utf-8")}


@app.get("/api/system/export-sync-payload")
async def export_sync_payload() -> dict:
    """Exporta chaves configuradas e conteúdo da Service Account GA4 para sincronização em nuvem no Supabase."""
    existing = dotenv_values(ROOT_ENV) if ROOT_ENV.exists() else {}

    def read_val(attr: str, *env_keys: str) -> str:
        current = _clean_env_val(str(getattr(settings, attr, "") or ""))
        if current:
            return current
        for key in env_keys:
            val = _clean_env_val(str(existing.get(key) or ""))
            if val:
                return val
        return ""

    raw_payload = {
        "supabase_url": read_val("supabase_url", "VITE_SUPABASE_URL", "SUPABASE_URL"),
        "supabase_anon_key": _clean_env_val(str(existing.get("VITE_SUPABASE_ANON_KEY") or "")),
        "supabase_service_role_key": read_val("supabase_service_role_key", "SUPABASE_SERVICE_ROLE_KEY"),
        "gemini_api_key": read_val("gemini_api_key", "GEMINI_API_KEY"),
        "openai_api_key": read_val("openai_api_key", "OPENAI_API_KEY"),
        "fal_api_key": read_val("fal_api_key", "FAL_API_KEY", "FAL_KEY"),
        "cloudflare_account_id": read_val("cloudflare_account_id", "CLOUDFLARE_ACCOUNT_ID"),
        "cloudflare_api_token": read_val("cloudflare_api_token", "CLOUDFLARE_API_TOKEN"),
        "pollinations_api_key": read_val("pollinations_api_key", "POLLINATIONS_API_KEY"),
        "pixabay_api_key": read_val("pixabay_api_key", "PIXABAY_API_KEY"),
        "pexels_api_key": read_val("pexels_api_key", "PEXELS_API_KEY"),
        "unsplash_access_key": read_val("unsplash_access_key", "UNSPLASH_ACCESS_KEY"),
        "google_places_api_key": read_val("google_places_api_key", "GOOGLE_PLACES_API_KEY"),
        "google_ads_developer_token": read_val("google_ads_developer_token", "GOOGLE_ADS_DEVELOPER_TOKEN"),
        "google_ads_client_id": read_val("google_ads_client_id", "GOOGLE_ADS_CLIENT_ID"),
        "google_ads_client_secret": read_val("google_ads_client_secret", "GOOGLE_ADS_CLIENT_SECRET"),
        "google_ads_refresh_token": read_val("google_ads_refresh_token", "GOOGLE_ADS_REFRESH_TOKEN"),
        "google_ads_mcc_customer_id": read_val("google_ads_mcc_customer_id", "GOOGLE_ADS_MCC_CUSTOMER_ID"),
        "agency_name": read_val("agency_name", "AGENCY_NAME"),
    }

    ga4_path_str = read_val("ga4_credentials_json_path", "GA4_CREDENTIALS_JSON_PATH")
    if ga4_path_str:
        candidate = Path(ga4_path_str)
        if not candidate.is_absolute():
            candidate = ROOT_ENV.parent / "backend" / ga4_path_str
        if candidate.exists() and candidate.is_file():
            try:
                raw_payload["ga4_credentials_json_path"] = candidate.read_text(encoding="utf-8")
            except Exception:
                pass
        elif (ROOT_ENV.parent / "backend" / "ga4-service-account.json").exists():
            try:
                raw_payload["ga4_credentials_json_path"] = (
                    ROOT_ENV.parent / "backend" / "ga4-service-account.json"
                ).read_text(encoding="utf-8")
            except Exception:
                pass

    clean_payload = {
        k: v
        for k, v in raw_payload.items()
        if v and "seu-projeto.supabase.co" not in v and "sua-anon-key-aqui" not in v
    }
    return {
        "ok": True,
        "keys_count": len(clean_payload),
        "payload": clean_payload,
    }


@app.post("/api/system/save-env")
async def save_root_env(payload: EnvSaveRequest) -> dict:
    try:
        existing = dotenv_values(ROOT_ENV) if ROOT_ENV.exists() else {}

        def pick(new_val: str, *keys: str, default: str = "") -> str:
            cleaned = _clean_env_val(new_val)
            if cleaned:
                return cleaned
            for key in keys:
                prev = _clean_env_val(str(existing.get(key) or ""))
                if prev:
                    return prev
            return default

        supa_url = pick(payload.supabase_url, "VITE_SUPABASE_URL", "SUPABASE_URL")
        supa_anon = pick(payload.supabase_anon_key, "VITE_SUPABASE_ANON_KEY")
        supa_srv = pick(payload.supabase_service_role_key, "SUPABASE_SERVICE_ROLE_KEY")
        gemini_key = pick(payload.gemini_api_key, "GEMINI_API_KEY")
        openai_key = pick(payload.openai_api_key, "OPENAI_API_KEY")
        fal_key = pick(payload.fal_api_key, "FAL_API_KEY", "FAL_KEY")
        cf_account = pick(payload.cloudflare_account_id, "CLOUDFLARE_ACCOUNT_ID")
        cf_token = pick(payload.cloudflare_api_token, "CLOUDFLARE_API_TOKEN")
        polli_key = pick(payload.pollinations_api_key, "POLLINATIONS_API_KEY")
        pixabay_key = pick(payload.pixabay_api_key, "PIXABAY_API_KEY")
        pexels_key = pick(payload.pexels_api_key, "PEXELS_API_KEY")
        unsplash_key = pick(payload.unsplash_access_key, "UNSPLASH_ACCESS_KEY")
        places_key = pick(payload.google_places_api_key, "GOOGLE_PLACES_API_KEY")
        gads_dev = pick(payload.google_ads_developer_token, "GOOGLE_ADS_DEVELOPER_TOKEN")
        gads_cid = pick(payload.google_ads_client_id, "GOOGLE_ADS_CLIENT_ID")
        gads_csec = pick(payload.google_ads_client_secret, "GOOGLE_ADS_CLIENT_SECRET")
        gads_rtok = pick(payload.google_ads_refresh_token, "GOOGLE_ADS_REFRESH_TOKEN")
        gads_mcc = pick(payload.google_ads_mcc_customer_id, "GOOGLE_ADS_MCC_CUSTOMER_ID")

        raw_ga4 = (payload.ga4_credentials_json_path or "").strip()
        if raw_ga4.startswith("{"):
            import json as _json

            parsed_sa = _json.loads(raw_ga4)
            sa_file = ROOT_ENV.parent / "backend" / "ga4-service-account.json"
            sa_file.write_text(_json.dumps(parsed_sa, indent=2), encoding="utf-8")
            ga4_path = str(sa_file)
        else:
            ga4_path = pick(raw_ga4, "GA4_CREDENTIALS_JSON_PATH")

        agency = pick(payload.agency_name, "AGENCY_NAME", default="Agency OS")

        lines = [
            "# Gerado pelo Agency OS (Conexoes & Setup)",
            f"VITE_SUPABASE_URL={supa_url}",
            f"VITE_SUPABASE_ANON_KEY={supa_anon}",
            f"SUPABASE_URL={supa_url}",
            f"SUPABASE_SERVICE_ROLE_KEY={supa_srv}",
            f"SUPABASE_STORAGE_BUCKET={_clean_env_val(str(existing.get('SUPABASE_STORAGE_BUCKET') or 'agency-assets'))}",
            "",
            "BACKEND_HOST=0.0.0.0",
            "BACKEND_PORT=8000",
            "FRONTEND_URL=http://localhost:5173",
            "VITE_API_BASE_URL=http://localhost:8000",
            "",
            f"GEMINI_API_KEY={gemini_key}",
            f"GEMINI_MODEL={_clean_env_val(str(existing.get('GEMINI_MODEL') or 'gemini-2.5-flash'))}",
            f"GEMINI_IMAGE_MODEL={_clean_env_val(str(existing.get('GEMINI_IMAGE_MODEL') or 'imagen-3.0-generate-002'))}",
            f"CLOUDFLARE_ACCOUNT_ID={cf_account}",
            f"CLOUDFLARE_API_TOKEN={cf_token}",
            f"CLOUDFLARE_IMAGE_MODEL={_clean_env_val(str(existing.get('CLOUDFLARE_IMAGE_MODEL') or '@cf/black-forest-labs/flux-1-schnell'))}",
            f"POLLINATIONS_API_KEY={polli_key}",
            f"OPENAI_API_KEY={openai_key}",
            f"OPENAI_IMAGE_MODEL={_clean_env_val(str(existing.get('OPENAI_IMAGE_MODEL') or 'gpt-image-1'))}",
            f"FAL_API_KEY={fal_key}",
            f"FAL_IMAGE_MODEL={_clean_env_val(str(existing.get('FAL_IMAGE_MODEL') or 'fal-ai/flux-pro/v1.1'))}",
            f"PIXABAY_API_KEY={pixabay_key}",
            f"PEXELS_API_KEY={pexels_key}",
            f"UNSPLASH_ACCESS_KEY={unsplash_key}",
            f"GOOGLE_PLACES_API_KEY={places_key}",
            "",
            f"GOOGLE_ADS_DEVELOPER_TOKEN={gads_dev}",
            f"GOOGLE_ADS_CLIENT_ID={gads_cid}",
            f"GOOGLE_ADS_CLIENT_SECRET={gads_csec}",
            f"GOOGLE_ADS_REFRESH_TOKEN={gads_rtok}",
            f"GOOGLE_ADS_MCC_CUSTOMER_ID={gads_mcc}",
            f"GA4_CREDENTIALS_JSON_PATH={ga4_path}",
            f"AGENCY_NAME={agency}",
            "",
        ]
        ROOT_ENV.write_text("\n".join(lines), encoding="utf-8")

        settings.supabase_url = supa_url
        settings.supabase_service_role_key = supa_srv
        settings.gemini_api_key = gemini_key
        settings.openai_api_key = openai_key
        settings.fal_api_key = fal_key
        settings.cloudflare_account_id = cf_account
        settings.cloudflare_api_token = cf_token
        settings.pollinations_api_key = polli_key
        settings.pixabay_api_key = pixabay_key
        settings.pexels_api_key = pexels_key
        settings.unsplash_access_key = unsplash_key
        settings.google_places_api_key = places_key
        settings.google_ads_developer_token = gads_dev
        settings.google_ads_client_id = gads_cid
        settings.google_ads_client_secret = gads_csec
        settings.google_ads_refresh_token = gads_rtok
        settings.google_ads_mcc_customer_id = gads_mcc
        settings.ga4_credentials_json_path = ga4_path
        settings.agency_name = agency

        return {
            "ok": True,
            "env_path": str(ROOT_ENV),
            "supabase_url": supa_url,
            "supabase_anon_key": supa_anon,
            "agency_name": agency,
            "services": {
                "supabase_configured": bool(supa_url and supa_anon),
                "supabase_service_role_configured": bool(supa_srv),
                "gemini_configured": bool(gemini_key),
                "openai_configured": bool(openai_key),
                "fal_configured": bool(fal_key),
                "cloudflare_configured": bool(cf_account and cf_token),
                "pollinations_configured": bool(polli_key),
                "google_places_configured": bool(places_key),
                "pixabay_configured": bool(pixabay_key),
                "pexels_configured": bool(pexels_key),
                "unsplash_configured": bool(unsplash_key),
                "google_ads_configured": bool(gads_cid and gads_csec and gads_rtok),
                "ga4_configured": bool(ga4_path),
            },
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Falha ao salvar .env: {exc}") from exc


# Modo Aplicativo Unificado: serve a build do React (frontend/dist) direto pelo FastAPI
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(
            str(FRONTEND_DIST / "index.html"),
            headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
        )
