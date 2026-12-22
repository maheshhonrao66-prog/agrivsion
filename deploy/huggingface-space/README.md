---
title: AgriVision ML
emoji: 🌱
colorFrom: green
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

# AgriVision AI - ML service

FastAPI service with the crop, yield, disease and pest models used by the
AgriVision backend. It is called by the backend only; every `/api/*` request
needs the `X-Service-Token` header (set the `ML_SERVICE_TOKEN` secret in this
Space's settings to the same value as on the backend).

Health check: `/health`.
