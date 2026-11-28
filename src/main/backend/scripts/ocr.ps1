param([Parameter(Mandatory=$true)][string]$ImagePath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'} | Select-Object -First 1
function Await-WinRT($Operation,[Type]$ResultType) {
 $task = $asTask.MakeGenericMethod($ResultType).Invoke($null,@($Operation))
 $task.GetAwaiter().GetResult()
}
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (!$engine) { '{"text":"","boxes":[]}'; exit }
$ImagePath = (Resolve-Path -LiteralPath $ImagePath).Path
$file = Await-WinRT ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImagePath)) ([Windows.Storage.StorageFile])
$stream = Await-WinRT ($file.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime])
try {
 $decoder = Await-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
 $bitmap = Await-WinRT ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime])
 $result = Await-WinRT ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime])
 $boxes = @(foreach ($line in $result.Lines) {
   if ($line.Words.Count -eq 0) {continue}
   $rects = $line.Words | ForEach-Object BoundingRect
   $left=($rects.X | Measure-Object -Minimum).Minimum
   $top=($rects.Y | Measure-Object -Minimum).Minimum
   $right=($rects | ForEach-Object {$_.X+$_.Width} | Measure-Object -Maximum).Maximum
   $bottom=($rects | ForEach-Object {$_.Y+$_.Height} | Measure-Object -Maximum).Maximum
   @{x=$left/$bitmap.PixelWidth; y=$top/$bitmap.PixelHeight; w=($right-$left)/$bitmap.PixelWidth; h=($bottom-$top)/$bitmap.PixelHeight; label=$line.Text}
 })
 @{text=$result.Text; boxes=$boxes} | ConvertTo-Json -Depth 4 -Compress
} finally { $stream.Dispose() }
