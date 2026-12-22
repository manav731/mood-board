# Runs Mood Board on a Windows laptop: API on :8000, website on :5173.
#   Right-click > Run with PowerShell, or:
#   powershell -ExecutionPolicy Bypass -File .\run-local.ps1
# First run: installs everything and asks for the settings it needs.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

function Stop-WithMessage($text) { Write-Host "`n$text" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { Stop-WithMessage "$step failed. Read the message above." } }

# 1. Tools
$python = $null
foreach ($c in @("python", "$env:USERPROFILE\anaconda3\python.exe")) {
    try {
        & $c -c "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)" 2>$null
        if ($LASTEXITCODE -eq 0) { $python = $c; break }
    } catch { }
}
if (-not $python) { Stop-WithMessage "Python 3.11 or newer is needed: https://www.python.org/downloads/" }
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { Stop-WithMessage "Node.js is needed: https://nodejs.org (LTS), then open a new window and run this again." }

# 2. Backend packages, in their own virtual environment
$venvPython = Join-Path $backend ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Creating the Python environment..."
    & $python -m venv (Join-Path $backend ".venv"); Assert-Ok "Creating the environment"
}
& $venvPython -m pip install -q --disable-pip-version-check -r (Join-Path $backend "requirements.txt") pytest; Assert-Ok "Installing Python packages"

# 3. Settings (backend\.env is git-ignored)
$envFile = Join-Path $backend ".env"
if (-not (Test-Path $envFile)) {
    Write-Host "`nPaste the full DATABASE_URL (postgresql://...). Local Postgres and Supabase both work."
    $db = (Read-Host "DATABASE_URL").Trim()
    if (-not $db.StartsWith("postgres")) { Stop-WithMessage "That doesn't look like a postgresql:// address. Run this again." }
    $groq = (Read-Host "GROQ_API_KEY (Enter to skip AI wall text)").Trim()
    $secret = & $venvPython -c "import secrets; print(secrets.token_urlsafe(48))"
    $lines = @(
        "DATABASE_URL=$db", "JWT_SECRET=$secret", "CORS_ORIGINS=http://localhost:5173",
        "GROQ_API_KEY=$groq", "GROQ_MODEL=openai/gpt-oss-120b",
        "AIC_USER_AGENT=mood-board-assessment (github.com/manav731/mood-board)"
    )
    [IO.File]::WriteAllLines($envFile, $lines)   # UTF-8 without a BOM
}

# 4. Tables
Push-Location $backend
& $venvPython -m app.migrate
if ($LASTEXITCODE -ne 0) { Pop-Location; Stop-WithMessage "Couldn't reach the database. Check DATABASE_URL in backend\.env (or delete that file to be asked again)." }
Pop-Location

# 5. Frontend packages
if (-not (Test-Path (Join-Path $frontend ".env.local"))) { Copy-Item (Join-Path $frontend ".env.example") (Join-Path $frontend ".env.local") }
if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Push-Location $frontend; & npm.cmd install --no-fund --no-audit; $code = $LASTEXITCODE; Pop-Location
    if ($code -ne 0) { Stop-WithMessage "npm install failed. Read the message above." }
}

# 6. Start both, each in its own window. Both reload when you save a file.
Start-Process powershell -WorkingDirectory $backend -ArgumentList "-NoExit", "-Command", "& '.\.venv\Scripts\python.exe' -m uvicorn app.main:app --reload --port 8000"
Start-Process powershell -WorkingDirectory $frontend -ArgumentList "-NoExit", "-Command", "npm.cmd run dev -- --port 5173 --strictPort"
Start-Sleep -Seconds 6
Start-Process "http://localhost:5173"
Write-Host "`nWebsite: http://localhost:5173   API docs: http://localhost:8000/docs"
Write-Host "Close the two new windows to stop."
