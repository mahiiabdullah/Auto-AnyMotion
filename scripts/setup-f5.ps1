# Optional: the most natural Bangladeshi accent. IndicF5_Bangladeshi (MIT; IndicF5 by AI4Bharat, trained further on
# Bangladeshi speech) reads the BanglaBox voice bank (20 actors) and your own voices (scripts\myvoice.py). It copies a
# speaker's rhythm and accent, and the app writes every word's final vowel out so it says মিছিল, not মিছিলো.
# Needs the actor voice bank first (scripts\setup-banglabox.ps1). Own environment (.venv-f5); downloads about 6 GB.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File scripts\setup-f5.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path models\voicebank\voices.json)) {
    Write-Host 'Install the actor voices first: scripts\setup-banglabox.ps1' -ForegroundColor Red; exit 1
}
$python = $null
if (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3.11 --version *> $null
    if ($LASTEXITCODE -eq 0) { $python = @('py', '-3.11') }
}
if (-not $python -and (Test-Path .venv\pyvenv.cfg)) {
    $home311 = (Get-Content .venv\pyvenv.cfg | Where-Object { $_ -match '^home\s*=' }) -replace '^home\s*=\s*', ''
    if ($home311 -and (Test-Path (Join-Path $home311 'python.exe'))) { $python = @((Join-Path $home311 'python.exe')) }
}
if (-not $python) { Write-Host 'Python 3.11 not found (winget install Python.Python.3.11).' -ForegroundColor Red; exit 1 }

if (-not (Test-Path .venv-f5)) {
    Write-Host '== Creating .venv-f5' -ForegroundColor Cyan
    if ($python.Count -gt 1) { & $python[0] $python[1] -m venv .venv-f5 } else { & $python[0] -m venv .venv-f5 }
    if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv-f5' }
}
$py = '.\.venv-f5\Scripts\python'
Write-Host '== Installing the F5 voice engine' -ForegroundColor Cyan
& $py -m pip install --upgrade pip
& $py -m pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
& $py -m pip install f5-tts==1.2.0 torch==2.6.0 torchaudio==2.6.0 faster-whisper bnnumerizer bnunicodenormalizer pyloudnorm
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }

Write-Host '== Downloading the model (about 5.4 GB), the vocoder and the number reader' -ForegroundColor Cyan
& $py -c "from huggingface_hub import snapshot_download as d; d('actorcritic/IndicF5_Bangladeshi'); d('charactr/vocos-mel-24khz'); d('Banglabox/chatterbox-bangla-tts', allow_patterns=['inference/bn_norm.py']); print('Model ready')"
if ($LASTEXITCODE -ne 0) { throw 'Model download failed' }

if (Test-Path .venv\Scripts\python.exe) {
    Write-Host '== Bengali speech checker (re-voices sentences that come out wrong)' -ForegroundColor Cyan
    .\.venv\Scripts\python -c "import sys; sys.path.insert(0, 'python'); import voice_worker; print(voice_worker.bangla_asr())"
}

Write-Host ''
Write-Host 'Done. Pick a "Bangladeshi accent (F5)" voice, or one of My voices. About 15 seconds of work per second of speech.' -ForegroundColor Green
