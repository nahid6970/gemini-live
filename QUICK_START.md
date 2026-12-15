# 🚀 Quick Start Guide

## Easiest Way: Double-Click START.bat

**Just double-click `START.bat`** and the script will:
- ✅ Check if backend is running
- ✅ Check if frontend is running  
- ✅ Start only what's needed
- ✅ Wait for everything to be ready
- ✅ Open browser automatically

---

## What It Does:

### Smart Detection:
The script checks ports 8000 (backend) and 5173 (frontend):

**Scenario 1: Nothing is running**
```
⚠️  Backend not running
   Starting backend...
   ✅ Backend started!

⚠️  Frontend not running
   Starting frontend...
   ✅ Frontend started!

🌐 Opening browser...
✨ Gemini Live is ready!
```

**Scenario 2: Backend already running**
```
✅ Backend already running on port 8000

⚠️  Frontend not running
   Starting frontend...
   ✅ Frontend started!

🌐 Opening browser...
```

**Scenario 3: Everything already running**
```
✅ Backend already running on port 8000
✅ Frontend already running on port 5173

🌐 Opening browser...
✨ Gemini Live is ready!
```

---

## Alternative Methods:

### Method 1: Individual Batch Files
```bash
# Start backend only
start-backend.bat

# Start frontend only  
start-frontend.bat
```

### Method 2: PowerShell Script Directly
```powershell
.\start.ps1
```

### Method 3: Manual (for debugging)
```bash
# Terminal 1 - Backend
cd backend
python main.py

# Terminal 2 - Frontend
cd frontend
npm run dev
```

---

## Troubleshooting:

### Backend won't start
1. Check if Python is installed: `python --version`
2. Check if virtual environment exists: `backend\venv`
3. Check API key is set: `backend\.env`
4. Try manually: `cd backend && python main.py`

### Frontend won't start
1. Check if Node.js is installed: `node --version`
2. Check if dependencies installed: `frontend\node_modules`
3. Run `cd frontend && npm install` if needed
4. Try manually: `cd frontend && npm run dev`

### Port already in use
If you see "port already in use" errors:

**Backend (port 8000):**
```powershell
# Find what's using it
Get-NetTCPConnection -LocalPort 8000

# Kill the process
Stop-Process -Id <PID> -Force
```

**Frontend (port 5173):**
```powershell
# Find what's using it
Get-NetTCPConnection -LocalPort 5173

# Kill the process
Stop-Process -Id <PID> -Force
```

---

## Files Overview:

| File | Purpose |
|------|---------|
| `START.bat` | 👈 **Main startup file** - Double-click this! |
| `start.ps1` | PowerShell script with smart detection |
| `start-backend.bat` | Start backend only |
| `start-frontend.bat` | Start frontend only |

---

## First Time Setup:

If this is your first time, make sure you've completed setup:

1. **Install Python dependencies:**
   ```bash
   cd backend
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```

2. **Set up API key:**
   ```bash
   cd backend
   copy .env.example .env
   # Edit .env and add your GOOGLE_API_KEY
   ```

3. **Install Node.js dependencies:**
   ```bash
   cd frontend
   npm install
   ```

4. **Now run START.bat!**

---

## Tips:

💡 **Keep the terminal windows open** - Closing them will stop the servers

💡 **Press Ctrl+C** in a terminal to stop that specific server

💡 **Re-run START.bat** anytime - it's smart enough to not start duplicates

💡 **Check the status** - The script shows which services are running

---

## Need Help?

- Check [SETUP.md](SETUP.md) for detailed setup instructions
- Check [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for common issues
- Check [README.md](README.md) for project overview

---

**Happy coding! 🎉**
