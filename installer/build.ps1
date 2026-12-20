$ErrorActionPreference='Stop'
$root=(Resolve-Path '../Quest').Path
$files=Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.FullName -notlike "$root\resources\app\*" }
if ($files.Count -ne 73) {throw 'Unexpected package contents'}
$payload=foreach ($file in $files) {
  $relative=$file.FullName.Substring($root.Length)
  'SetOutPath "$INSTDIR'+[IO.Path]::GetDirectoryName($relative).TrimEnd('\')+'"'
  'File "'+$file.FullName+'"'
}
$payload | Set-Content payload.nsh -Encoding utf8BOM
$files | ForEach-Object { 'Delete "$INSTDIR'+$_.FullName.Substring($root.Length)+'"' } | Set-Content remove.nsh -Encoding utf8BOM
& .\nsis\Bin\makensis.exe /V2 setup.nsi
exit $LASTEXITCODE

