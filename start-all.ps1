$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (Get-NetTCPConnection -State Listen -LocalPort 4000 -ErrorAction SilentlyContinue) {
    if (!(Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue)) {
        Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile','-Command',"Set-Location '$PSScriptRoot\src\main\frontend'; npm.cmd run dev -- --hostname 127.0.0.1"
    }
    Write-Host 'Studio API đang chạy. Mở http://127.0.0.1:3000 để tiếp tục.'
    return
}
docker info >$null 2>&1
if ($LASTEXITCODE -ne 0) {
    Start-Process 'C:\Program Files\Docker\Docker\Docker Desktop.exe' -WindowStyle Hidden
    for ($i=0; $i -lt 45; $i++) {
        docker info >$null 2>&1
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 2
    }
}
docker compose up -d --wait mysql
if ($LASTEXITCODE -ne 0) { throw 'Không khởi động được MySQL' }
npm.cmd --prefix src/main/backend run migrate
if ($LASTEXITCODE -ne 0) { throw 'Migration thất bại' }
npm.cmd --prefix src/main/backend run audio
if ($LASTEXITCODE -ne 0) { throw 'Không chuẩn bị được nhạc/SFX' }
node scripts/setup-n8n.mjs --install
if ($LASTEXITCODE -ne 0) { throw 'Không kích hoạt được workflow n8n' }
Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile','-Command',"Set-Location '$PSScriptRoot\src\main\backend'; npm.cmd start"
if (!(Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue)) {
    Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile','-Command',"Set-Location '$PSScriptRoot\src\main\frontend'; npm.cmd run dev -- --hostname 127.0.0.1"
}
Write-Host 'Studio: http://127.0.0.1:3000'
