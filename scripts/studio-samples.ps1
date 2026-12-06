$ErrorActionPreference = 'Stop'
$rootDir = Split-Path $PSScriptRoot -Parent
$mediaDir = Join-Path $rootDir 'storage/templates'
$artDir = Join-Path $rootDir 'src/main/frontend/public/studio-art'
$fontDir = Join-Path $rootDir 'src/main/frontend/public/studio-fonts'
New-Item -Type Directory -Path $mediaDir -Force | Out-Null
Copy-Item "$artDir/pro-ink-*.png" -Destination $mediaDir -Force
New-Item -Type Directory -Path "$mediaDir/pro-fonts" -Force | Out-Null
Copy-Item "$fontDir/*" -Destination "$mediaDir/pro-fonts" -Force
