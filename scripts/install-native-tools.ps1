# Optional support tools for this Windows machine; no installer is executed.
# Requires already installed Visual Studio C++ CRT libraries (not installed by this script).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$nativeRoot = Split-Path -Parent $PSScriptRoot
$llvmCache = Join-Path $nativeRoot '.cache/llvm'
$sdkCache = Join-Path $nativeRoot '.cache/sdk'
New-Item -ItemType Directory -Force -Path $llvmCache, $sdkCache | Out-Null
function Get-VerifiedArchive([string]$Url, [string]$Path, [string]$Sha256) {
    if (-not (Test-Path -LiteralPath $Path)) { Invoke-WebRequest -UseBasicParsing $Url -OutFile $Path }
    if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Sha256) {
        throw "SHA-256 mismatch: $Path"
    }
}
Get-VerifiedArchive 'https://github.com/llvm/llvm-project/releases/download/llvmorg-21.1.8/LLVM-21.1.8-win64.exe' (Join-Path $llvmCache 'LLVM-21.1.8-win64.exe') '7a5386c26497db1691f320121e5b113364dd0274b98e55f15f4dbc00c0450113'
Get-VerifiedArchive 'https://github.com/ip7z/7zip/releases/download/26.06/7zr.exe' (Join-Path $llvmCache '7zr.exe') 'e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc'
Get-VerifiedArchive 'https://github.com/ip7z/7zip/releases/download/26.06/7z2606-x64.exe' (Join-Path $llvmCache '7z2606-x64.exe') '9b697f65ecc2d9b0152f5ee96d72dde522a7827690349d9307935dacf40f42ec'
Get-VerifiedArchive 'https://api.nuget.org/v3-flatcontainer/microsoft.windows.sdk.cpp.x64/10.0.28000.3231/microsoft.windows.sdk.cpp.x64.10.0.28000.3231.nupkg' (Join-Path $sdkCache 'sdk-x64.zip') '283f33573d4a2208247400dec0a62b287d7f35777b4cd039ac09500ffc12b020'
if (-not (Test-Path -LiteralPath (Join-Path $llvmCache '7zip/7z.exe'))) {
    & (Join-Path $llvmCache '7zr.exe') x (Join-Path $llvmCache '7z2606-x64.exe') ('-o' + (Join-Path $llvmCache '7zip')) -y
    if ($LASTEXITCODE) { throw '7-Zip extraction failed.' }
}
if (!(Test-Path -LiteralPath (Join-Path $llvmCache '21.1.8/bin/clang.exe')) -or
    !(Test-Path -LiteralPath (Join-Path $llvmCache '21.1.8/bin/wasm-ld.exe'))) {
    & (Join-Path $llvmCache '7zip/7z.exe') x (Join-Path $llvmCache 'LLVM-21.1.8-win64.exe') ('-o' + (Join-Path $llvmCache '21.1.8')) -y 'bin/clang.exe' 'bin/lld-link.exe' 'bin/wasm-ld.exe' 'bin/llvm-ar.exe' 'lib/clang/*' 'LICENSE.txt'
    if ($LASTEXITCODE) { throw 'LLVM extraction failed.' }
}
if (-not (Test-Path -LiteralPath (Join-Path $sdkCache 'x64/c/um/x64/kernel32.Lib'))) {
    Expand-Archive -LiteralPath (Join-Path $sdkCache 'sdk-x64.zip') -DestinationPath (Join-Path $sdkCache 'x64')
}
Write-Output 'Native tool archives verified and extracted under .cache. Dot-source scripts/use-local-native-tools.ps1 to use them.'
