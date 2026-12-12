# Windows launcher: creates .venv on first run, installs requirements, starts the server.
# Usage: ./run.ps1 [-Port 8765] [-Python path\to\python.exe]
param([string]$Python = '', [int]$Port = 8765)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$venvPython = Join-Path $root '.venv/Scripts/python.exe'

if (-not $Python) {
    if (-not (Test-Path -LiteralPath $venvPython)) {
        $base = Get-Command python -ErrorAction SilentlyContinue
        if (-not $base) { throw 'Python 3.10+ not found on PATH. Install it from https://www.python.org/downloads/.' }
        Write-Host 'Creating .venv ...'
        & $base.Source -m venv (Join-Path $root '.venv')
        & $venvPython -m pip install --upgrade pip
        & $venvPython -m pip install -r (Join-Path $root 'requirements.txt')
    }
    $Python = $venvPython
}

& $Python -c 'import numpy, scipy, fastapi, uvicorn, numba'
if ($LASTEXITCODE -ne 0) { throw 'Missing dependencies. Run: <python> -m pip install -r requirements.txt' }
Write-Host "Sparse Lab: http://127.0.0.1:$Port"
Push-Location $root
try { & $Python -X utf8 -m sparse_lab --port $Port } finally { Pop-Location }
exit $LASTEXITCODE
