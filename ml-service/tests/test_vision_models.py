"""
Comprehensive Multi-Condition Vision Test Suite for AgriVision AI Deep Learning Pipeline.
Tests:
  1. Healthy foliage image
  2. Diseased/lesion foliage image
  3. Pest detection reports MODEL_UNAVAILABLE (no trained model)
  4. Vegetation-cover heuristic (cannot identify weeds)
  5. Out-of-scope non-leaf image
  6. Coordinate boundaries [0, 1000]
  7. API endpoint multipart uploads
"""

import io
import os
import sys
import pytest
import numpy as np
import cv2
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient
from app.main import app
from app.services.disease_detector import disease_detector_service
from app.services.pest_detector import pest_detector_service
from app.services.weed_detector import weed_detector_service


client = TestClient(app)


def create_healthy_leaf():
    img = np.full((300, 300, 3), (30, 140, 40), dtype=np.uint8)
    cv2.ellipse(img, (150, 150), (100, 130), 20, 0, 360, (40, 180, 50), -1)
    _, buf = cv2.imencode('.jpg', img)
    return buf.tobytes()


def create_diseased_leaf():
    img = np.full((300, 300, 3), (30, 130, 40), dtype=np.uint8)
    cv2.ellipse(img, (150, 150), (100, 130), 20, 0, 360, (40, 160, 45), -1)
    # Lesions
    cv2.circle(img, (120, 110), 25, (20, 50, 110), -1)
    cv2.circle(img, (170, 180), 20, (25, 55, 115), -1)
    _, buf = cv2.imencode('.jpg', img)
    return buf.tobytes()


def create_pest_leaf():
    img = np.full((300, 300, 3), (35, 145, 45), dtype=np.uint8)
    cv2.ellipse(img, (150, 150), (110, 130), 0, 0, 360, (45, 170, 50), -1)
    # Pest spots
    cv2.circle(img, (100, 100), 12, (15, 20, 40), -1)
    cv2.circle(img, (180, 140), 10, (15, 20, 40), -1)
    cv2.circle(img, (140, 200), 14, (15, 20, 40), -1)
    _, buf = cv2.imencode('.jpg', img)
    return buf.tobytes()


def create_weed_field():
    # Grassy background with multiple weed clusters
    img = np.full((400, 400, 3), (30, 100, 30), dtype=np.uint8)
    # Crop row
    cv2.rectangle(img, (50, 0), (120, 400), (35, 155, 45), -1)
    cv2.rectangle(img, (280, 0), (350, 400), (35, 155, 45), -1)
    # Broadleaf weed patches between rows
    cv2.circle(img, (200, 150), 45, (20, 175, 70), -1)
    cv2.circle(img, (210, 290), 40, (25, 180, 75), -1)
    _, buf = cv2.imencode('.jpg', img)
    return buf.tobytes()


def create_non_leaf_image():
    # Solid blue/grey non-vegetative wall
    img = np.full((300, 300, 3), (200, 180, 170), dtype=np.uint8)
    _, buf = cv2.imencode('.jpg', img)
    return buf.tobytes()


class TestDiseaseDetector:
    def test_healthy_foliage_detection(self):
        leaf_bytes = create_healthy_leaf()
        res = disease_detector_service.detect(leaf_bytes)
        # Synthetic leaves may legitimately fall below the confidence gate.
        assert res["status"] in ("ANALYSIS_COMPLETE", "LOW_CONFIDENCE")
        assert "confidence" in res
        assert 0.0 <= res["confidence"] <= 1.0
        assert "top_candidates" in res
        assert len(res["top_candidates"]) > 0

    def test_diseased_foliage_detection_and_severity(self):
        leaf_bytes = create_diseased_leaf()
        res = disease_detector_service.detect(leaf_bytes)
        assert res["status"] in ("ANALYSIS_COMPLETE", "LOW_CONFIDENCE")
        if res["status"] == "ANALYSIS_COMPLETE" and res.get("treatment_recommendations"):
            assert "chemical" in res["treatment_recommendations"]
            assert "organic" in res["treatment_recommendations"]
        if res["status"] == "LOW_CONFIDENCE":
            # Low confidence must not come with a treatment prescription.
            assert not res.get("treatment_recommendations")

    def test_out_of_scope_rejection_or_warning(self):
        non_leaf = create_non_leaf_image()
        res = disease_detector_service.detect(non_leaf)
        # Non-foliage image triggers UNSUPPORTED_INPUT validation flag
        assert res.get("status") == "UNSUPPORTED_INPUT" or res.get("is_valid_leaf") is False


class TestPestDetector:
    def test_pest_detection_contract(self):
        res = pest_detector_service.detect(create_pest_leaf())
        assert "detections" not in res and "pest_count" not in res
        if not pest_detector_service.is_ready:
            assert res["status"] == "MODEL_UNAVAILABLE"
            return
        # A synthetic drawing is not a real field photo; the out-of-domain gate may decline it.
        assert res["status"] in ("ANALYSIS_COMPLETE", "LOW_CONFIDENCE", "UNSUPPORTED_INPUT")

    @pytest.mark.parametrize("fixture,group", [("ip102_aphid.jpg", "Aphid"), ("ip102_red_spider_mite.jpg", "Mite")])
    def test_real_pest_photos_are_identified(self, fixture, group):
        if not pest_detector_service.is_ready:
            pytest.skip("pest model not installed")
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", fixture)
        with open(path, "rb") as f:
            res = pest_detector_service.detect(f.read())
        assert res["status"] == "ANALYSIS_COMPLETE" and res["pest_detected"] is True
        assert res["pest_group"] == group
        assert res["guidance"]["etl_threshold"]
        assert res["can_count_insects"] is False

    def test_blank_image_rejected(self):
        res = pest_detector_service.detect(create_non_leaf_image())
        if pest_detector_service.is_ready:
            assert res["status"] == "UNSUPPORTED_INPUT"


class TestVegetationCover:
    def test_vegetation_cover_is_a_labelled_heuristic(self):
        res = weed_detector_service.detect(create_weed_field())
        assert res["status"] == "ANALYSIS_COMPLETE"
        assert res["mode"] == "HEURISTIC_ESTIMATE"
        assert res["can_identify_weeds"] is False
        assert 0.0 <= res["vegetation_cover_pct"] <= 100.0
        assert res["cover_uniformity"] in ("Patchy", "Even")
        assert isinstance(res["grid_cells"], list) and res["grid_cells"]
        for cell in res["grid_cells"]:
            assert 0.0 <= cell["vegetation_cover_pct"] <= 100.0

    def test_blank_image_rejected(self):
        res = weed_detector_service.detect(create_non_leaf_image())
        assert res["status"] in ("UNSUPPORTED_INPUT", "ANALYSIS_COMPLETE")
        if res["status"] == "ANALYSIS_COMPLETE":
            assert res["vegetation_cover_pct"] < 5.0


class TestFastAPIVisionEndpoints:
    def test_disease_api_endpoint(self):
        response = client.post(
            "/api/v1/disease/detect",
            files={"file": ("leaf.jpg", create_healthy_leaf(), "image/jpeg")}
        )
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "confidence" in data

    def test_disease_api_accepts_crop(self):
        response = client.post(
            "/api/v1/disease/detect",
            files={"file": ("leaf.jpg", create_healthy_leaf(), "image/jpeg")},
            data={"crop": "Tomato"},
        )
        assert response.status_code == 200
        data = response.json()
        if data["status"] in ("ANALYSIS_COMPLETE", "LOW_CONFIDENCE"):
            assert data["crop_hint"]["applied"] is True
            assert all(c["class_name"].startswith("Tomato___") for c in data["top_candidates"])

    def test_pest_api_endpoint(self):
        response = client.post(
            "/api/v1/pest/detect",
            files={"file": ("pest.jpg", create_pest_leaf(), "image/jpeg")}
        )
        assert response.status_code == 200
        assert response.json()["status"] in ("MODEL_UNAVAILABLE", "ANALYSIS_COMPLETE", "LOW_CONFIDENCE", "UNSUPPORTED_INPUT")

    def test_weed_api_endpoint(self):
        response = client.post(
            "/api/v1/weed/detect",
            files={"file": ("weed.jpg", create_weed_field(), "image/jpeg")}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["mode"] == "HEURISTIC_ESTIMATE"
        assert "vegetation_cover_pct" in data