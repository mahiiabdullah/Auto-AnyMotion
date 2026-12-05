# Optional: Bangladeshi actor voices that act emotions. BanglaBox Chatterbox (MIT) copies a voice from a short clip;
# the clips come from SUBESCO (CC BY 4.0): 20 Bangladeshi actors, 10 men and 10 women, each in 7 emotions.
# Installs into its own environment (.venv-chatterbox). Downloads about 5 GB the first time. No token needed.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File scripts\setup-banglabox.ps1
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

if (-not (Test-Path .venv-chatterbox)) {
    Write-Host '== Creating .venv-chatterbox' -ForegroundColor Cyan
    if ($python.Count -gt 1) { & $python[0] $python[1] -m venv .venv-chatterbox } else { & $python[0] -m venv .venv-chatterbox }
    if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv-chatterbox' }
}
$py = '.\.venv-chatterbox\Scripts\python'
Write-Host '== Installing the BanglaBox voice engine' -ForegroundColor Cyan
& $py -m pip install --upgrade pip
# The versions the model's authors tested (inference/requirements.txt), plus the take checker and the voice bank reader.
& $py -m pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
& $py -m pip install accelerate==1.14.0 conformer==0.3.2 diffusers==0.29.0 einops==0.8.2 librosa==0.11.0 numpy==2.1.2 omegaconf==2.3.1 `
    peft==0.17.1 s3tokenizer==0.3.0 safetensors==0.5.3 soundfile==0.13.1 tokenizers==0.20.3 transformers==4.46.3 `
    bnnumerizer bnunicodenormalizer resemble-perth pyloudnorm faster-whisper pyarrow `
    demucs==4.1.0 torch==2.6.0 torchaudio==2.6.0  # demucs: separates a voice from music for scripts\myvoice.py
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }

Write-Host '== Downloading the model (about 3 GB)' -ForegroundColor Cyan
& $py -c "from huggingface_hub import snapshot_download as d; d('Banglabox/chatterbox-bangla-tts'); print('Model ready')"
if ($LASTEXITCODE -ne 0) { throw 'Model download failed' }

Write-Host '== Building the voice bank from SUBESCO (2.2 GB download)' -ForegroundColor Cyan
& $py scripts\voicebank.py
if ($LASTEXITCODE -ne 0) { throw 'Voice bank failed' }

if (Test-Path .venv\Scripts\python.exe) {
    Write-Host '== Bengali speech checker (re-voices sentences that come out wrong)' -ForegroundColor Cyan
    .\.venv\Scripts\python -c "import sys; sys.path.insert(0, 'python'); import voice_worker; print(voice_worker.bangla_asr())"
}

Write-Host ''
Write-Host 'Done. Pick a "Bangladeshi actor" voice in a Bengali video. About 10 seconds of work per second of speech.' -ForegroundColor Green
