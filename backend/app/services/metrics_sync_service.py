from __future__ import annotations

import asyncio
import datetime
import json
from pathlib import Path
from typing import Any

import requests
from pydantic import BaseModel

from app.core.config import ROOT_ENV, settings


MONTH_LABELS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]


class SyncedMetricRow(BaseModel):
    period_start: str
    period_end: str
    period_label: str
    source: str
    spend: float = 0.0
    impressions: int = 0
    clicks: int = 0
    conversions: int = 0
    cpc: float = 0.0
    roas: float = 0.0
    sessions: int = 0


class MetricsSyncRequest(BaseModel):
    client_id: str
    google_ads_id: str = ""
    ga4_property_id: str = ""
    months: int = 6


class MetricsSyncResponse(BaseModel):
    ok: bool
    google_ads_synced: bool = False
    ga4_synced: bool = False
    snapshots: list[SyncedMetricRow] = []
    warnings: list[str] = []
    error: str = ""


def _month_label_from_yyyy_mm(yyyy_mm: str) -> str:
    parts = yyyy_mm.split("-")
    if len(parts) >= 2:
        try:
            m_idx = max(0, min(11, int(parts[1]) - 1))
            return f"{MONTH_LABELS[m_idx]}/{parts[0][-2:]}"
        except ValueError:
            pass
    return yyyy_mm


def _date_range_last_n_months(months: int) -> tuple[str, str]:
    months = max(1, min(months, 24))
    today = datetime.date.today()
    y = today.year
    m = today.month - (months - 1)
    while m <= 0:
        m += 12
        y -= 1
    start = datetime.date(y, m, 1)
    return start.isoformat(), today.isoformat()


def _resolve_ga4_credentials_info() -> dict[str, Any] | None:
    raw = (settings.ga4_credentials_json_path or "").strip()
    if not raw:
        return None
    if raw.startswith("{"):
        return json.loads(raw)

    candidate = Path(raw)
    if not candidate.is_absolute():
        rel_root = ROOT_ENV.parent / raw
        rel_backend = ROOT_ENV.parent / "backend" / raw
        if rel_root.exists():
            candidate = rel_root
        elif rel_backend.exists():
            candidate = rel_backend

    if candidate.exists() and candidate.is_file():
        return json.loads(candidate.read_text(encoding="utf-8"))
    return None


def is_google_ads_configured() -> bool:
    return bool(
        settings.google_ads_client_id.strip()
        and settings.google_ads_client_secret.strip()
        and settings.google_ads_refresh_token.strip()
    )


def is_ga4_configured() -> bool:
    try:
        return _resolve_ga4_credentials_info() is not None
    except Exception:
        return False


def _get_ga4_access_token_sync() -> str:
    from google.auth.transport.requests import Request
    from google.oauth2 import service_account

    info = _resolve_ga4_credentials_info()
    if not info:
        raise RuntimeError("Arquivo JSON da Service Account do GA4 não encontrado.")

    creds = service_account.Credentials.from_service_account_info(
        info,
        scopes=["https://www.googleapis.com/auth/analytics.readonly"],
    )
    creds.refresh(Request())
    if not creds.token:
        raise RuntimeError("Não foi possível obter token de acesso do GA4.")
    return str(creds.token)


def _get_google_ads_access_token_sync() -> str:
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials

    creds = Credentials(
        token=None,
        refresh_token=settings.google_ads_refresh_token.strip(),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.google_ads_client_id.strip(),
        client_secret=settings.google_ads_client_secret.strip(),
        scopes=["https://www.googleapis.com/auth/adwords"],
    )
    creds.refresh(Request())
    if not creds.token:
        raise RuntimeError("Não foi possível renovar o OAuth Refresh Token do Google Ads.")
    return str(creds.token)


_DOH_IP_CACHE: dict[str, str] = {}


def _resolve_ipv4_via_doh(hostname: str) -> str:
    if hostname in _DOH_IP_CACHE:
        return _DOH_IP_CACHE[hostname]
    for doh_url in (
        "https://1.1.1.1/dns-query",
        "https://8.8.8.8/resolve",
    ):
        try:
            r = requests.get(
                doh_url,
                params={"name": hostname, "type": "A"},
                headers={"Accept": "application/dns-json"},
                timeout=4.0,
            )
            if r.status_code == 200:
                for ans in r.json().get("Answer") or []:
                    if ans.get("type") == 1 and ans.get("data"):
                        ip = str(ans["data"])
                        _DOH_IP_CACHE[hostname] = ip
                        return ip
        except Exception:
            continue
    return ""


class _SimpleResponse:
    def __init__(self, status_code: int, text: str) -> None:
        self.status_code = status_code
        self.text = text

    def json(self) -> Any:
        return json.loads(self.text)


def _post_via_ip(
    url: str,
    ip: str,
    headers: dict[str, str],
    payload: dict[str, Any],
    timeout: float,
) -> _SimpleResponse:
    from urllib.parse import urlparse
    import urllib3

    parsed = urlparse(url)
    host = parsed.hostname or ""
    path = parsed.path or "/"
    if parsed.query:
        path = f"{path}?{parsed.query}"
    pool = urllib3.HTTPSConnectionPool(
        ip,
        port=parsed.port or 443,
        server_hostname=host,
        assert_hostname=host,
        timeout=timeout,
    )
    try:
        req_headers = {
            **headers,
            "Host": host,
            "Content-Type": "application/json",
        }
        r = pool.request(
            "POST",
            path,
            body=json.dumps(payload).encode("utf-8"),
            headers=req_headers,
        )
        return _SimpleResponse(r.status, r.data.decode("utf-8", errors="replace"))
    finally:
        pool.close()


def _post_with_retry(
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
    timeout: float,
) -> Any:
    import time
    from urllib.parse import urlparse

    host = urlparse(url).hostname or ""
    if host and host in _DOH_IP_CACHE:
        try:
            return _post_via_ip(url, _DOH_IP_CACHE[host], headers, payload, timeout)
        except Exception:
            _DOH_IP_CACHE.pop(host, None)

    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            return requests.post(url, headers=headers, json=payload, timeout=timeout)
        except requests.exceptions.RequestException as exc:
            last_exc = exc
            err_str = str(exc)
            if "getaddrinfo failed" in err_str or "NameResolutionError" in err_str:
                ip = _resolve_ipv4_via_doh(host) if host else ""
                if ip:
                    return _post_via_ip(url, ip, headers, payload, timeout)
            if attempt < 2:
                time.sleep(0.8)
    raise last_exc or RuntimeError("Falha de conexão com a API do Google.")


async def fetch_ga4_monthly_metrics(
    property_id: str,
    months: int = 6,
) -> dict[str, dict[str, int]]:
    clean_prop = "".join(ch for ch in (property_id or "") if ch.isdigit())
    if not clean_prop:
        raise ValueError("GA4 Property ID inválido (informe apenas os números na ficha do cliente).")

    token = await asyncio.to_thread(_get_ga4_access_token_sync)
    start_date, end_date = _date_range_last_n_months(months)

    url = f"https://analyticsdata.googleapis.com/v1beta/properties/{clean_prop}:runReport"
    payload = {
        "dateRanges": [{"startDate": start_date, "endDate": end_date}],
        "dimensions": [{"name": "yearMonth"}],
        "metrics": [{"name": "sessions"}, {"name": "conversions"}],
        "orderBys": [{"dimension": {"dimensionName": "yearMonth"}}],
    }

    resp = await asyncio.to_thread(
        _post_with_retry,
        url,
        {"Authorization": f"Bearer {token}"},
        payload,
        20.0,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"GA4 API HTTP {resp.status_code}: {resp.text[:220]}")
    data = resp.json()

    monthly: dict[str, dict[str, int]] = {}
    for row in data.get("rows") or []:
        dims = row.get("dimensionValues") or []
        mets = row.get("metricValues") or []
        if not dims:
            continue
        ym = str(dims[0].get("value") or "").strip()  # YYYYMM
        if len(ym) != 6 or not ym.isdigit():
            continue
        period_start = f"{ym[:4]}-{ym[4:6]}-01"
        sessions = int(float(mets[0].get("value") or 0)) if len(mets) > 0 else 0
        convs = int(round(float(mets[1].get("value") or 0))) if len(mets) > 1 else 0
        monthly[period_start] = {"sessions": sessions, "conversions": convs}
    return monthly


async def fetch_google_ads_monthly_metrics(
    customer_id: str,
    months: int = 6,
) -> dict[str, dict[str, float | int]]:
    clean_cid = "".join(ch for ch in (customer_id or "") if ch.isdigit())
    if not clean_cid:
        raise ValueError("ID Google Ads do cliente inválido (ex: 123-456-7890).")

    token = await asyncio.to_thread(_get_google_ads_access_token_sync)
    start_date, end_date = _date_range_last_n_months(months)

    gaql = (
        "SELECT segments.month, metrics.cost_micros, metrics.impressions, "
        "metrics.clicks, metrics.conversions, metrics.conversions_value "
        "FROM customer "
        f"WHERE segments.date BETWEEN '{start_date}' AND '{end_date}' "
        "ORDER BY segments.month ASC"
    )

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    dev_tok = (settings.google_ads_developer_token or "").strip()
    if dev_tok:
        headers["developer-token"] = dev_tok
    mcc = "".join(ch for ch in (settings.google_ads_mcc_customer_id or "") if ch.isdigit())
    if mcc:
        headers["login-customer-id"] = mcc

    chunks = None
    last_err = ""
    for api_ver in ("v26", "v25", "v24", "v23"):
        url = f"https://googleads.googleapis.com/{api_ver}/customers/{clean_cid}/googleAds:searchStream"
        resp = await asyncio.to_thread(
            _post_with_retry,
            url,
            headers,
            {"query": gaql},
            25.0,
        )
        if resp.status_code == 200:
            chunks = resp.json()
            break
        last_err = f"Google Ads API ({api_ver}) HTTP {resp.status_code}: {resp.text[:260]}"
        if resp.status_code not in (404, 410):
            break

    if chunks is None:
        raise RuntimeError(last_err or "Google Ads API não respondeu.")

    monthly: dict[str, dict[str, float | int]] = {}
    if not isinstance(chunks, list):
        chunks = [chunks]

    for chunk in chunks:
        for row in chunk.get("results") or []:
            seg = row.get("segments") or {}
            met = row.get("metrics") or {}
            month_str = str(seg.get("month") or "").strip()  # YYYY-MM-DD
            if len(month_str) < 7:
                continue
            period_start = f"{month_str[:7]}-01"
            spend = round(float(met.get("costMicros") or 0) / 1_000_000.0, 2)
            impressions = int(float(met.get("impressions") or 0))
            clicks = int(float(met.get("clicks") or 0))
            conversions = int(round(float(met.get("conversions") or 0)))
            conv_val = float(met.get("conversionsValue") or 0)
            cpc = round(spend / clicks, 2) if clicks > 0 else 0.0
            roas = round(conv_val / spend, 2) if spend > 0 and conv_val > 0 else 0.0

            monthly[period_start] = {
                "spend": spend,
                "impressions": impressions,
                "clicks": clicks,
                "conversions": conversions,
                "cpc": cpc,
                "roas": roas,
            }
    return monthly


async def sync_client_ads_and_ga4(req: MetricsSyncRequest) -> MetricsSyncResponse:
    warnings: list[str] = []
    ads_data: dict[str, dict[str, float | int]] = {}
    ga4_data: dict[str, dict[str, int]] = {}
    ads_synced = False
    ga4_synced = False

    has_ads_id = bool(req.google_ads_id.strip())
    has_ga4_id = bool(req.ga4_property_id.strip())

    if not has_ads_id and not has_ga4_id:
        return MetricsSyncResponse(
            ok=False,
            error="Este cliente não possui ID do Google Ads nem GA4 Property ID cadastrados na ficha.",
        )

    ads_ready = is_google_ads_configured()
    ga4_ready = is_ga4_configured()

    if has_ads_id and not ads_ready:
        warnings.append("Credenciais da Google Ads API não configuradas em Conexões & .env.")
    if has_ga4_id and not ga4_ready:
        warnings.append("JSON da Service Account do GA4 não configurado em Conexões & .env.")

    tasks: list[tuple[str, Any]] = []
    if has_ads_id and ads_ready:
        tasks.append(("ads", fetch_google_ads_monthly_metrics(req.google_ads_id, req.months)))
    if has_ga4_id and ga4_ready:
        tasks.append(("ga4", fetch_ga4_monthly_metrics(req.ga4_property_id, req.months)))

    if not tasks:
        return MetricsSyncResponse(
            ok=False,
            warnings=warnings,
            error="Configure as credenciais do Google Ads API e/ou GA4 em Conexões & .env antes de sincronizar.",
        )

    results = await asyncio.gather(*(t[1] for t in tasks), return_exceptions=True)
    for (kind, _), res in zip(tasks, results):
        if isinstance(res, Exception):
            warnings.append(f"Falha ao consultar {kind.upper()}: {res}")
        elif kind == "ads":
            ads_data = res
            ads_synced = True
        elif kind == "ga4":
            ga4_data = res
            ga4_synced = True

    if not ads_synced and not ga4_synced:
        return MetricsSyncResponse(
            ok=False,
            warnings=warnings,
            error=" | ".join(warnings) or "Nenhuma métrica retornada pelas APIs.",
        )

    snapshots: list[SyncedMetricRow] = []

    for period_start in sorted(ads_data.keys()):
        ads_row = ads_data[period_start]
        snapshots.append(
            SyncedMetricRow(
                period_start=period_start,
                period_end=period_start,
                period_label=_month_label_from_yyyy_mm(period_start),
                source="google_ads",
                spend=float(ads_row.get("spend", 0.0)),
                impressions=int(ads_row.get("impressions", 0)),
                clicks=int(ads_row.get("clicks", 0)),
                conversions=int(ads_row.get("conversions", 0)),
                cpc=float(ads_row.get("cpc", 0.0)),
                roas=float(ads_row.get("roas", 0.0)),
                sessions=0,
            )
        )

    for period_start in sorted(ga4_data.keys()):
        ga4_row = ga4_data[period_start]
        snapshots.append(
            SyncedMetricRow(
                period_start=period_start,
                period_end=period_start,
                period_label=_month_label_from_yyyy_mm(period_start),
                source="ga4",
                spend=0.0,
                impressions=0,
                clicks=0,
                conversions=int(ga4_row.get("conversions", 0)),
                cpc=0.0,
                roas=0.0,
                sessions=int(ga4_row.get("sessions", 0)),
            )
        )

    return MetricsSyncResponse(
        ok=True,
        google_ads_synced=ads_synced,
        ga4_synced=ga4_synced,
        snapshots=snapshots,
        warnings=warnings,
    )
