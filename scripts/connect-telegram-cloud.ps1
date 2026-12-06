$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pairPath = Join-Path $projectRoot 'target\telegram-cloud.local.env'
$envPath = Join-Path $projectRoot 'src\main\backend\.env'
if (!(Test-Path -LiteralPath $pairPath)) { throw 'Chưa có tệp ghép nối. Chạy node scripts/package-telegram-cloud.mjs trước.' }
$pairText = [IO.File]::ReadAllText($pairPath)
$envText = [IO.File]::ReadAllText($envPath)
foreach ($name in @('TELEGRAM_BRIDGE_URL','TELEGRAM_BRIDGE_KEY')) {
 $line = [regex]::Match($pairText, '(?m)^' + $name + '=([^\r\n]+)').Value
 if (!$line) { throw "Tệp ghép nối thiếu $name" }
 if ([regex]::IsMatch($envText, '(?m)^' + $name + '=')) {
  $envText = [regex]::Replace($envText, '(?m)^' + $name + '=[^\r\n]*', [System.Text.RegularExpressions.MatchEvaluator]{ param($match) $line })
 } else { $envText = $envText.TrimEnd() + "`r`n" + $line + "`r`n" }
}
$backup = Join-Path $projectRoot ('target\telegram-env-before-cloud-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.env')
[IO.File]::Copy($envPath,$backup,$false)
[IO.File]::WriteAllText($envPath,$envText,[Text.UTF8Encoding]::new($false))
Write-Host 'Đã thêm kết nối VPS vào backend/.env và giữ một bản sao trước khi đổi.'
Write-Host 'Chạy migration và khởi động lại backend. Sau đó mở Đơn Telegram trên web, nhập mật khẩu VPS và bấm Kết nối và lấy đơn.'
