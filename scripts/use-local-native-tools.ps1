# Dot-source this script. It changes only this PowerShell process's environment.
$ErrorActionPreference = 'Stop'
$hangulRoot = Split-Path -Parent $PSScriptRoot
$hangulClang = Join-Path $hangulRoot '.cache/llvm/21.1.8/bin/clang.exe'
$hangulSdk = Join-Path $hangulRoot '.cache/sdk/x64/c'
if (-not (Test-Path -LiteralPath $hangulClang)) {
    throw 'Local Clang cache missing. Run scripts/install-native-tools.ps1 first, or use your installed Clang and SDK.'
}
$hangulVswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
if (-not (Test-Path -LiteralPath $hangulVswhere)) { throw 'Existing Visual Studio C++ libraries are required.' }
$hangulVs = & $hangulVswhere -latest -property installationPath
$hangulMsvc = Get-ChildItem -LiteralPath (Join-Path $hangulVs 'VC/Tools/MSVC') -Directory |
    Sort-Object Name -Descending | Select-Object -First 1
if (-not $hangulMsvc) { throw 'No existing MSVC toolset directory found.' }
$hangulCrt = Join-Path $hangulMsvc.FullName 'lib/x64'
if (-not (Test-Path -LiteralPath (Join-Path $hangulCrt 'msvcrt.lib'))) {
    $hangulCrt = Join-Path $hangulMsvc.FullName 'lib/onecore/x64'
}
if (-not (Test-Path -LiteralPath (Join-Path $hangulCrt 'msvcrt.lib'))) { throw 'Existing MSVC x64 CRT libraries are missing.' }
foreach ($hangulLib in @((Join-Path $hangulSdk 'um/x64/kernel32.Lib'), (Join-Path $hangulSdk 'ucrt/x64/ucrt.lib'))) {
    if (-not (Test-Path -LiteralPath $hangulLib)) { throw "Missing SDK library: $hangulLib" }
}
$env:BLOOD_TOOLCHAIN = 'local'
$env:BLOOD_CC = $hangulClang
$hangulWasmLd = Join-Path $hangulRoot '.cache/llvm/21.1.8/bin/wasm-ld.exe'
if (Test-Path -LiteralPath $hangulWasmLd) { $env:BLOOD_WASM_LD = $hangulWasmLd }
$env:LIB = (Join-Path $hangulSdk 'um/x64') + ';' + (Join-Path $hangulSdk 'ucrt/x64') + ';' + $hangulCrt
Write-Output 'Configured local Clang and SDK with existing MSVC libraries for this process.'
