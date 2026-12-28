param()
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$projectRoot = Split-Path -Parent $PSScriptRoot
$cache = Join-Path $projectRoot '.cache/blood'
$versionRoot = Join-Path $cache '0.0.25'
$archive = Join-Path $cache 'blood-0.0.25-windows-x86_64.zip'
$expected = '5a1b0c39c73243f5371d05e60f9f9880255f1d8e3b5069a86c4c77f4bf81b914'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$release = Invoke-RestMethod 'https://api.github.com/repos/anomalyco/blood/releases/tags/v0.0.25'
$asset = $release.assets | Where-Object name -EQ 'blood-0.0.25-windows-x86_64.zip'
if ($asset.digest -ne ('sha256:' + $expected)) { throw 'Published release digest changed.' }
if (-not (Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -UseBasicParsing $asset.browser_download_url -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected) {
    throw 'Downloaded archive SHA-256 mismatch.'
}
if (-not (Test-Path -LiteralPath $versionRoot)) {
    Expand-Archive -LiteralPath $archive -DestinationPath $versionRoot
}
$compiler = Get-ChildItem -LiteralPath $versionRoot -Recurse -Filter blood.exe | Select-Object -First 1
if (-not $compiler) { throw 'Archive has no blood.exe.' }
Write-Output $compiler.FullName
# No PATH, registry, user profile, global toolchain or package configuration changes.
