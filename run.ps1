param([string]$Python = '', [int]$Port = 8765)
$ErrorActionPreference = 'Stop'
$demoDirectory = $PSScriptRoot
$workspaceDirectory = Split-Path (Split-Path $demoDirectory -Parent) -Parent
if (-not $Python) {
    $demoCandidates = @(
        (Join-Path $demoDirectory '.venv/Scripts/python.exe'),
        (Join-Path (Split-Path $workspaceDirectory -Parent) 'vieneu-env/Scripts/python.exe'),
        (Join-Path $workspaceDirectory '.venv-smoke/Scripts/python.exe')
    )
    foreach ($demoCandidate in $demoCandidates) {
        if (Test-Path -LiteralPath $demoCandidate) {
            $Python = $demoCandidate
            break
        }
    }
}
if (-not $Python) {
    $demoCommand = Get-Command python -ErrorAction SilentlyContinue
    if ($demoCommand) { $Python = $demoCommand.Source }
}
if (-not $Python) { throw 'Python not found. See README.md to create a virtual environment.' }
& $Python -c 'import numpy, scipy, fastapi, uvicorn, numba'
if ($LASTEXITCODE -ne 0) { throw 'Missing dependencies. Install requirements.txt in the selected Python environment.' }
Write-Host "Poisson Lab: http://127.0.0.1:$Port"
& $Python -X utf8 (Join-Path $demoDirectory 'server.py') --port $Port
exit $LASTEXITCODE
