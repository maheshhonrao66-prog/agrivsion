# AgriVision AI - Production Python FastAPI ML Service
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for OpenMP and ONNX/XGBoost
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Copy dependency specifications
COPY requirements.txt .

# Install Python ML dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code, datasets, and pretrained models
COPY app/ ./app/

# Environment variables
ENV PYTHONUNBUFFERED=1
ENV PORT=8000

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
