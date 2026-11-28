# Optional: Bengali and Hindi voices: Indic Parler-TTS (Apache 2.0) and a Bangladeshi Bengali VITS voice (Apache 2.0).
# Installs into their own environments (.venv-indic, .venv-bangla) so they can never break the English voices.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File scripts\setup-indic.ps1
# Afterwards: accept the model's terms at https://huggingface.co/ai4bharat/indic-parler-tts
# and paste a Hugging Face "Read" token in the app's Settings. The model (about 3.7 GB) downloads on first use.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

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

if (-not (Test-Path .venv-indic)) {
    Write-Host '== Creating .venv-indic' -ForegroundColor Cyan
    if ($python.Count -gt 1) { & $python[0] $python[1] -m venv .venv-indic } else { & $python[0] -m venv .venv-indic }
    if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv-indic' }
}
Write-Host '== Installing Indic Parler-TTS (large download the first time)' -ForegroundColor Cyan
.\.venv-indic\Scripts\python -m pip install --upgrade pip
.\.venv-indic\Scripts\python -m pip install torch==2.15.0 soundfile pyloudnorm "git+https://github.com/huggingface/parler-tts.git"
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
.\.venv-indic\Scripts\python -c "import parler_tts; print('Indic Parler-TTS installed')"

# Bangladeshi Bengali voice (EMTIAZZ/bangladeshi-bangla-tts-vits, Apache 2.0, no token needed).
# Coqui TTS needs torch 2.8 (newer versions need extra FFmpeg libraries on Windows), so it gets its own environment too.
if (-not (Test-Path .venv-bangla)) {
    Write-Host '== Creating .venv-bangla' -ForegroundColor Cyan
    if ($python.Count -gt 1) { & $python[0] $python[1] -m venv .venv-bangla } else { & $python[0] -m venv .venv-bangla }
    if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv-bangla' }
}
Write-Host '== Installing the Bangladeshi Bengali voice' -ForegroundColor Cyan
.\.venv-bangla\Scripts\python -m pip install --upgrade pip
.\.venv-bangla\Scripts\python -m pip install torch==2.8.0 torchaudio==2.8.0 coqui-tts six soundfile pyloudnorm "bangla>=0.0.2" bnnumerizer bnunicodenormalizer "piper-tts>=1.5"
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
.\.venv-bangla\Scripts\python -c "from huggingface_hub import hf_hub_download as d; d('EMTIAZZ/bangladeshi-bangla-tts-vits', 'pytorch_model.pth'); d('EMTIAZZ/bangladeshi-bangla-tts-vits', 'config.json'); print('Bangladeshi voice ready')"
.\.venv-bangla\Scripts\python -c "from huggingface_hub import hf_hub_download as d; p='bn/bn_BD/google/medium/bn_BD-google-medium'; d('rhasspy/piper-voices', p + '.onnx'); d('rhasspy/piper-voices', p + '.onnx.json'); print('Piper Bangladeshi speakers ready')"

Write-Host ''
Write-Host 'Done. Next: accept the terms at https://huggingface.co/ai4bharat/indic-parler-tts' -ForegroundColor Green
Write-Host 'and paste a Hugging Face Read token in Animation Studio > Settings > Bengali & Hindi voices.' -ForegroundColor Green
