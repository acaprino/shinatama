#requires -Version 7.4
# release\ from the verified local package of the programs the release build has just made (.github/release.json,
# build): scripts\package-local.ps1 stages it in .verification\portable, it is copied here, its stage removed, and the
# product exe renamed Shinatama.exe. What else goes in (cli\, mukade\, xiox\, mpilot\, muro\) release.json adds.
#   pwsh -NoProfile -File scripts\release-folder.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force -Path .verification | Out-Null
$record = '.verification/last-package.json'
pwsh -NoProfile -File scripts/package-local.ps1 | Set-Content -LiteralPath $record
if ($LASTEXITCODE) { throw 'scripts\package-local.ps1 failed' }
$stage = (Get-Content -Raw -LiteralPath $record | ConvertFrom-Json).directory
if (-not $stage) { throw "package directory not found in $record" }
try {
  Copy-Item -Path (Join-Path $stage '*') -Destination (New-Item -ItemType Directory -Force -Path release) -Recurse
  # The product exe is Shinatama.exe; helpers stay beside it under their own names.
  Remove-Item -LiteralPath release/Shinatama.cmd -ErrorAction SilentlyContinue
  Move-Item -LiteralPath release/shinatama-desktop.exe -Destination release/Shinatama.exe
  $guide = 'release/AVVIO.md'
  (Get-Content -Raw -LiteralPath $guide) -replace 'Shinatama\.cmd', 'Shinatama.exe' | Set-Content -NoNewline -LiteralPath $guide
} finally {
  # The stage, its receipt and the record naming it: release\ holds the package now. Stages of earlier builds and the
  # other evidence in .verification are not touched.
  Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath "$stage.receipt.json", $record -Force -ErrorAction SilentlyContinue
}
