@echo off
echo ========================================
echo Starting Gemini Live Backend Server
echo ========================================
echo.

cd /d "%~dp0backend"

if not exist "venv\" (
    echo [ERROR] Virtual environment not found!
    echo Please run setup first. See SETUP.md
    pause
    exit /b 1
)

if not exist ".env" (
    echo [ERROR] .env file not found!
    echo Please create backend\.env with your GOOGLE_API_KEY
    echo See SETUP.md for instructions
    pause
    exit /b 1
)

echo Activating virtual environment...
call venv\Scripts\activate.bat

echo Starting FastAPI server...
echo Server will run at http://localhost:8000
echo.
uvicorn main:app --reload
