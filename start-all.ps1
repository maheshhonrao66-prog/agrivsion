# AgriVision AI - PowerShell Startup Script
Write-Host "==============================================================" -ForegroundColor Green
Write-Host "       Starting AgriVision AI Full Agricultural Suite         " -ForegroundColor Green
Write-Host "==============================================================" -ForegroundColor Green

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# 1. Start FastAPI ML Service
Write-Host "[1/3] Starting Python FastAPI ML Service on port 8000..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `"$rootDir\ml-service`"; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

Start-Sleep -Seconds 3

# 2. Start Node.js Express Backend
Write-Host "[2/3] Starting Node.js Backend API on port 5000..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `"$rootDir\backend`"; node src/server.js"

Start-Sleep -Seconds 3

# 3. Start React + Vite Frontend
Write-Host "[3/3] Starting Vite React Frontend on port 5173..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `"$rootDir\frontend`"; npm run dev"

Write-Host ""
Write-Host "==============================================================" -ForegroundColor Green
Write-Host " AgriVision AI Platform is active:" -ForegroundColor Green
Write-Host "   - Frontend UI:  http://localhost:5173" -ForegroundColor Yellow
Write-Host "   - Backend API:  http://localhost:5000 (Swagger: /api-docs)" -ForegroundColor Yellow
Write-Host "   - ML Service:   http://localhost:8000 (Swagger: /docs)" -ForegroundColor Yellow
Write-Host "==============================================================" -ForegroundColor Green
