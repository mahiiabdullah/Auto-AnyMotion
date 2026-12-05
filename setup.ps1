# One-time setup: installs everything, then creates the "Animation Studio" shortcuts.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File setup.ps1
# Needs: Node 24+ and Python 3.11. Optional: MiKTeX (Manim math clips), Ollama (local AI).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-Step($description, [scriptblock]$step) {
    Write-Host "== $description" -ForegroundColor Cyan
    & $step
    if ($LASTEXITCODE -ne 0) { throw "$description failed" }
}

function Stop-Setup($message) {
    Write-Host $message -ForegroundColor Red
    exit 1
}

# --- Prerequisites ---------------------------------------------------------
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-Setup 'Node.js is missing. Install it with:  winget install OpenJS.NodeJS.LTS   then open a new terminal.'
}
$nodeMajor = [int]((node --version).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 24) { Stop-Setup "Node $nodeMajor found; version 24 or newer is needed (winget install OpenJS.NodeJS.LTS)." }

$python = $null
if (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3.11 --version *> $null
    if ($LASTEXITCODE -eq 0) { $python = @('py', '-3.11') }
}
if (-not $python -and (Get-Command python -ErrorAction SilentlyContinue)) {
    if ((python --version 2>&1) -match '3\.11\.') { $python = @('python') }
}
if (-not (Test-Path .venv) -and -not $python) {
    Stop-Setup 'Python 3.11 is missing. Install it with:  winget install Python.Python.3.11   then open a new terminal.'
}
if (-not (Get-Command latex -ErrorAction SilentlyContinue)) {
    Write-Host 'Note: MiKTeX not found. Everything works except Manim math clips in hand-coded videos (winget install MiKTeX.MiKTeX).' -ForegroundColor Yellow
}
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
    Write-Host 'Note: Ollama not found. The local AI helper is off until you install it (winget install Ollama.Ollama); Gemini still works.' -ForegroundColor Yellow
}

# --- Install ---------------------------------------------------------------
Invoke-Step 'Node packages' { npm ci }
Invoke-Step 'Desktop runtime' { node node_modules/electron/install.js }
Invoke-Step 'Rendering browser' { npx remotion browser ensure }
if (-not (Test-Path .venv)) {
    Invoke-Step 'Python environment' { & $python[0] $python[1..9] -m venv .venv }
}
Invoke-Step 'Python packages (large download the first time)' { .\.venv\Scripts\python -m pip install -r requirements.txt }
Invoke-Step 'Built-in music' { .\.venv\Scripts\python scripts\music.py }
Invoke-Step 'Story sounds' { .\.venv\Scripts\python scripts\sfx.py }
Invoke-Step 'App icon' { .\.venv\Scripts\python scripts\make_icon.py }
Invoke-Step 'Shortcuts' { powershell -ExecutionPolicy Bypass -File scripts\shortcut.ps1 }

Write-Host ''
Write-Host 'Ready. Open "Animation Studio" from the Desktop or the Start menu (or run: npm run app).' -ForegroundColor Green
Write-Host 'The first voice job downloads the voice model (about 350 MB) once.'
