# nuko-build: run the Flask backend for local dev on Windows (port 3001).
#
# Reads .env.dev (bash `export KEY=value` syntax), translates it to PowerShell
# environment variables, then starts Flask with the fork's .venv.
#
# Usage:   pnpm dev:server          (from repo root)
#   or:    powershell -File scripts/dev-server.ps1
#
# Pair with `pnpm dev` (SPA on :3000) or just run `pnpm dev:all` for both.

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

$venvPy = Join-Path $repo '.venv\Scripts\python.exe'
if (-not (Test-Path $venvPy)) {
    Write-Error @"
.venv not found at $venvPy
Set it up first (see docs/nuko-dev-setup.md):
    python -m venv .venv
    .\.venv\Scripts\Activate.ps1
    (Get-Content app\server\requirements.txt) -notmatch 'python-ldap' | Set-Content .venv-requirements.txt
    pip install -r .venv-requirements.txt
    pip install --no-deps -e app\server
"@
}

# --- parse .env.dev -----------------------------------------------------------
$envFile = Join-Path $repo '.env.dev'
if (-not (Test-Path $envFile)) { Write-Error ".env.dev not found at $envFile" }

foreach ($line in Get-Content $envFile) {
    $t = $line.Trim()
    if ($t -eq '' -or $t.StartsWith('#')) { continue }
    $t = $t -replace '^\s*export\s+', ''
    $eq = $t.IndexOf('=')
    if ($eq -lt 1) { continue }

    $key = $t.Substring(0, $eq).Trim()
    $val = $t.Substring($eq + 1).Trim()

    # strip surrounding quotes
    if (($val.StartsWith('"') -and $val.EndsWith('"')) -or
        ($val.StartsWith("'") -and $val.EndsWith("'"))) {
        $val = $val.Substring(1, $val.Length - 2)
    }

    # bash `$(pwd)` -> repo path (only appears in the *_DIRECTORY path vars)
    if ($val -match '\$\(pwd\)') {
        $val = $val -replace '\$\(pwd\)', ($repo -replace '\\', '/')
        $val = $val -replace '/', '\'
        $val = $val.TrimEnd('\')
    }

    Set-Item -Path "Env:$key" -Value $val
}

# --- overrides that make sense for Windows dev -------------------------------
$env:FLASK_APP       = 'app/server/fireshare:create_app()'
$env:FLASK_DEBUG     = '1'
$env:ENVIRONMENT     = 'dev'
# transcoding needs the NVENC ffmpeg from the Docker image; off for local dev
$env:ENABLE_TRANSCODING = 'false'

# --- ensure dev dirs exist --------------------------------------------------
foreach ($d in @($env:DATA_DIRECTORY, $env:VIDEO_DIRECTORY,
                 $env:IMAGE_DIRECTORY, $env:PROCESSED_DIRECTORY)) {
    if ($d -and -not (Test-Path $d)) { New-Item -ItemType Directory -Force -Path $d | Out-Null }
}

Write-Host "nuko-build dev backend" -ForegroundColor Cyan
Write-Host "  DATA_DIRECTORY   = $env:DATA_DIRECTORY"
Write-Host "  VIDEO_DIRECTORY  = $env:VIDEO_DIRECTORY"
Write-Host "  http://127.0.0.1:3001" -ForegroundColor Green
Write-Host ""

& $venvPy -m flask db upgrade
& $venvPy -m flask run --host=127.0.0.1 --port=3001
