from fastapi import APIRouter, status
from typing import List
from datetime import date
from pydantic import BaseModel

from services.marine_service import MarineService
from repos.marine_repo import MarineRepo
from models.data_models import Auction, Bid
from routers.analytics import _predict_batch

router = APIRouter()
repo = MarineRepo()
service = MarineService(repo)


class AuctionAgentRequest(BaseModel):
    query: str
    auction_id: str | None = None


def _room_code(storage_id: int) -> str:
    return f"CU{220 + storage_id}"


def _auction_price(batch: dict, prediction: dict) -> float:
    grade_bonus = {"A": 1.18, "B": 1.05, "C": 0.92}.get((batch.get("quality_grade") or "").upper(), 1.0)
    freshness_factor = max(0.65, 1 - float(prediction["predicted_risk"]) * 0.45)
    weight_factor = 1 + min(float(batch.get("catch_weight_kg") or 0), 1200) / 20000
    return round(145 * grade_bonus * freshness_factor * weight_factor, 2)


def _simulated_bids(base_price: float, batch_id: int, weight: float):
    buyers = ["Coastal Fresh Co", "Harbour Select", "BlueLine Exports"]
    return [
        {
            "buyer_name": buyers[index],
            "bid_price_per_kg": round(base_price * (1 + 0.025 * index + (batch_id % 3) * 0.006), 2),
            "quantity_kg": round(max(40, weight * (0.35 + index * 0.18)), 1),
        }
        for index in range(3)
    ]


async def _transparent_auction_cards():
    batches = await service.get_catch_batch_details()
    storages = await service.list_storage_units()
    cards = []

    excluded_statuses = {"auctioned", "sold", "spoiled", "discarded", "closed"}
    eligible = [
        batch
        for batch in batches
        if (batch.get("current_status") or "").lower() not in excluded_statuses
    ]

    for index, batch in enumerate(eligible):
        storage = storages[index % len(storages)] if storages else None
        logs = await service.get_temperature_logs(storage.id) if storage else []
        storage_temp = storage.current_temp if storage else 2.0
        prediction = _predict_batch(batch, storage_temp)
        base_price = _auction_price(batch, prediction)
        bids = _simulated_bids(base_price, batch.get("id") or index, float(batch.get("catch_weight_kg") or 0))
        highest = max(bids, key=lambda bid: bid["bid_price_per_kg"])
        auction_id = f"TA-{date.today().strftime('%Y%m%d')}-{batch.get('id')}"

        cards.append(
            {
                "id": auction_id,
                "auction_id": auction_id,
                "batch_id": batch.get("id"),
                "species_name": batch.get("species_name") or f"Species #{batch.get('species_id')}",
                "quality_grade": batch.get("quality_grade"),
                "catch_weight_kg": batch.get("catch_weight_kg"),
                "landing_port": batch.get("landing_port"),
                "catch_time": batch.get("catch_time"),
                "stored_hours": prediction["hours_since_catch"],
                "spoilage_percentage": round(prediction["predicted_risk"] * 100, 1),
                "shelf_life_remaining_hours": prediction["shelf_life_remaining_hours"],
                "recommended_action": prediction["recommended_action"],
                "base_price_per_kg": base_price,
                "current_highest_bid": highest["bid_price_per_kg"],
                "simulated_bids": bids,
                "status": "LIVE",
                "warehouse": {
                    "id": storage.id if storage else None,
                    "room_id": _room_code(storage.id) if storage else "CU-NA",
                    "location": storage.location if storage else "Unassigned cold room",
                    "current_temp": storage.current_temp if storage else None,
                    "capacity_kg": storage.max_capacity_kg if storage else None,
                    "current_load_kg": storage.current_load_kg if storage else None,
                },
                "temperature_logs": [
                    {
                        "recorded_temp": log.recorded_temp,
                        "timestamp": log.timestamp,
                    }
                    for log in logs[:8]
                ],
                "qr_payload": f"fishery://auction/{auction_id}?batch={batch.get('id')}",
            }
        )

    return cards


# =====================================================
# 1️⃣ CREATE AUCTION
# =====================================================

@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=Auction,
)
async def create_auction(auction: Auction):
    """
    Create a new auction session.

    Required:
    - port
    - auction_date
    - base_price_per_kg

    Optional:
    - recommended_price_per_kg
    """
    return await service.create_auction(auction)


# =====================================================
# 2️⃣ LIST ALL AUCTIONS
# =====================================================

@router.get("/", response_model=List[Auction])
async def list_auctions():
    """
    Retrieve all auction sessions.
    """
    return await service.list_auctions()


@router.get("/transparent")
async def transparent_auctions():
    """
    Simulated transparent auction cards generated from existing recorded batches,
    warehouse assignment, cold-room temperature logs, and ML spoilage prediction.
    """
    cards = await _transparent_auction_cards()
    return {
        "success": True,
        "count": len(cards),
        "auctions": cards,
    }


@router.post("/agent-advice")
async def auction_agent_advice(req: AuctionAgentRequest):
    """
    Deterministic auction-agent simulation for the fisherman UI.
    It runs a staged flow over auction, storage, spoilage, and bid evidence.
    """
    cards = await _transparent_auction_cards()
    if req.auction_id:
        cards = [card for card in cards if card["auction_id"] == req.auction_id]

    if not cards:
        return {
            "success": True,
            "answer": "I could not find an eligible auction card yet. Record or store a catch batch first, then I can compare bids.",
            "flow": [
                {"agent": "Auction Agent", "status": "No eligible auction found"},
                {"agent": "Storage Agent", "status": "Skipped"},
                {"agent": "Risk Agent", "status": "Skipped"},
            ],
            "recommendation": None,
        }

    ranked = sorted(
        cards,
        key=lambda card: (
            card["current_highest_bid"] * card["catch_weight_kg"]
            * (1 - min(card["spoilage_percentage"], 95) / 200)
        ),
        reverse=True,
    )
    best = ranked[0]
    best_bid = max(best["simulated_bids"], key=lambda bid: bid["bid_price_per_kg"])
    reserve = round(best["base_price_per_kg"] * 1.04, 2)
    should_accept = best_bid["bid_price_per_kg"] >= reserve or best["spoilage_percentage"] >= 65
    margin = round(best_bid["bid_price_per_kg"] - reserve, 2)

    flow = [
        {
            "agent": "Auction Agent",
            "status": f"Compared {len(cards)} auction cards and ranked by bid value, weight, and spoilage pressure.",
        },
        {
            "agent": "Storage Agent",
            "status": f"Checked {best['warehouse']['room_id']} at {best['warehouse']['location']} with current temp {best['warehouse']['current_temp']}C.",
        },
        {
            "agent": "Risk Agent",
            "status": f"Batch {best['batch_id']} spoilage is {best['spoilage_percentage']}% with {best['shelf_life_remaining_hours']}h shelf life left.",
        },
        {
            "agent": "Bid Agent",
            "status": f"Best buyer is {best_bid['buyer_name']} at Rs {best_bid['bid_price_per_kg']}/kg for {best_bid['quantity_kg']} kg.",
        },
    ]

    answer = (
        f"Best bid right now is {best_bid['buyer_name']} for {best['species_name']} batch {best['batch_id']} "
        f"at Rs {best_bid['bid_price_per_kg']}/kg. Reserve is Rs {reserve}/kg, so the bid is "
        f"{'above' if margin >= 0 else 'below'} reserve by Rs {abs(margin)}/kg. "
        f"Storage evidence: {best['warehouse']['room_id']} at {best['warehouse']['location']}, "
        f"{best['warehouse']['current_temp']}C, spoilage {best['spoilage_percentage']}%. "
        f"{'Shall I place/accept this bid?' if should_accept else 'I would wait for a stronger bid unless spoilage rises.'}"
    )

    return {
        "success": True,
        "query": req.query,
        "answer": answer,
        "flow": flow,
        "recommendation": {
            "auction_id": best["auction_id"],
            "batch_id": best["batch_id"],
            "species_name": best["species_name"],
            "buyer_name": best_bid["buyer_name"],
            "bid_price_per_kg": best_bid["bid_price_per_kg"],
            "reserve_price_per_kg": reserve,
            "margin_per_kg": margin,
            "should_accept": should_accept,
            "next_action": "Accept/place this bid" if should_accept else "Wait and monitor",
        },
    }


# =====================================================
# 3️⃣ CREATE BID
# =====================================================

@router.post(
    "/bid",
    status_code=status.HTTP_201_CREATED,
    response_model=Bid,
)
async def create_bid(bid: Bid):
    """
    Create a new bid for an auction.

    Required:
    - auction_id
    - buyer_name
    - bid_price_per_kg
    - quantity_kg
    - timestamp
    """
    return await service.create_bid(bid)


# =====================================================
# 4️⃣ LIST BIDS BY AUCTION
# =====================================================

@router.get("/{auction_id}/bids", response_model=List[Bid])
async def list_bids(auction_id: int):
    """
    Retrieve all bids for a specific auction.
    """
    return await service.list_bids(auction_id)
