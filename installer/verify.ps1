$ErrorActionPreference='Stop'
$version=(Get-Content ../package.json -Raw | ConvertFrom-Json).version
$name="Aion2CraftMarket-Setup-$version-x64.exe"
$exe=Join-Path $PWD $name
$test=Join-Path $PWD "install-test-$version"
$root=(Resolve-Path '../dist/Aion2 Craft Market-win32-x64').Path
if(Test-Path -LiteralPath $test){throw 'Test path already exists'}
$p=Start-Process -FilePath $exe -ArgumentList "/S /D=$test" -PassThru -WindowStyle Hidden -Wait
if($p.ExitCode -ne 0){throw "Installer returned $($p.ExitCode)"}
$files=Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.FullName -notlike "$root\resources\app\*" }
foreach($file in $files){
  $target=$test+$file.FullName.Substring($root.Length)
  if((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath $target).Hash){throw "Mismatch $target"}
}
if(!(Test-Path -LiteralPath "$test\Kaldir.exe")){throw 'Missing uninstaller'}
Write-Output "Verified $($files.Count) files and uninstaller"
$desktop=Join-Path "$HOME\Desktop" $name
if(Test-Path -LiteralPath $desktop){throw 'Desktop target already exists'}
Copy-Item -LiteralPath $exe -Destination $desktop
if((Get-FileHash -LiteralPath $exe).Hash -ne (Get-FileHash -LiteralPath $desktop).Hash){throw 'Copy mismatch'}
Get-Item -LiteralPath $desktop | Select-Object FullName,Length
