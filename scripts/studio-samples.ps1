$ErrorActionPreference = 'Stop'
$rootDir = Split-Path $PSScriptRoot -Parent
$mediaDir = Join-Path $rootDir 'storage/templates'
$artDir = Join-Path $rootDir 'src/main/frontend/public/studio-art'
$fontDir = Join-Path $rootDir 'src/main/frontend/public/studio-fonts'
New-Item -Type Directory -Path $mediaDir -Force | Out-Null
Copy-Item "$artDir/pro-ink-*.png" -Destination $mediaDir -Force
Copy-Item "$rootDir/src/main/frontend/public/studio-news/*" -Destination $mediaDir -Force
Copy-Item "$artDir/*.jpg" -Destination $mediaDir -Force
New-Item -Type Directory -Path "$mediaDir/pro-fonts" -Force | Out-Null
Copy-Item "$fontDir/*" -Destination "$mediaDir/pro-fonts" -Force
$lines = @{
 showcase='Miền biển tĩnh lặng. Khám phá kỳ nghỉ của bạn.'
 story='Góc nhìn kiến trúc. Cùng xem chi tiết công trình.'
 retail='Bật vị cam tươi. Khám phá hương vị mới.'
 clinic='Chăm sóc nụ cười. Tìm hiểu dịch vụ cùng An Nhiên.'
 kinetic='Chạm vào nhịp mới. Để từng con chữ kể câu chuyện của bạn.'
}
$voiceScript = Join-Path $rootDir 'src/main/backend/scripts/speak.ps1'
foreach($key in $lines.Keys){
 $inputFile = [IO.Path]::GetTempFileName()
 try {
  [IO.File]::WriteAllText($inputFile,$lines[$key])
  $outFile = Join-Path $mediaDir "pro-$key-voice.wav"
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $voiceScript $inputFile $outFile windows-vi-VN
  if ($LASTEXITCODE -ne 0) { throw "TTS failed for $key" }
 } finally { Remove-Item -LiteralPath $inputFile -Force }
}
