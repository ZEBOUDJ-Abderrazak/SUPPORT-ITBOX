# start.ps1 - Launch backend and frontend dev servers
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting IT/OT Ticketing Platform..." -ForegroundColor Cyan

# Start Backend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; Write-Host 'Backend starting...' -ForegroundColor Green; npm run dev"

# Start Frontend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; Write-Host 'Frontend starting...' -ForegroundColor Blue; npm run dev"

Write-Host "Both servers launched in separate windows." -ForegroundColor Cyan
Write-Host "  Backend  -> http://localhost:5000" -ForegroundColor Green
Write-Host "  Frontend -> http://localhost:5173" -ForegroundColor Blue
