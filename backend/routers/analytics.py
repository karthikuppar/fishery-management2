from datetime import datetime, timezone
from fastapi import APIRouter, status
from typing import Optional
from pydantic import BaseModel

from services.marine_service import MarineService
from repos.marine_repo import MarineRepo
from services.ml_service import ml_service
from models.data_models import SpoilagePrediction

router = APIRouter()
repo = MarineRepo()
service = MarineService(repo)


# =====================================================
# 1️⃣ GET SPOILAGE PREDICTION BY BATCH
# =====================================================

@router.get("/spoilage/{batch_id}", response_model=SpoilagePrediction)
async def get_spoilage(batch_id: int):
    return await service.get_spoilage_by_batch(batch_id)


# =====================================================
# 2️⃣ SPOILAGE RISK EVALUATION (ML)
# =====================================================

class SpoilageRequest(BaseModel):
    catch_batch_id: int
    hours_since_catch: float
    hours_before_ice: float
    avg_storage_temp: float
    temp_variance: float
    species_shelf_life: float
    weight_kg: float


def _hours_since(value):
    if value is None:
        return 0
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return max(0, (datetime.now(timezone.utc) - value.astimezone(timezone.utc)).total_seconds() / 3600)


def _predict_batch(batch: dict, storage_temp: float = 2.0):
    shelf_life = float(batch.get("avg_shelf_life_hours") or 48)
    hours_since_catch = _hours_since(batch.get("catch_time"))
    ice_time = batch.get("ice_applied_time")
    hours_before_ice = _hours_since(batch.get("catch_time")) - _hours_since(ice_time) if ice_time else 2
    hours_before_ice = max(0, min(hours_since_catch, hours_before_ice))

    if ml_service.is_ready():
        result = ml_service.predict_spoilage(
            hours_since_catch=hours_since_catch,
            hours_before_ice=hours_before_ice,
            avg_storage_temp=storage_temp,
            temp_variance=0.8,
            species_shelf_life=shelf_life,
            weight_kg=float(batch.get("catch_weight_kg") or 0),
        )
    else:
        risk = min(0.98, max(0.02, (hours_since_catch / max(shelf_life, 1)) + max(0, storage_temp - 2) * 0.05))
        result = {
            "predicted_risk": round(risk, 4),
            "confidence_score": 0.72,
            "recommended_action": "Fast-track to auction" if risk >= 0.7 else "Increase monitoring frequency" if risk >= 0.5 else "Safe for storage",
        }

    shelf_remaining = max(0, shelf_life * (1 - float(result["predicted_risk"])))
    return {
        "batch_id": batch.get("id"),
        "species_id": batch.get("species_id"),
        "species_name": batch.get("species_name") or f"Species #{batch.get('species_id')}",
        "landing_port": batch.get("landing_port"),
        "quality_grade": batch.get("quality_grade"),
        "current_status": batch.get("current_status"),
        "catch_weight_kg": batch.get("catch_weight_kg"),
        "catch_time": batch.get("catch_time"),
        "hours_since_catch": round(hours_since_catch, 1),
        "species_shelf_life_hours": shelf_life,
        "shelf_life_remaining_hours": round(shelf_remaining, 1),
        "shelf_life_used_percent": round(min(100, (hours_since_catch / max(shelf_life, 1)) * 100), 1),
        "predicted_risk": result["predicted_risk"],
        "confidence_score": result["confidence_score"],
        "recommended_action": result["recommended_action"],
        "storage_temp": storage_temp,
    }


@router.post("/evaluate-spoilage")
async def evaluate_spoilage(req: SpoilageRequest):

    if not ml_service.is_ready():
        return {
            "success": False,
            "message": "ML model not available. Train it first."
        }

    # 🔥 Correct ML call
    result = ml_service.predict_spoilage(
        hours_since_catch=req.hours_since_catch,
        hours_before_ice=req.hours_before_ice,
        avg_storage_temp=req.avg_storage_temp,
        temp_variance=req.temp_variance,
        species_shelf_life=req.species_shelf_life,
        weight_kg=req.weight_kg,
    )

    # Save prediction to DB
    prediction = SpoilagePrediction(
        catch_batch_id=req.catch_batch_id,
        predicted_risk=result["predicted_risk"],
        confidence_score=result["confidence_score"],
        recommended_action=result["recommended_action"],
    )

    await service.create_spoilage_prediction(prediction)

    return {
        "success": True,
        "message": "Spoilage risk evaluated successfully",
        "data": result,
    }


@router.get("/batch-shelf-life")
async def batch_shelf_life():
    batches = await service.get_catch_batch_details()
    storages = await service.list_storage_units()
    default_temp = 2.0
    if storages:
        default_temp = sum(s.current_temp for s in storages) / len(storages)

    predictions = [_predict_batch(batch, default_temp) for batch in batches]
    predictions.sort(key=lambda item: item["shelf_life_remaining_hours"], reverse=True)

    return {
        "success": True,
        "ml_ready": ml_service.is_ready(),
        "count": len(predictions),
        "highest_shelf_life_batch_id": predictions[0]["batch_id"] if predictions else None,
        "batches": predictions,
    }
class StatusUpdateRequest(BaseModel):
    status: str

@router.patch("/{batch_id}/status")
async def update_status(batch_id: int, req: StatusUpdateRequest):
    return await service.update_catch_status(batch_id, req.status)
