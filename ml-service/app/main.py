"""
AgriVision ML microservice (FastAPI).

Security: if ML_SERVICE_TOKEN is set, every /api/* request must send the header
`X-Service-Token: <token>`. The Node backend sends it automatically when the same
variable is configured there. Set it in production so the service is not an open API.
"""

import hmac
import json
import os
from typing import Optional

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.schemas.schemas import (
    CropRecommendRequest,
    FertilizerAdviseRequest,
    HarvestPredictRequest,
    MarketForecastRequest,
    YieldPredictRequest,
)
from app.services.crop_recommender import crop_recommender_service
from app.services.disease_detector import disease_detector_service
from app.services.fertilizer_advisor import fertilizer_advisor_service
from app.services.harvest_predictor import harvest_predictor_service
from app.services.market_forecaster import market_forecaster_service
from app.services.pest_detector import pest_detector_service
from app.services.weed_detector import weed_detector_service
from app.services.yield_predictor import yield_predictor_service

SERVICE_TOKEN = os.environ.get('ML_SERVICE_TOKEN', '').strip()
MAX_UPLOAD_BYTES = int(os.environ.get('MAX_UPLOAD_BYTES', str(10 * 1024 * 1024)))
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get('ML_CORS_ORIGINS', '').split(',') if o.strip()]

app = FastAPI(
    title="AgriVision AI - ML Service",
    version="4.0.0",
    description="Crop recommendation, STCR fertilizer calculation, leaf-disease classification, yield regression, GDD harvest timing and price-trend estimation.",
)

# Browsers should talk to the Node backend, not to this service. CORS is closed unless configured.
if ALLOWED_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-Service-Token"],
    )


@app.middleware("http")
async def require_service_token(request: Request, call_next):
    if SERVICE_TOKEN and request.url.path.startswith('/api/'):
        supplied = request.headers.get('x-service-token', '')
        if not hmac.compare_digest(supplied, SERVICE_TOKEN):
            return JSONResponse(status_code=401, content={'status': 'UNAUTHORIZED', 'error': 'Invalid or missing service token.'})
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    fields = ['.'.join(str(p) for p in e.get('loc', [])[1:]) for e in exc.errors()]
    return JSONResponse(status_code=422, content={
        'status': 'UNSUPPORTED_INPUT',
        'error': 'Invalid input: ' + '; '.join(f"{f}: {e.get('msg')}" for f, e in zip(fields, exc.errors())),
        'fields': fields,
    })


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception):
    print(f'[ML] Unhandled error on {request.url.path}: {exc!r}')
    return JSONResponse(status_code=500, content={'status': 'ERROR', 'error': 'Internal ML service error.'})


def models_status():
    return {
        'crop_recommender': crop_recommender_service.model is not None,
        'fertilizer_advisor': len(fertilizer_advisor_service.rules) > 0,
        'disease_detector': disease_detector_service.is_ready,
        'pest_detector': pest_detector_service.is_ready,
        'vegetation_cover_estimator': weed_detector_service.is_ready,
        'yield_predictor': yield_predictor_service.pipeline is not None,
        'harvest_predictor': len(harvest_predictor_service.targets) > 0,
        'market_trend': True,
    }


@app.get("/health")
def health_check():
    status = models_status()
    # Pest identification is optional (needs a separately trained head), so it doesn't degrade health.
    core = {k: v for k, v in status.items() if k != 'pest_detector'}
    return {
        'status': 'healthy' if all(core.values()) else 'degraded',
        'service': 'AgriVision ML Service',
        'version': app.version,
        'models_status': status,
    }


async def read_upload(file: UploadFile) -> bytes:
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError('upload too large')
    return data


def too_large():
    return JSONResponse(status_code=413, content={'status': 'UNSUPPORTED_INPUT', 'error': 'Image exceeds the upload size limit.'})


@app.post("/api/v1/crop/recommend")
def recommend_crop(req: CropRecommendRequest):
    return crop_recommender_service.predict(
        nitrogen=req.nitrogen, phosphorus=req.phosphorus, potassium=req.potassium,
        temperature=req.temperature, humidity=req.humidity, ph=req.ph, rainfall=req.rainfall)


@app.post("/api/v1/fertilizer/advise")
def advise_fertilizer(req: FertilizerAdviseRequest):
    return fertilizer_advisor_service.advise(
        crop_name=req.crop_name, growth_stage=req.growth_stage,
        target_yield_q_per_acre=req.target_yield_q_per_acre, farm_area_acres=req.farm_area_acres,
        soil_n=req.soil_n, soil_p=req.soil_p, soil_k=req.soil_k, soil_ph=req.soil_ph)


@app.post("/api/v1/disease/detect")
async def detect_disease(file: UploadFile = File(...), crop: Optional[str] = Form(None, max_length=60)):
    try:
        data = await read_upload(file)
    except ValueError:
        return too_large()
    return disease_detector_service.detect(data, crop=crop)


@app.post("/api/v1/pest/detect")
async def detect_pest(file: UploadFile = File(...)):
    try:
        data = await read_upload(file)
    except ValueError:
        return too_large()
    return pest_detector_service.detect(data)


@app.post("/api/v1/weed/detect")
async def detect_weed(file: UploadFile = File(...)):
    try:
        data = await read_upload(file)
    except ValueError:
        return too_large()
    return weed_detector_service.detect(data)


@app.post("/api/v1/yield/predict")
def predict_yield(req: YieldPredictRequest):
    return yield_predictor_service.predict(
        crop_name=req.crop_name, area_acres=req.area_acres, soil_type=req.soil_type,
        irrigation_type=req.irrigation_type, rainfall_mm=req.rainfall_mm, temp_c=req.temp_c,
        n_applied=req.n_applied, p_applied=req.p_applied, k_applied=req.k_applied)


@app.post("/api/v1/harvest/predict")
def predict_harvest(req: HarvestPredictRequest):
    return harvest_predictor_service.predict(
        crop_name=req.crop_name, crop_variety=req.crop_variety, sowing_date=req.sowing_date,
        current_temp_c=req.current_temp_c, seven_day_gdd_rate=req.seven_day_gdd_rate,
        accumulated_gdd_to_date=req.accumulated_gdd_to_date,
        observed_daily_temps=[t.model_dump() for t in req.observed_daily_temps] if req.observed_daily_temps else None,
        forecast_daily_temps=[t.model_dump() for t in req.forecast_daily_temps] if req.forecast_daily_temps else None)


@app.post("/api/v1/market/forecast")
def forecast_market(req: MarketForecastRequest):
    return market_forecaster_service.forecast(
        commodity=req.commodity,
        observations=[o.model_dump() for o in req.observations],
        forecast_days=req.forecast_days)


@app.get("/api/v1/models/evaluation")
def get_model_evaluation_metrics():
    """Model metadata exactly as recorded at training time (app/models/*_meta.json)."""
    models_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models')
    registry = {}
    for filename in sorted(os.listdir(models_dir)):
        if filename.endswith('_meta.json'):
            with open(os.path.join(models_dir, filename), 'r') as f:
                meta = json.load(f)
            meta.pop('crop_residuals', None)
            registry[filename.replace('_meta.json', '')] = meta
    return {'status': 'success', 'models_status': models_status(), 'models_count': len(registry), 'registry': registry}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.environ.get("PORT", 8000)), reload=False)
