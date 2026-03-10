@echo off
echo ========================================
echo  CBRE IP - Local Development Servers
echo ========================================
echo.
echo Starting Backend API on port 8080...
start "CBRE-API" cmd /k "cd /d %~dp0 && node server/server.js"
echo.
echo Starting Frontend Vite on port 3000...
timeout /t 2 /nobreak >nul
start "CBRE-Frontend" cmd /k "cd /d %~dp0 && npx vite --port 3000 --host 0.0.0.0"
echo.
echo ========================================
echo  Both servers starting...
echo  API:      http://localhost:8080
echo  Frontend: http://localhost:3000
echo ========================================
echo.
echo Waiting 5 seconds then opening browser...
timeout /t 5 /nobreak >nul
start http://localhost:3000
