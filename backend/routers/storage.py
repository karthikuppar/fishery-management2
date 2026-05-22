from fastapi import APIRouter, status
from typing import List

from services.marine_service import MarineService
from repos.marine_repo import MarineRepo
from models.data_models import ColdStorageUnit, TemperatureLog

router = APIRouter()
repo = MarineRepo()
service = MarineService(repo)


# =====================================================
# 1️⃣ LIST STORAGE UNITS
# =====================================================

@router.get("/", response_model=List[ColdStorageUnit])
async def get_storage_units():
    """
    Retrieve all cold storage units.

    Includes:
    - location
    - max_capacity_kg
    - current_load_kg
    - current_temp
    """
    return await service.list_storage_units()


# =====================================================
# 2️⃣ CREATE STORAGE UNIT
# =====================================================

@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=ColdStorageUnit,
)
async def create_storage_unit(storage: ColdStorageUnit):
    """
    Create a new cold storage unit.

    Required:
    - location
    - max_capacity_kg
    - current_load_kg
    - current_temp
    """
    return await service.create_storage_unit(storage)


# =====================================================
# 3️⃣ LOG TEMPERATURE
# =====================================================

@router.post(
    "/temperature",
    status_code=status.HTTP_201_CREATED,
    response_model=TemperatureLog,
)
async def log_temperature(temp: TemperatureLog):
    """
    Log temperature reading for a storage unit.

    Required:
    - storage_unit_id
    - recorded_temp
    - timestamp
    """
    return await service.log_temperature(temp)


# =====================================================
# 4️⃣ GET TEMPERATURE LOGS BY STORAGE UNIT
# =====================================================

@router.get("/{storage_id}/temperature")
async def get_temperature_logs(storage_id: int):
    return await service.get_temperature_logs(storage_id)


def _room_code(storage_id: int) -> str:
    return f"CU{220 + storage_id}"


@router.get("/live/rooms")
async def get_live_storage_rooms():
    units = await service.list_storage_units()
    batches = [
        batch
        for batch in await service.get_catch_batch_details()
        if (batch.get("current_status") or "").lower() in {"stored", "storage", "cold_storage", "in_storage"}
    ]

    rooms = []
    for index, unit in enumerate(units):
        assigned = [
            batch
            for batch in batches
            if units and batch.get("id") is not None and batch["id"] % len(units) == index
        ]
        latest_logs = await service.get_temperature_logs(unit.id)
        capacity_percent = round((unit.current_load_kg / unit.max_capacity_kg) * 100, 1) if unit.max_capacity_kg else 0
        rooms.append(
            {
                "id": unit.id,
                "room_id": _room_code(unit.id),
                "location": unit.location,
                "max_capacity_kg": unit.max_capacity_kg,
                "current_load_kg": unit.current_load_kg,
                "capacity_percent": capacity_percent,
                "current_temp": unit.current_temp,
                "temperature_logs": latest_logs[:16],
                "stored_batches": [
                    {
                        "batch_id": batch.get("id"),
                        "species_name": batch.get("species_name") or f"Species #{batch.get('species_id')}",
                        "catch_weight_kg": batch.get("catch_weight_kg"),
                        "landing_port": batch.get("landing_port"),
                        "quality_grade": batch.get("quality_grade"),
                        "current_status": batch.get("current_status"),
                    }
                    for batch in assigned
                ],
            }
        )

    return {"success": True, "rooms": rooms}
