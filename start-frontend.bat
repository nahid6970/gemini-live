@echo off
echo ========================================
echo Starting Gemini Live Frontend
echo ========================================
echo.

cd /d "%~dp0frontend"

if not exist "node_modules\" (
    echo [ERROR] node_modules not found!
    echo Please run: npm install
    echo See SETUP.md for instructions
    pause
    exit /b 1
)

echo Starting Vite development server...
echo Frontend will run at http://localhost:5173
echo.
npm run dev
