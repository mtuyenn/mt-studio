$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'MocStudio/tools/ffmpeg-8.1-lgpl'
$bin=Join-Path $root 'ffmpeg-n8.1-latest-win64-lgpl-8.1/bin'
if (!(Test-Path -LiteralPath "$bin/ffmpeg.exe")) {
 New-Item -ItemType Directory -Force $root | Out-Null
 $r=Invoke-RestMethod 'https://api.github.com/repos/FFmpeg-Builds/FFmpeg-Builds/releases/tags/latest'
 $asset=$r.assets | Where-Object name -eq 'ffmpeg-n8.1-latest-win64-lgpl-8.1.zip'
 if(!$asset.digest){throw 'Missing release digest'}
 $zip=Join-Path $root 'download.zip'
 curl.exe -fSL --retry 2 $asset.browser_download_url -o $zip
 if($LASTEXITCODE -or ('sha256:'+(Get-FileHash $zip).Hash.ToLowerInvariant()) -ne $asset.digest){throw 'FFmpeg checksum mismatch'}
 Expand-Archive -LiteralPath $zip -DestinationPath $root -Force
}
$license=(& "$bin/ffmpeg.exe" -L 2>&1 | Out-String)
if($license -notmatch 'Lesser General Public License' -or $license -match '--enable-(gpl|nonfree)\b'){throw 'FFmpeg build is outside the permitted configuration'}
Write-Output $bin
