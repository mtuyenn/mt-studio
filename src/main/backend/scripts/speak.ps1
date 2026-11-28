param([string]$TextFile,[string]$OutputFile,[string]$VoiceName)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$synth=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
try {
 $voices=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object {$_.Language -like 'vi-*'}
 $chosen=if($VoiceName -eq 'windows-vi-VN'){$voices | Select-Object -First 1}else{$voices | Where-Object DisplayName -eq $VoiceName | Select-Object -First 1}
 if(!$chosen){throw 'Vietnamese Windows Speech voice unavailable. Install Vietnamese Speech in Windows Language settings.'}
 $synth.Voice=$chosen
 $op=$synth.SynthesizeTextToStreamAsync([IO.File]::ReadAllText($TextFile))
 $asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'} | Select-Object -First 1
 $task=$asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]).Invoke($null,@($op))
 $stream=$task.GetAwaiter().GetResult()
 $inputStream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
 $out=[IO.File]::Open($OutputFile,[IO.FileMode]::Create)
 try {$inputStream.CopyTo($out)} finally {$out.Dispose();$inputStream.Dispose();$stream.Dispose()}
} finally {$synth.Dispose()}
