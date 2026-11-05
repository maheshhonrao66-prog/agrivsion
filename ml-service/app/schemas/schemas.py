from typing import Optional, List
from pydantic import BaseModel, Field

class CropRecommendRequest(BaseModel):
    nitrogen: float = Field(..., ge=0, le=300, description="Soil Nitrogen content (kg/ha)")
    phosphorus: float = Field(..., ge=0, le=200, description="Soil Phosphorus content (kg/ha)")
    potassium: float = Field(..., ge=0, le=300, description="Soil Potassium content (kg/ha)")
    temperature: float = Field(..., ge=-10, le=60, description="Ambient Temperature (°C)")
    humidity: float = Field(..., ge=0, le=100, description="Relative Humidity (%)")
    ph: float = Field(..., ge=2.5, le=12.0, description="Soil pH value")
    rainfall: float = Field(..., ge=0, le=3500, description="Rainfall (mm)")

class FertilizerAdviseRequest(BaseModel):
    crop_name: str
    growth_stage: str
    target_yield: float = Field(..., gt=0)
    farm_area_acres: float = Field(..., gt=0)
    soil_n: float = Field(..., ge=0)
    soil_p: float = Field(..., ge=0)
    soil_k: float = Field(..., ge=0)
    soil_ph: float = Field(..., ge=3, le=10.5)

class YieldPredictRequest(BaseModel):
    crop_name: str
    area_acres: float = Field(..., gt=0)
    soil_type: str
    irrigation_type: str
    rainfall_mm: float = Field(..., ge=0, le=3500)
    temp_c: float = Field(..., ge=-5, le=55)
    n_applied: float = Field(..., ge=0)
    p_applied: float = Field(..., ge=0)
    k_applied: float = Field(..., ge=0)

class HarvestPredictRequest(BaseModel):
    crop_name: str
    crop_variety: str = "Standard"
    sowing_date: str
    current_temp_c: float = Field(26.0, ge=-5, le=55)
    seven_day_gdd_rate: float = Field(84.0, ge=0)

class MarketForecastRequest(BaseModel):
    commodity: str
    historical_days: int = 30
    forecast_days: int = 14

class ChatOrchestratorRequest(BaseModel):
    message: Optional[str] = None
    language: str = "en"
    farm_id: Optional[str] = None
    farm_context: Optional[dict] = None
    conversation_history: Optional[List[dict]] = None

class ChatOrchestratorResponse(BaseModel):
    success: bool = True
    intent_detected: str
    tools_called: List[str]
    content: str
    sources: List[str]
    timestamp: str
    next_steps: List[str]
    follow_up_suggestions: List[str]
    language: str
