"""
Comprehensive Multi-Condition Vision Test Suite for AgriVision AI Deep Learning Pipeline.
Tests:
  1. Healthy foliage image
  2. Diseased/lesion foliage image
  3. Pest-infested foliage image
  4. Weed canopy image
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
        assert res["status"] == "ANALYSIS_COMPLETE"
        assert res["is_valid_leaf"] is True
        assert "confidence" in res
        assert 0.0 <= res["confidence"] <= 1.0
        assert "top_candidates" in res
        assert len(res["top_candidates"]) > 0
        assert "affected_area_pct" in res
        assert res["affected_area_pct"] >= 0.0

    def test_diseased_foliage_detection_and_severity(self):
        leaf_bytes = create_diseased_leaf()
        res = disease_detector_service.detect(leaf_bytes)
        assert res["status"] == "ANALYSIS_COMPLETE"
        assert res["is_valid_leaf"] is True
        assert res["affected_area_pct"] >= 0.0
        assert "treatment_recommendations" in res
        assert "chemical" in res["treatment_recommendations"]
        assert "cultural" in res["treatment_recommendations"]

    def test_out_of_scope_rejection_or_warning(self):
        non_leaf = create_non_leaf_image()
        res = disease_detector_service.detect(non_leaf)
        # Non-foliage image triggers UNSUPPORTED_INPUT validation flag
        assert res.get("status") == "UNSUPPORTED_INPUT" or res.get("is_valid_leaf") is False


class TestPestDetector:
    def test_pest_detection_and_coordinate_space(self):
        pest_bytes = create_pest_leaf()
        res = pest_detector_service.detect(pest_bytes)
        assert res["status"] == "ANALYSIS_COMPLETE"
        assert "detections" in res
        assert "severity" in res
        assert "etl_status" in res

        for det in res["detections"]:
            assert "box_2d" in det
            box = det["box_2d"]
            assert len(box) == 4
            ymin, xmin, ymax, xmax = box
            # Coordinates must be normalized between 0 and 1000
            assert 0 <= ymin <= 1000
            assert 0 <= xmin <= 1000
            assert 0 <= ymax <= 1000
            assert 0 <= xmax <= 1000
            assert ymin <= ymax
            assert xmin <= xmax

    def test_clean_leaf_threat_assessment(self):
        clean_bytes = create_healthy_leaf()
        res = pest_detector_service.detect(clean_bytes)
        assert res["status"] == "ANALYSIS_COMPLETE"
        assert res["severity"] in ["Healthy / Trace", "None", "Low", "Moderate"]


class TestWeedDetector:
    def test_weed_segmentation_and_herbicide_advisory(self):
        weed_bytes = create_weed_field()
        res = weed_detector_service.detect(weed_bytes)
        assert res["status"] == "ANALYSIS_COMPLETE"
        assert "weed_coverage_pct" in res
        assert 0.0 <= res["weed_coverage_pct"] <= 100.0
        assert "density_level" in res
        assert res["density_level"] in ["Trace / Low", "Low", "Moderate", "High", "Critical", "LOW", "MODERATE", "HIGH", "CRITICAL"]
        assert "herbicide_prescription" in res
        assert "selective_herbicide" in res["herbicide_prescription"]

        for det in res.get("detected_weeds", []):
            box = det["box_2d"]
            assert len(box) == 4
            assert all(0 <= c <= 1000 for c in box)


class TestFastAPIVisionEndpoints:
    def test_disease_api_endpoint(self):
        img_bytes = create_healthy_leaf()
        response = client.post(
            "/api/v1/disease/detect",
            files={"file": ("leaf.jpg", img_bytes, "image/jpeg")}
        )
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "confidence" in data

    def test_pest_api_endpoint(self):
        img_bytes = create_pest_leaf()
        response = client.post(
            "/api/v1/pest/detect",
            files={"file": ("pest.jpg", img_bytes, "image/jpeg")}
        )
        assert response.status_code == 200
        data = response.json()
        assert "detections" in data
        assert "severity" in data

    def test_weed_api_endpoint(self):
        img_bytes = create_weed_field()
        response = client.post(
            "/api/v1/weed/detect",
            files={"file": ("weed.jpg", img_bytes, "image/jpeg")}
        )
        assert response.status_code == 200
        data = response.json()
        assert "weed_coverage_pct" in data
        assert "density_level" in data
