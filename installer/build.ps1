$ErrorActionPreference='Stop'
$root=(Resolve-Path '../dist/Aion2 Craft Market-win32-x64').Path
$files=Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.FullName -notlike "$root\resources\app\*" }
if ($files.Count -ne 73) {throw 'Unexpected package contents'}
$payload=foreach ($file in $files) {
  $relative=$file.FullName.Substring($root.Length)
  'SetOutPath "$INSTDIR'+[IO.Path]::GetDirectoryName($relative).TrimEnd('\')+'"'
  'File "'+$file.FullName+'"'
}
# UTF-8 with BOM, works in Windows PowerShell 5.1 too
$bom=New-Object System.Text.UTF8Encoding $true
[IO.File]::WriteAllLines((Join-Path $PWD 'payload.nsh'),[string[]]$payload,$bom)
$remove=$files | ForEach-Object { 'Delete "$INSTDIR'+$_.FullName.Substring($root.Length)+'"' }
[IO.File]::WriteAllLines((Join-Path $PWD 'remove.nsh'),[string[]]$remove,$bom)
$version=(Get-Content ../package.json -Raw | ConvertFrom-Json).version
& .\nsis\Bin\makensis.exe /V2 "/DVERSION=$version" setup.nsi
exit $LASTEXITCODE

