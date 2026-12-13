$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$venvPython = Join-Path $root "ai_engine\venv\Scripts\python.exe"
$pyCmd = if (Test-Path $venvPython) { "`"$venvPython`"" } else { "python" }

Write-Host "Starting FastAPI AI + Qiskit Engine on port 8000..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\ai_engine'; & $pyCmd -m uvicorn main:app --host 127.0.0.1 --port 8000"

Start-Sleep -Seconds 2
Write-Host "Starting Node.js + Bit-MongoDB Gateway on port 4000..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\server'; npm start"

Start-Sleep -Seconds 2
Write-Host "Starting React.js Admin Dashboard on port 5173..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"

Write-Host "All services launched! Open http://localhost:5173" -ForegroundColor Green
