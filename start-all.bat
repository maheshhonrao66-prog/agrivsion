@echo off
title AgriVision AI - Local System Launcher
echo ==============================================================
echo        Starting AgriVision AI Full-Stack Platform
echo ==============================================================
echo.

cd /d "%~dp0"

echo [1/3] Starting Python FastAPI ML Microservice on port 8000...
start "AgriVision ML Microservice (Port 8000)" cmd /k "cd ml-service && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

timeout /t 3 /nobreak > nul

echo [2/3] Starting Node.js Backend API on port 5000...
start "AgriVision Backend API (Port 5000)" cmd /k "cd backend && node src/server.js"

timeout /t 3 /nobreak > nul

echo [3/3] Starting Vite React Frontend on port 5173...
start "AgriVision React Frontend (Port 5173)" cmd /k "cd frontend && npm run dev"

timeout /t 4 /nobreak > nul

echo.
echo Opening AgriVision Web Dashboard in your browser...
start http://localhost:5173

echo.
echo ==============================================================
echo   AgriVision AI is now running successfully on Localhost!
echo ==============================================================
echo   - Web UI (Vite Dev Server):  http://localhost:5173
echo   - Web UI (Node Production):  http://localhost:5000
echo   - Backend Swagger API Docs:  http://localhost:5000/api-docs
echo   - FastAPI ML Model Docs:     http://localhost:8000/docs
echo.
echo   Demo Login Credentials:
echo     Email:    farmer@agrivision.io
echo     Password: password123
echo ==============================================================
echo   Keep the 3 opened terminal windows running to keep the
echo   services active. To stop the application, simply close them.
echo ==============================================================
pause
