"""
AgriVision AI - Production FastAPI Machine Learning Microservice
Port: 8000
Interactive OpenAPI Documentation: http://localhost:8000/docs
"""

import os
import json
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.schemas.schemas import (
    CropRecommendRequest,
    FertilizerAdviseRequest,
    YieldPredictRequest,
    HarvestPredictRequest,
    MarketForecastRequest
)

from app.services.crop_recommender import crop_recommender_service
from app.services.fertilizer_advisor import fertilizer_advisor_service
from app.services.disease_detector import disease_detector_service
from app.services.pest_detector import pest_detector_service
from app.services.weed_detector import weed_detector_service
from app.services.yield_predictor import yield_predictor_service
from app.services.harvest_predictor import harvest_predictor_service
from app.services.market_forecaster import market_forecaster_service

app = FastAPI(
    title="AgriVision AI - Machine Learning Microservice",
    version="1.0.0",
    description="Dedicated high-throughput ML inference service powering Crop Recommendation, STCR Fertilizer, CV Disease, YOLO Pest, Weed Segmentation, Yield Regression, GDD Phenology, and Market Forecasting."
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "AgriVision ML Service",
        "version": "1.0.0",
        "port": 8000,
        "models_status": {
            "crop_recommender": crop_recommender_service.model is not None,
            "fertilizer_advisor": len(fertilizer_advisor_service.rules) > 0,
            "disease_detector": len(disease_detector_service.classes) > 0,
            "pest_detector": len(pest_detector_service.classes) > 0,
            "weed_segmenter": True,
            "yield_predictor": yield_predictor_service.pipeline is not None,
            "harvest_predictor": len(harvest_predictor_service.targets) > 0,
            "market_forecaster": True
        }
    }

@app.post("/api/v1/crop/recommend")
def recommend_crop(req: CropRecommendRequest):
    try:
        return crop_recommender_service.predict(
            nitrogen=req.nitrogen,
            phosphorus=req.phosphorus,
            potassium=req.potassium,
            temperature=req.temperature,
            humidity=req.humidity,
            ph=req.ph,
            rainfall=req.rainfall
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/fertilizer/advise")
def advise_fertilizer(req: FertilizerAdviseRequest):
    try:
        return fertilizer_advisor_service.advise(
            crop_name=req.crop_name,
            growth_stage=req.growth_stage,
            target_yield=req.target_yield,
            farm_area_acres=req.farm_area_acres,
            soil_n=req.soil_n,
            soil_p=req.soil_p,
            soil_k=req.soil_k,
            soil_ph=req.soil_ph
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/disease/detect")
async def detect_disease(file: UploadFile = File(...)):
    try:
        image_bytes = await file.read()
        return disease_detector_service.detect(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/pest/detect")
async def detect_pest(file: UploadFile = File(...)):
    try:
        image_bytes = await file.read()
        return pest_detector_service.detect(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/weed/detect")
async def detect_weed(file: UploadFile = File(...)):
    try:
        image_bytes = await file.read()
        return weed_detector_service.detect(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/yield/predict")
def predict_yield(req: YieldPredictRequest):
    try:
        return yield_predictor_service.predict(
            crop_name=req.crop_name,
            area_acres=req.area_acres,
            soil_type=req.soil_type,
            irrigation_type=req.irrigation_type,
            rainfall_mm=req.rainfall_mm,
            temp_c=req.temp_c,
            n_applied=req.n_applied,
            p_applied=req.p_applied,
            k_applied=req.k_applied
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/harvest/predict")
def predict_harvest(req: HarvestPredictRequest):
    try:
        return harvest_predictor_service.predict(
            crop_name=req.crop_name,
            crop_variety=req.crop_variety,
            sowing_date=req.sowing_date,
            current_temp_c=req.current_temp_c,
            seven_day_gdd_rate=req.seven_day_gdd_rate
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/v1/market/forecast")
def forecast_market(req: MarketForecastRequest):
    try:
        return market_forecaster_service.forecast(
            commodity=req.commodity,
            historical_days=req.historical_days,
            forecast_days=req.forecast_days
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/v1/models/evaluation")
def get_model_evaluation_metrics():
    """
    Exposes verified internal model evaluation metrics for all trained pipelines
    """
    base_dir = os.path.dirname(os.path.abspath(__file__))
    models_dir = os.path.join(base_dir, 'models')
    
    modules = {}
    for filename in os.listdir(models_dir):
        if filename.endswith('_meta.json'):
            module_name = filename.replace('_meta.json', '')
            with open(os.path.join(models_dir, filename), 'r') as f:
                modules[module_name] = json.load(f)

    return {
        "status": "success",
        "models_count": len(modules),
        "registry": modules
    }

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)
