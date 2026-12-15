# Gemini Live - Smart Startup Script
# Checks what's running and starts only what's needed

Write-Host "🚀 Gemini Live Startup" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host ""

# Function to check if a process is running on a specific port
function Test-PortInUse {
    param([int]$Port)
    try {
        $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        return $null -ne $connections
    } catch {
        return $false
    }
}

# Function to check if npm dev server is running
function Test-NpmDevRunning {
    $viteProcesses = Get-Process -Name "node" -ErrorAction SilentlyContinue | Where-Object {
        $_.CommandLine -like "*vite*" -or $_.MainWindowTitle -like "*vite*"
    }
    return $null -ne $viteProcesses
}

# Check Backend (port 8000)
$backendRunning = Test-PortInUse -Port 8000

if ($backendRunning) {
    Write-Host "✅ Backend already running on port 8000" -ForegroundColor Green
} else {
    Write-Host "⚠️  Backend not running" -ForegroundColor Yellow
    Write-Host "   Starting backend..." -ForegroundColor Cyan
    
    # Start backend in new window
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; .\start-backend.bat"
    
    Write-Host "   Waiting for backend to start..." -ForegroundColor DarkGray
    $attempts = 0
    do {
        Start-Sleep -Seconds 1
        $backendRunning = Test-PortInUse -Port 8000
        $attempts++
        Write-Host "   ." -NoNewline -ForegroundColor DarkGray
    } while (-not $backendRunning -and $attempts -lt 10)
    
    Write-Host ""
    
    if ($backendRunning) {
        Write-Host "   ✅ Backend started successfully!" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  Backend may still be starting (check the other window)" -ForegroundColor Yellow
    }
}

Write-Host ""

# Check Frontend (port 5173)
$frontendRunning = Test-PortInUse -Port 5173

if ($frontendRunning) {
    Write-Host "✅ Frontend already running on port 5173" -ForegroundColor Green
} else {
    Write-Host "⚠️  Frontend not running" -ForegroundColor Yellow
    Write-Host "   Starting frontend..." -ForegroundColor Cyan
    
    # Start frontend in new window
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot'; .\start-frontend.bat"
    
    Write-Host "   Waiting for frontend to start..." -ForegroundColor DarkGray
    $attempts = 0
    do {
        Start-Sleep -Seconds 1
        $frontendRunning = Test-PortInUse -Port 5173
        $attempts++
        Write-Host "   ." -NoNewline -ForegroundColor DarkGray
    } while (-not $frontendRunning -and $attempts -lt 15)
    
    Write-Host ""
    
    if ($frontendRunning) {
        Write-Host "   ✅ Frontend started successfully!" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  Frontend may still be starting (check the other window)" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray

# Final status
$backendStatus = if (Test-PortInUse -Port 8000) { "🟢 Running" } else { "🔴 Not Running" }
$frontendStatus = if (Test-PortInUse -Port 5173) { "🟢 Running" } else { "🔴 Not Running" }

Write-Host ""
Write-Host "📊 Status:" -ForegroundColor Cyan
Write-Host "   Backend:  $backendStatus" -ForegroundColor White
Write-Host "   Frontend: $frontendStatus" -ForegroundColor White
Write-Host ""

# Open browser if both are running
if ((Test-PortInUse -Port 8000) -and (Test-PortInUse -Port 5173)) {
    Write-Host "🌐 Opening browser..." -ForegroundColor Cyan
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:5173"
    Write-Host ""
    Write-Host "✨ Gemini Live is ready!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Not all services started. Check the other windows for errors." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Press any key to close this window..." -ForegroundColor DarkGray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
