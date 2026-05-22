from datetime import datetime, timezone
from statistics import mean
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException, Query
from json import JSONDecodeError

from settings import get_config


router = APIRouter()

DATA_GOV_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"
DATA_GOV_API_URL = f"https://api.data.gov.in/resource/{DATA_GOV_RESOURCE_ID}"
DATA_GOV_API_KEY = get_config("DATA_GOV_API_KEY", get_config("DATAGOV_API_KEY", ""))

HARBOUR_DISTRICTS = {
    "Malpe": "Udupi",
    "Udupi": "Udupi",
    "Mangaluru": "Dakshina Kannada",
    "Karwar": "Uttara Kannada",
    "Kundapur": "Udupi",
}

KARNATAKA_PORTS = [
    {"name": "Malpe", "district": "Udupi"},
    {"name": "Mangaluru", "district": "Dakshina Kannada"},
    {"name": "Karwar", "district": "Uttara Kannada"},
    {"name": "Kundapur", "district": "Udupi"},
    {"name": "Udupi", "district": "Udupi"},
]


def _price(value) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0


def _normalize_record(record: dict) -> dict:
    modal_price = _price(record.get("modal_price"))
    min_price = _price(record.get("min_price"))
    max_price = _price(record.get("max_price"))

    return {
        "state": record.get("state", ""),
        "district": record.get("district", ""),
        "market": record.get("market", ""),
        "commodity": record.get("commodity", ""),
        "variety": record.get("variety", ""),
        "grade": record.get("grade", ""),
        "arrivalDate": record.get("arrival_date", ""),
        "minPrice": min_price,
        "maxPrice": max_price,
        "modalPrice": modal_price,
        "pricePerKg": round(modal_price / 100, 2) if modal_price else 0,
        "spread": round(max_price - min_price, 2),
    }


def _sensex_points(item: dict) -> list[dict]:
    min_price = item["minPrice"]
    modal_price = item["modalPrice"]
    max_price = item["maxPrice"]
    if not modal_price:
        return []

    anchors = [
        min_price or modal_price * 0.92,
        modal_price * 0.98,
        modal_price * 1.01,
        modal_price * 0.995,
        max_price or modal_price * 1.08,
        modal_price,
    ]
    return [{"slot": f"T{index + 1}", "price": round(value / 100, 2)} for index, value in enumerate(anchors)]


def _commodity_rows(records: list[dict]) -> list[dict]:
    grouped: dict[str, list[dict]] = {}
    for record in records:
        species = record["variety"] or record["commodity"] or "Fish"
        grouped.setdefault(species, []).append(record)

    rows = []
    for species, items in grouped.items():
        modal_values = [item["modalPrice"] for item in items if item["modalPrice"]]
        max_values = [item["maxPrice"] for item in items if item["maxPrice"]]
        min_values = [item["minPrice"] for item in items if item["minPrice"]]
        best = max(items, key=lambda item: item["modalPrice"])
        modal_average = round(mean(modal_values), 2) if modal_values else 0
        min_price = round(min(min_values), 2) if min_values else 0
        max_price = round(max(max_values), 2) if max_values else 0
        spread = round(max_price - min_price, 2)
        range_position = round(((modal_average - min_price) / spread) * 100, 1) if spread else 50
        change_percent = round((range_position - 50) / 5, 2)

        row = {
            "id": species.lower().replace(" ", "-").replace("/", "-"),
            "species": species,
            "commodity": best["commodity"],
            "market": best["market"],
            "district": best["district"],
            "state": best["state"],
            "variety": best["variety"],
            "grade": best["grade"],
            "arrivalDate": best["arrivalDate"],
            "today": modal_average,
            "modalPrice": modal_average,
            "pricePerKg": round(modal_average / 100, 2) if modal_average else 0,
            "minPrice": min_price,
            "maxPrice": max_price,
            "minPerKg": round(min_price / 100, 2) if min_price else 0,
            "maxPerKg": round(max_price / 100, 2) if max_price else 0,
            "marketCount": len({item["market"] for item in items if item["market"]}),
            "recordCount": len(items),
            "spread": spread,
            "rangePosition": range_position,
            "changePercent": change_percent,
        }
        row["trend"] = _sensex_points(row)
        rows.append(row)

    return sorted(rows, key=lambda item: item["modalPrice"], reverse=True)


def _port_rows(records: list[dict]) -> list[dict]:
    ports = []
    for port in KARNATAKA_PORTS:
        matches = [
            record
            for record in records
            if record["district"].lower() == port["district"].lower()
            or port["name"].lower() in record["market"].lower()
        ]
        best = max(matches, key=lambda item: item["modalPrice"], default=None)
        ports.append(
            {
                "name": port["name"],
                "district": port["district"],
                "hasOfficialQuote": best is not None,
                "species": best["variety"] if best else None,
                "market": best["market"] if best else None,
                "arrivalDate": best["arrivalDate"] if best else None,
                "pricePerKg": best["pricePerKg"] if best else None,
                "modalPrice": best["modalPrice"] if best else None,
            }
        )
    return ports


@router.get("/prices")
async def get_market_prices(
    harbour: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    market: Optional[str] = Query(default=None),
    commodity: Optional[str] = Query(default="Fish"),
    limit: int = Query(default=100, ge=1, le=500),
):
    if not DATA_GOV_API_KEY:
        raise HTTPException(status_code=500, detail="DATA_GOV_API_KEY is not configured")

    selected_district = district or HARBOUR_DISTRICTS.get(harbour or "")
    params = {
        "api-key": DATA_GOV_API_KEY,
        "format": "json",
        "offset": 0,
        "limit": limit,
    }

    if state:
        params["filters[state]"] = state
    if selected_district:
        params["filters[district]"] = selected_district
    if market:
        params["filters[market]"] = market
    if commodity:
        params["filters[commodity]"] = commodity

    try:
        headers = {
            "Accept": "application/json",
            "User-Agent": "FisheryManagement/1.0 (+https://data.gov.in)",
        }
        async with httpx.AsyncClient(timeout=20, follow_redirects=True, headers=headers) as client:
            response = await client.get(DATA_GOV_API_URL, params=params)
            response.raise_for_status()
            payload = response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not reach data.gov.in mandi API") from exc
    except JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="data.gov.in returned a non-JSON response") from exc

    if payload.get("status") != "ok":
        raise HTTPException(status_code=502, detail=payload.get("message", "data.gov.in returned an error"))

    raw_records = payload.get("records", [])
    records = [_normalize_record(record) for record in raw_records]
    rows = _commodity_rows(records)
    best = rows[0] if rows else None

    return {
        "source": "data.gov.in",
        "resourceId": DATA_GOV_RESOURCE_ID,
        "title": payload.get("title", "Current Daily Price of Various Commodities from Various Markets (Mandi)"),
        "state": state,
        "district": selected_district,
        "harbour": harbour,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "updatedAt": payload.get("updated_date") or payload.get("updated"),
        "total": payload.get("total", 0),
        "count": payload.get("count", len(records)),
        "rows": rows,
        "records": records,
        "ports": _port_rows(records) if state == "Karnataka" else [],
        "alerts": [
            {
                "commodity": best["commodity"],
                "message": f"{best['species']} is leading the fish board at Rs {best['pricePerKg']}/kg in {best['market']}.",
            }
        ]
        if best
        else [],
    }
