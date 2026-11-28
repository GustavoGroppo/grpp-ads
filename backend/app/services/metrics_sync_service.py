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
    start_date: str = ""
    end_date: str = ""


class GoogleAdsCampaignRow(BaseModel):
    name: str
    status: str = "ENABLED"
    channel: str = "SEARCH"
    impressions: int = 0
    clicks: int = 0
    spend: float = 0.0
    conversions: float = 0.0
    ctr: float = 0.0
    cpc: float = 0.0
    cpl: float = 0.0
    conv_rate: float = 0.0
    roas: float = 0.0
    impression_share: float = 0.0


class GoogleAdsKeywordRow(BaseModel):
    keyword: str
    match_type: str = ""
    campaign_name: str = ""
    impressions: int = 0
    clicks: int = 0
    spend: float = 0.0
    conversions: float = 0.0
    ctr: float = 0.0


class GoogleAdsSearchTermRow(BaseModel):
    term: str
    campaign_name: str = ""
    impressions: int = 0
    clicks: int = 0
    spend: float = 0.0
    conversions: float = 0.0
    ctr: float = 0.0


class GoogleAdsDeviceRow(BaseModel):
    device: str
    impressions: int = 0
    clicks: int = 0
    spend: float = 0.0
    conversions: float = 0.0
    share_pct: float = 0.0


class GoogleAdsDemographicRow(BaseModel):
    label: str
    impressions: int = 0
    clicks: int = 0
    spend: float = 0.0
    conversions: float = 0.0
    share_pct: float = 0.0
    ctr: float = 0.0
    cpl: float = 0.0


class Ga4PageRow(BaseModel):
    page_path: str
    views: int = 0
    sessions: int = 0
    conversions: float = 0.0


class Ga4ChannelRow(BaseModel):
    channel: str
    sessions: int = 0
    conversions: float = 0.0
    share_pct: float = 0.0


class GoogleAdsInsights(BaseModel):
    period_note: str = "Últimos 30 dias"
    campaigns: list[GoogleAdsCampaignRow] = []
    keywords: list[GoogleAdsKeywordRow] = []
    search_terms: list[GoogleAdsSearchTermRow] = []
    devices: list[GoogleAdsDeviceRow] = []
    age_groups: list[GoogleAdsDemographicRow] = []
    genders: list[GoogleAdsDemographicRow] = []
    ga4_pages: list[Ga4PageRow] = []
    ga4_channels: list[Ga4ChannelRow] = []


class MetricsSyncResponse(BaseModel):
    ok: bool
    google_ads_synced: bool = False
    ga4_synced: bool = False
    snapshots: list[SyncedMetricRow] = []
    daily_snapshots: list[SyncedMetricRow] = []
    ads_insights: GoogleAdsInsights | None = None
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


def _day_label_from_yyyy_mm_dd(yyyy_mm_dd: str) -> str:
    parts = yyyy_mm_dd.split("-")
    if len(parts) == 3:
        return f"{parts[2]}/{parts[1]}"
    return yyyy_mm_dd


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


def _resolve_date_range(months: int, start_date: str = "", end_date: str = "") -> tuple[str, str]:
    s = (start_date or "").strip()
    e = (end_date or "").strip()
    if len(s) == 10 and len(e) == 10:
        try:
            ds = datetime.date.fromisoformat(s)
            de = datetime.date.fromisoformat(e)
            if ds <= de:
                return ds.isoformat(), de.isoformat()
        except ValueError:
            pass
    return _date_range_last_n_months(months)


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
    start_date: str = "",
    end_date: str = "",
) -> dict[str, dict[str, int]]:
    clean_prop = "".join(ch for ch in (property_id or "") if ch.isdigit())
    if not clean_prop:
        raise ValueError("GA4 Property ID inválido (informe apenas os números na ficha do cliente).")

    token = await asyncio.to_thread(_get_ga4_access_token_sync)
    s_date, e_date = _resolve_date_range(months, start_date, end_date)

    url = f"https://analyticsdata.googleapis.com/v1beta/properties/{clean_prop}:runReport"
    payload = {
        "dateRanges": [{"startDate": s_date, "endDate": e_date}],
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


async def fetch_ga4_daily_metrics(
    property_id: str,
    start_date: str,
    end_date: str,
) -> dict[str, dict[str, int]]:
    clean_prop = "".join(ch for ch in (property_id or "") if ch.isdigit())
    if not clean_prop:
        return {}

    token = await asyncio.to_thread(_get_ga4_access_token_sync)
    url = f"https://analyticsdata.googleapis.com/v1beta/properties/{clean_prop}:runReport"
    payload = {
        "dateRanges": [{"startDate": start_date, "endDate": end_date}],
        "dimensions": [{"name": "date"}],
        "metrics": [{"name": "sessions"}, {"name": "conversions"}],
        "orderBys": [{"dimension": {"dimensionName": "date"}}],
        "limit": 400,
    }
    resp = await asyncio.to_thread(
        _post_with_retry,
        url,
        {"Authorization": f"Bearer {token}"},
        payload,
        20.0,
    )
    if resp.status_code != 200:
        return {}
    data = resp.json()
    daily: dict[str, dict[str, int]] = {}
    for row in data.get("rows") or []:
        dims = row.get("dimensionValues") or []
        mets = row.get("metricValues") or []
        if not dims:
            continue
        d_raw = str(dims[0].get("value") or "").strip()  # YYYYMMDD
        if len(d_raw) != 8 or not d_raw.isdigit():
            continue
        iso = f"{d_raw[:4]}-{d_raw[4:6]}-{d_raw[6:8]}"
        sessions = int(float(mets[0].get("value") or 0)) if len(mets) > 0 else 0
        convs = int(round(float(mets[1].get("value") or 0))) if len(mets) > 1 else 0
        daily[iso] = {"sessions": sessions, "conversions": convs}
    return daily


async def fetch_ga4_insights(
    property_id: str,
    start_date: str,
    end_date: str,
) -> tuple[list[Ga4PageRow], list[Ga4ChannelRow]]:
    clean_prop = "".join(ch for ch in (property_id or "") if ch.isdigit())
    if not clean_prop:
        return [], []

    token = await asyncio.to_thread(_get_ga4_access_token_sync)
    url = f"https://analyticsdata.googleapis.com/v1beta/properties/{clean_prop}:runReport"
    headers = {"Authorization": f"Bearer {token}"}

    pages_payload = {
        "dateRanges": [{"startDate": start_date, "endDate": end_date}],
        "dimensions": [{"name": "pagePath"}],
        "metrics": [
            {"name": "screenPageViews"},
            {"name": "sessions"},
            {"name": "conversions"},
        ],
        "orderBys": [{"metric": {"metricName": "sessions"}, "desc": True}],
        "limit": 15,
    }
    channels_payload = {
        "dateRanges": [{"startDate": start_date, "endDate": end_date}],
        "dimensions": [{"name": "sessionDefaultChannelGroup"}],
        "metrics": [{"name": "sessions"}, {"name": "conversions"}],
        "orderBys": [{"metric": {"metricName": "sessions"}, "desc": True}],
        "limit": 10,
    }

    p_res, c_res = await asyncio.gather(
        asyncio.to_thread(_post_with_retry, url, headers, pages_payload, 20.0),
        asyncio.to_thread(_post_with_retry, url, headers, channels_payload, 20.0),
        return_exceptions=True,
    )

    pages: list[Ga4PageRow] = []
    if not isinstance(p_res, Exception) and p_res.status_code == 200:
        for row in p_res.json().get("rows") or []:
            dims = row.get("dimensionValues") or []
            mets = row.get("metricValues") or []
            if not dims:
                continue
            pages.append(
                Ga4PageRow(
                    page_path=str(dims[0].get("value") or "/"),
                    views=int(float(mets[0].get("value") or 0)) if len(mets) > 0 else 0,
                    sessions=int(float(mets[1].get("value") or 0)) if len(mets) > 1 else 0,
                    conversions=round(float(mets[2].get("value") or 0), 1) if len(mets) > 2 else 0.0,
                )
            )

    channels: list[Ga4ChannelRow] = []
    if not isinstance(c_res, Exception) and c_res.status_code == 200:
        raw_channels = c_res.json().get("rows") or []
        tot_sess = sum(
            int(float((r.get("metricValues") or [{}])[0].get("value") or 0))
            for r in raw_channels
        )
        for row in raw_channels:
            dims = row.get("dimensionValues") or []
            mets = row.get("metricValues") or []
            if not dims:
                continue
            sess = int(float(mets[0].get("value") or 0)) if len(mets) > 0 else 0
            convs = round(float(mets[1].get("value") or 0), 1) if len(mets) > 1 else 0.0
            channels.append(
                Ga4ChannelRow(
                    channel=str(dims[0].get("value") or "Outros"),
                    sessions=sess,
                    conversions=convs,
                    share_pct=round((sess / tot_sess) * 100, 1) if tot_sess > 0 else 0.0,
                )
            )

    return pages, channels


def _build_google_ads_headers(token: str) -> dict[str, str]:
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
    return headers


async def _run_google_ads_gaql(
    clean_cid: str,
    headers: dict[str, str],
    gaql: str,
) -> list[dict[str, Any]]:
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

    if not isinstance(chunks, list):
        chunks = [chunks]
    rows: list[dict[str, Any]] = []
    for chunk in chunks:
        for row in chunk.get("results") or []:
            rows.append(row)
    return rows


async def fetch_google_ads_monthly_metrics(
    customer_id: str,
    months: int = 6,
    start_date: str = "",
    end_date: str = "",
) -> dict[str, dict[str, float | int]]:
    clean_cid = "".join(ch for ch in (customer_id or "") if ch.isdigit())
    if not clean_cid:
        raise ValueError("ID Google Ads do cliente inválido (ex: 123-456-7890).")

    token = await asyncio.to_thread(_get_google_ads_access_token_sync)
    s_date, e_date = _resolve_date_range(months, start_date, end_date)

    gaql = (
        "SELECT segments.month, metrics.cost_micros, metrics.impressions, "
        "metrics.clicks, metrics.conversions, metrics.conversions_value "
        "FROM customer "
        f"WHERE segments.date BETWEEN '{s_date}' AND '{e_date}' "
        "ORDER BY segments.month ASC"
    )
    headers = _build_google_ads_headers(token)
    rows = await _run_google_ads_gaql(clean_cid, headers, gaql)

    monthly: dict[str, dict[str, float | int]] = {}
    for row in rows:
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


async def fetch_google_ads_daily_metrics(
    customer_id: str,
    start_date: str,
    end_date: str,
) -> dict[str, dict[str, float | int]]:
    clean_cid = "".join(ch for ch in (customer_id or "") if ch.isdigit())
    if not clean_cid:
        return {}

    token = await asyncio.to_thread(_get_google_ads_access_token_sync)
    headers = _build_google_ads_headers(token)
    gaql = (
        "SELECT segments.date, metrics.cost_micros, metrics.impressions, "
        "metrics.clicks, metrics.conversions, metrics.conversions_value "
        "FROM customer "
        f"WHERE segments.date BETWEEN '{start_date}' AND '{end_date}' "
        "ORDER BY segments.date ASC"
    )
    try:
        rows = await _run_google_ads_gaql(clean_cid, headers, gaql)
    except Exception:
        return {}

    daily: dict[str, dict[str, float | int]] = {}
    for row in rows:
        seg = row.get("segments") or {}
        met = row.get("metrics") or {}
        d_str = str(seg.get("date") or "").strip()
        if len(d_str) != 10:
            continue
        spend = round(float(met.get("costMicros") or 0) / 1_000_000.0, 2)
        impressions = int(float(met.get("impressions") or 0))
        clicks = int(float(met.get("clicks") or 0))
        conversions = int(round(float(met.get("conversions") or 0)))
        conv_val = float(met.get("conversionsValue") or 0)
        cpc = round(spend / clicks, 2) if clicks > 0 else 0.0
        roas = round(conv_val / spend, 2) if spend > 0 and conv_val > 0 else 0.0
        daily[d_str] = {
            "spend": spend,
            "impressions": impressions,
            "clicks": clicks,
            "conversions": conversions,
            "cpc": cpc,
            "roas": roas,
        }
    return daily


AGE_LABELS = {
    "AGE_RANGE_18_24": "18-24 anos",
    "AGE_RANGE_25_34": "25-34 anos",
    "AGE_RANGE_35_44": "35-44 anos",
    "AGE_RANGE_45_54": "45-54 anos",
    "AGE_RANGE_55_64": "55-64 anos",
    "AGE_RANGE_65_UP": "65+ anos",
    "AGE_RANGE_UNDETERMINED": "Não identificado",
}

GENDER_LABELS = {
    "MALE": "Masculino",
    "FEMALE": "Feminino",
    "UNDETERMINED": "Não identificado",
}


async def fetch_google_ads_insights(
    customer_id: str,
    start_date: str = "",
    end_date: str = "",
) -> GoogleAdsInsights:
    clean_cid = "".join(ch for ch in (customer_id or "") if ch.isdigit())
    if not clean_cid:
        return GoogleAdsInsights()

    token = await asyncio.to_thread(_get_google_ads_access_token_sync)
    headers = _build_google_ads_headers(token)

    has_custom = len(start_date) == 10 and len(end_date) == 10
    date_filter = (
        f"segments.date BETWEEN '{start_date}' AND '{end_date}'"
        if has_custom
        else "segments.date DURING LAST_30_DAYS"
    )
    period_note = (
        f"{_day_label_from_yyyy_mm_dd(start_date)} a {_day_label_from_yyyy_mm_dd(end_date)}"
        if has_custom
        else "Últimos 30 dias"
    )

    q_campaigns = (
        "SELECT campaign.name, campaign.status, campaign.advertising_channel_type, "
        "metrics.impressions, metrics.clicks, metrics.cost_micros, "
        "metrics.conversions, metrics.conversions_value, metrics.ctr, "
        "metrics.search_impression_share "
        "FROM campaign "
        f"WHERE {date_filter} AND metrics.impressions > 0 "
        "ORDER BY metrics.cost_micros DESC LIMIT 20"
    )
    q_terms = (
        "SELECT search_term_view.search_term, campaign.name, "
        "metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions "
        "FROM search_term_view "
        f"WHERE {date_filter} AND metrics.clicks > 0 "
        "ORDER BY metrics.clicks DESC LIMIT 30"
    )
    q_keywords = (
        "SELECT ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, "
        "campaign.name, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions "
        "FROM keyword_view "
        f"WHERE {date_filter} AND metrics.clicks > 0 "
        "ORDER BY metrics.cost_micros DESC LIMIT 30"
    )
    q_devices = (
        "SELECT segments.device, metrics.impressions, metrics.clicks, "
        "metrics.cost_micros, metrics.conversions "
        "FROM customer "
        f"WHERE {date_filter} AND metrics.impressions > 0"
    )
    q_age = (
        "SELECT ad_group_criterion.age_range.type, metrics.impressions, metrics.clicks, "
        "metrics.cost_micros, metrics.conversions "
        "FROM age_range_view "
        f"WHERE {date_filter} AND metrics.impressions > 0"
    )
    q_gender = (
        "SELECT ad_group_criterion.gender.type, metrics.impressions, metrics.clicks, "
        "metrics.cost_micros, metrics.conversions "
        "FROM gender_view "
        f"WHERE {date_filter} AND metrics.impressions > 0"
    )

    camp_res, term_res, kw_res, dev_res, age_res, gen_res = await asyncio.gather(
        _run_google_ads_gaql(clean_cid, headers, q_campaigns),
        _run_google_ads_gaql(clean_cid, headers, q_terms),
        _run_google_ads_gaql(clean_cid, headers, q_keywords),
        _run_google_ads_gaql(clean_cid, headers, q_devices),
        _run_google_ads_gaql(clean_cid, headers, q_age),
        _run_google_ads_gaql(clean_cid, headers, q_gender),
        return_exceptions=True,
    )

    campaigns: list[GoogleAdsCampaignRow] = []
    if isinstance(camp_res, list):
        for r in camp_res:
            c = r.get("campaign") or {}
            m = r.get("metrics") or {}
            imp = int(float(m.get("impressions") or 0))
            clk = int(float(m.get("clicks") or 0))
            spend = round(float(m.get("costMicros") or 0) / 1_000_000.0, 2)
            conv = round(float(m.get("conversions") or 0), 1)
            cval = float(m.get("conversionsValue") or 0)
            ctr = round((float(m.get("ctr") or 0) * 100) if m.get("ctr") is not None else ((clk / imp * 100) if imp > 0 else 0.0), 2)
            cpc = round(spend / clk, 2) if clk > 0 else 0.0
            cpl = round(spend / conv, 2) if conv > 0 else 0.0
            conv_rate = round((conv / clk) * 100, 2) if clk > 0 else 0.0
            roas = round(cval / spend, 2) if spend > 0 and cval > 0 else 0.0
            imp_share = round(float(m.get("searchImpressionShare") or 0) * 100, 1) if m.get("searchImpressionShare") is not None else 0.0
            campaigns.append(
                GoogleAdsCampaignRow(
                    name=str(c.get("name") or "Campanha"),
                    status=str(c.get("status") or "ENABLED"),
                    channel=str(c.get("advertisingChannelType") or "SEARCH"),
                    impressions=imp,
                    clicks=clk,
                    spend=spend,
                    conversions=conv,
                    ctr=ctr,
                    cpc=cpc,
                    cpl=cpl,
                    conv_rate=conv_rate,
                    roas=roas,
                    impression_share=imp_share,
                )
            )

    search_terms: list[GoogleAdsSearchTermRow] = []
    if isinstance(term_res, list):
        for r in term_res:
            st = r.get("searchTermView") or {}
            c = r.get("campaign") or {}
            m = r.get("metrics") or {}
            imp = int(float(m.get("impressions") or 0))
            clk = int(float(m.get("clicks") or 0))
            spend = round(float(m.get("costMicros") or 0) / 1_000_000.0, 2)
            conv = round(float(m.get("conversions") or 0), 1)
            ctr = round((clk / imp) * 100, 2) if imp > 0 else 0.0
            search_terms.append(
                GoogleAdsSearchTermRow(
                    term=str(st.get("searchTerm") or ""),
                    campaign_name=str(c.get("name") or ""),
                    impressions=imp,
                    clicks=clk,
                    spend=spend,
                    conversions=conv,
                    ctr=ctr,
                )
            )

    keywords: list[GoogleAdsKeywordRow] = []
    if isinstance(kw_res, list):
        for r in kw_res:
            kw_obj = ((r.get("adGroupCriterion") or {}).get("keyword")) or {}
            c = r.get("campaign") or {}
            m = r.get("metrics") or {}
            imp = int(float(m.get("impressions") or 0))
            clk = int(float(m.get("clicks") or 0))
            spend = round(float(m.get("costMicros") or 0) / 1_000_000.0, 2)
            conv = round(float(m.get("conversions") or 0), 1)
            ctr = round((clk / imp) * 100, 2) if imp > 0 else 0.0
            keywords.append(
                GoogleAdsKeywordRow(
                    keyword=str(kw_obj.get("text") or ""),
                    match_type=str(kw_obj.get("matchType") or ""),
                    campaign_name=str(c.get("name") or ""),
                    impressions=imp,
                    clicks=clk,
                    spend=spend,
                    conversions=conv,
                    ctr=ctr,
                )
            )

    devices: list[GoogleAdsDeviceRow] = []
    if isinstance(dev_res, list):
        total_dev_clicks = sum(int(float((r.get("metrics") or {}).get("clicks") or 0)) for r in dev_res)
        for r in dev_res:
            seg = r.get("segments") or {}
            m = r.get("metrics") or {}
            clk = int(float(m.get("clicks") or 0))
            devices.append(
                GoogleAdsDeviceRow(
                    device=str(seg.get("device") or "OTHER"),
                    impressions=int(float(m.get("impressions") or 0)),
                    clicks=clk,
                    spend=round(float(m.get("costMicros") or 0) / 1_000_000.0, 2),
                    conversions=round(float(m.get("conversions") or 0), 1),
                    share_pct=round((clk / total_dev_clicks) * 100, 1) if total_dev_clicks > 0 else 0.0,
                )
            )
        devices.sort(key=lambda d: d.clicks, reverse=True)

    def _aggregate_demographic(
        raw_rows: Any,
        extractor,
        labels_map: dict[str, str],
    ) -> list[GoogleAdsDemographicRow]:
        if not isinstance(raw_rows, list):
            return []
        buckets: dict[str, dict[str, float]] = {}
        for r in raw_rows:
            raw_key = str(extractor(r) or "UNDETERMINED")
            label = labels_map.get(raw_key, raw_key)
            m = r.get("metrics") or {}
            b = buckets.setdefault(label, {"imp": 0.0, "clk": 0.0, "spend": 0.0, "conv": 0.0})
            b["imp"] += float(m.get("impressions") or 0)
            b["clk"] += float(m.get("clicks") or 0)
            b["spend"] += float(m.get("costMicros") or 0) / 1_000_000.0
            b["conv"] += float(m.get("conversions") or 0)

        tot_clk = sum(v["clk"] for v in buckets.values())
        rows_out: list[GoogleAdsDemographicRow] = []
        for lbl, b in buckets.items():
            imp = int(b["imp"])
            clk = int(b["clk"])
            sp = round(b["spend"], 2)
            conv = round(b["conv"], 1)
            rows_out.append(
                GoogleAdsDemographicRow(
                    label=lbl,
                    impressions=imp,
                    clicks=clk,
                    spend=sp,
                    conversions=conv,
                    share_pct=round((clk / tot_clk) * 100, 1) if tot_clk > 0 else 0.0,
                    ctr=round((clk / imp) * 100, 2) if imp > 0 else 0.0,
                    cpl=round(sp / conv, 2) if conv > 0 else 0.0,
                )
            )
        rows_out.sort(key=lambda x: x.clicks, reverse=True)
        return rows_out

    age_groups = _aggregate_demographic(
        age_res,
        lambda r: ((r.get("adGroupCriterion") or {}).get("ageRange") or {}).get("type"),
        AGE_LABELS,
    )
    genders = _aggregate_demographic(
        gen_res,
        lambda r: ((r.get("adGroupCriterion") or {}).get("gender") or {}).get("type"),
        GENDER_LABELS,
    )

    return GoogleAdsInsights(
        period_note=period_note,
        campaigns=campaigns,
        keywords=keywords,
        search_terms=search_terms,
        devices=devices,
        age_groups=age_groups,
        genders=genders,
    )


async def sync_client_ads_and_ga4(req: MetricsSyncRequest) -> MetricsSyncResponse:
    warnings: list[str] = []
    ads_data: dict[str, dict[str, float | int]] = {}
    ga4_data: dict[str, dict[str, int]] = {}
    ads_daily_data: dict[str, dict[str, float | int]] = {}
    ga4_daily_data: dict[str, dict[str, int]] = {}
    ads_insights: GoogleAdsInsights | None = None
    ga4_pages: list[Ga4PageRow] = []
    ga4_channels: list[Ga4ChannelRow] = []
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

    # Intervalo diário e de Raio-X: usa start_date/end_date se informado; senão últimos 90 dias (dia a dia) e últimos 30 dias (Raio-X)
    has_custom_range = len((req.start_date or "").strip()) == 10 and len((req.end_date or "").strip()) == 10
    if has_custom_range:
        daily_start, daily_end = _resolve_date_range(req.months, req.start_date, req.end_date)
        insights_start, insights_end = daily_start, daily_end
    else:
        today = datetime.date.today()
        daily_start = (today - datetime.timedelta(days=89)).isoformat()
        daily_end = today.isoformat()
        insights_start, insights_end = "", ""

    tasks: list[tuple[str, Any]] = []
    if has_ads_id and ads_ready:
        tasks.append(("ads", fetch_google_ads_monthly_metrics(req.google_ads_id, req.months)))
        tasks.append(("ads_daily", fetch_google_ads_daily_metrics(req.google_ads_id, daily_start, daily_end)))
        tasks.append(("ads_insights", fetch_google_ads_insights(req.google_ads_id, insights_start, insights_end)))
    if has_ga4_id and ga4_ready:
        tasks.append(("ga4", fetch_ga4_monthly_metrics(req.ga4_property_id, req.months)))
        tasks.append(("ga4_daily", fetch_ga4_daily_metrics(req.ga4_property_id, daily_start, daily_end)))
        tasks.append(("ga4_insights", fetch_ga4_insights(req.ga4_property_id, insights_start or daily_start, insights_end or daily_end)))

    if not tasks:
        return MetricsSyncResponse(
            ok=False,
            warnings=warnings,
            error="Configure as credenciais do Google Ads API e/ou GA4 em Conexões & .env antes de sincronizar.",
        )

    results = await asyncio.gather(*(t[1] for t in tasks), return_exceptions=True)
    for (kind, _), res in zip(tasks, results):
        if isinstance(res, Exception):
            if kind in ("ads", "ga4"):
                warnings.append(f"Falha ao consultar {kind.upper()}: {res}")
        elif kind == "ads":
            ads_data = res
            ads_synced = True
        elif kind == "ads_daily":
            ads_daily_data = res
        elif kind == "ads_insights":
            ads_insights = res
        elif kind == "ga4":
            ga4_data = res
            ga4_synced = True
        elif kind == "ga4_daily":
            ga4_daily_data = res
        elif kind == "ga4_insights":
            ga4_pages, ga4_channels = res

    if not ads_synced and not ga4_synced:
        return MetricsSyncResponse(
            ok=False,
            warnings=warnings,
            error=" | ".join(warnings) or "Nenhuma métrica retornada pelas APIs.",
        )

    if ads_insights is None:
        ads_insights = GoogleAdsInsights(
            period_note=(
                f"{_day_label_from_yyyy_mm_dd(daily_start)} a {_day_label_from_yyyy_mm_dd(daily_end)}"
                if has_custom_range
                else "Últimos 30 dias"
            )
        )
    ads_insights.ga4_pages = ga4_pages
    ads_insights.ga4_channels = ga4_channels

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

    daily_snapshots: list[SyncedMetricRow] = []
    for d_str in sorted(ads_daily_data.keys()):
        d_row = ads_daily_data[d_str]
        daily_snapshots.append(
            SyncedMetricRow(
                period_start=d_str,
                period_end=d_str,
                period_label=_day_label_from_yyyy_mm_dd(d_str),
                source="google_ads",
                spend=float(d_row.get("spend", 0.0)),
                impressions=int(d_row.get("impressions", 0)),
                clicks=int(d_row.get("clicks", 0)),
                conversions=int(d_row.get("conversions", 0)),
                cpc=float(d_row.get("cpc", 0.0)),
                roas=float(d_row.get("roas", 0.0)),
                sessions=0,
            )
        )

    for d_str in sorted(ga4_daily_data.keys()):
        d_row = ga4_daily_data[d_str]
        daily_snapshots.append(
            SyncedMetricRow(
                period_start=d_str,
                period_end=d_str,
                period_label=_day_label_from_yyyy_mm_dd(d_str),
                source="ga4",
                spend=0.0,
                impressions=0,
                clicks=0,
                conversions=int(d_row.get("conversions", 0)),
                cpc=0.0,
                roas=0.0,
                sessions=int(d_row.get("sessions", 0)),
            )
        )

    return MetricsSyncResponse(
        ok=True,
        google_ads_synced=ads_synced,
        ga4_synced=ga4_synced,
        snapshots=snapshots,
        daily_snapshots=daily_snapshots,
        ads_insights=ads_insights,
        warnings=warnings,
    )
