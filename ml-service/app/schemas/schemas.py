from typing import List, Optional

from pydantic import BaseModel, Field


class CropRecommendRequest(BaseModel):
    nitrogen: float = Field(..., ge=0, le=1000, description="Soil nitrogen (same scale as training data)")
    phosphorus: float = Field(..., ge=0, le=1000)
    potassium: float = Field(..., ge=0, le=1000)
    temperature: float = Field(..., ge=-20, le=60, description="Temperature (deg C)")
    humidity: float = Field(..., ge=0, le=100, description="Relative humidity (%)")
    ph: float = Field(..., ge=0, le=14, description="Soil pH")
    rainfall: float = Field(..., ge=0, le=10000, description="Seasonal rainfall (mm)")


class FertilizerAdviseRequest(BaseModel):
    crop_name: str = Field(..., min_length=1)
    growth_stage: str = "Sowing"
    target_yield_q_per_acre: Optional[float] = Field(None, gt=0)
    farm_area_acres: float = Field(..., gt=0)
    soil_n: Optional[float] = Field(None, ge=0)
    soil_p: Optional[float] = Field(None, ge=0)
    soil_k: Optional[float] = Field(None, ge=0)
    soil_ph: Optional[float] = Field(None, ge=3, le=10.5)


class YieldPredictRequest(BaseModel):
    crop_name: str
    area_acres: float = Field(..., gt=0)
    soil_type: str
    irrigation_type: str
    rainfall_mm: float = Field(..., ge=0, le=10000)
    temp_c: float = Field(..., ge=-20, le=60)
    n_applied: float = Field(..., ge=0)
    p_applied: float = Field(..., ge=0)
    k_applied: float = Field(..., ge=0)


class DailyTemp(BaseModel):
    tmax: float = Field(..., ge=-40, le=60)
    tmin: float = Field(..., ge=-50, le=50)


class HarvestPredictRequest(BaseModel):
    crop_name: str
    crop_variety: str = "Standard"
    sowing_date: str
    current_temp_c: float = Field(..., ge=-20, le=60)
    seven_day_gdd_rate: float = Field(..., ge=0)
    accumulated_gdd_to_date: Optional[float] = Field(None, ge=0)
    # Preferred: raw daily temperatures, so GDD is computed with the crop's own base/cutoff.
    observed_daily_temps: Optional[List[DailyTemp]] = Field(None, max_length=1200)
    forecast_daily_temps: Optional[List[DailyTemp]] = Field(None, max_length=16)


class PriceObservation(BaseModel):
    date: str
    price: float


class MarketForecastRequest(BaseModel):
    commodity: str
    observations: List[PriceObservation] = []
    forecast_days: int = Field(14, ge=1, le=30)
