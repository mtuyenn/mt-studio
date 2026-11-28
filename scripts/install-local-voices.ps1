$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$python = Join-Path $projectRoot '.venv-voice/Scripts/python.exe'
if (!(Test-Path -LiteralPath $python)) {
    python -m venv (Join-Path $projectRoot '.venv-voice')
    if ($LASTEXITCODE) { throw 'Cannot create local voice environment' }
}
# Install the pinned subset needed for preset CPU inference.
& $python -m pip install --no-deps -r (Join-Path $projectRoot 'src/main/backend/scripts/local-voices-requirements.txt')
if ($LASTEXITCODE) { throw 'Cannot install inference dependencies' }
& $python (Join-Path $PSScriptRoot 'prepare-local-voices.py')
if ($LASTEXITCODE) { throw 'Cannot download local voice models' }
$previousOffline = $env:HF_HUB_OFFLINE
$env:HF_HUB_OFFLINE = '1'
try {
    & $python (Join-Path $projectRoot 'src/main/backend/scripts/local-voice.py') --prepare
    if ($LASTEXITCODE) { throw 'Local voice initialization failed' }
} finally {
    if ($null -eq $previousOffline) {
        Remove-Item Env:HF_HUB_OFFLINE -ErrorAction SilentlyContinue
    } else {
        $env:HF_HUB_OFFLINE = $previousOffline
    }
}
