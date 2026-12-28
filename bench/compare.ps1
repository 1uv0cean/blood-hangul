# Compare both implementations with the same benchmark files and compiler.
# Run from a Git clone containing v0.1.1. No checkout or branch switch is required.
param([string]$Blood = 'blood')
$ErrorActionPreference = 'Stop'
$compiler = (Get-Command $Blood -CommandType Application | Select-Object -First 1).Source
$root = Split-Path -Parent $PSScriptRoot
$baseCommit = '917d6b9434544e3dc6f6fcaf4e78562f16c65f6f'
$base = 'v0.1.1'
$current = 'v0.2.0'
if ((Get-Content -LiteralPath "$root/package.blood" -Raw) -notmatch 'version:\s*"0\.2\.0"') {
    throw 'Run the comparison in a v0.2.0 source tree.'
}
$resolved = git -C $root rev-parse 'v0.1.1^{commit}'
if ($LASTEXITCODE -or $resolved -ne $baseCommit) { throw 'Fetch the original v0.1.1 tag first.' }
$version = & $compiler --version
if ($LASTEXITCODE -or $version -notmatch '^blood 0\.0\.25\b') { throw 'Use Blood 0.0.25.' }
$dest = Join-Path $root ('.cache/compare-' + [Guid]::NewGuid().ToString('N'))
$raw = Join-Path $dest 'raw'
New-Item -ItemType Directory -Path $raw -Force | Out-Null
Write-Host "Comparison directory $dest"
$utf8 = [Text.UTF8Encoding]::new($false)
$zip = Join-Path $dest 'baseline.zip'
git -C $root archive --format=zip "--output=$zip" $baseCommit -- src package.blood
if ($LASTEXITCODE) { throw 'Failed to export the baseline.' }
Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $dest $base)
$currentDir = Join-Path $dest $current
New-Item -ItemType Directory -Path "$currentDir/src" | Out-Null
Copy-Item -LiteralPath "$root/package.blood" -Destination $currentDir
Copy-Item -Path "$root/src/*.blood" -Destination "$currentDir/src"
foreach ($label in @($base, $current)) {
    $path = Join-Path $dest $label
    $bench = Join-Path $path 'bench'
    New-Item -ItemType Directory -Path $bench | Out-Null
    Copy-Item -LiteralPath "$PSScriptRoot/package.blood", "$PSScriptRoot/main.blood", "$PSScriptRoot/cases.blood", "$PSScriptRoot/index.blood", "$PSScriptRoot/scale.blood" -Destination $bench
    [IO.File]::WriteAllText("$path/workspace.blood", 'Workspace { members: [".", "bench"], toolchain: "0.0.25" }', $utf8)
}
Copy-Item -LiteralPath "$PSScriptRoot/mixed.blood" -Destination "$currentDir/bench"

# AB, BA, AB, BA balances the position of each version in a pair.
$stats = @{}
foreach ($round in 1..4) {
    $order = @($base, $current)
    if ($round % 2 -eq 0) { [array]::Reverse($order) }
    foreach ($label in $order) {
        Write-Host "Round $round of 4, $label"
        Push-Location (Join-Path $dest $label)
        try {
            $out = & $compiler --db .cache/db bench bench/ --samples 21 --warmup-ms 80 --min-ms 300 --json
            if ($LASTEXITCODE) { throw "Benchmark failed for $label. $out" }
        } finally { Pop-Location }
        $json = $out -join [Environment]::NewLine
        $report = $json | ConvertFrom-Json
        $expected = if ($label -eq $base) { 39 } else { 41 }
        if (!$report.ok -or $report.benchmarks.Count -ne $expected) { throw "Unexpected benchmark count for $label" }
        [IO.File]::WriteAllText("$raw/$label-$round.json", $json, $utf8)
        foreach ($entry in $report.benchmarks) {
            $name = $entry.name -replace '^hangul_bench\.bench_', ''
            $key = "$label/$name"
            if ($entry.stats.samples -ne 21 -or $entry.stats.median_ns_per_iter -le 0) { throw "Invalid timing for $key" }
            $stats[$key] += @($entry.stats)
        }
    }
}

function Get-MiddlePairMean($values) {
    $sorted = @($values | Sort-Object)
    if ($sorted.Count -ne 4) { throw 'Expected four independent runs.' }
    ($sorted[1] + $sorted[2]) / 2.0
}
function Format-Measurement([double]$value) {
    $value.ToString('0.####', [Globalization.CultureInfo]::InvariantCulture)
}
$lines = @('version,case,run1_ns,run2_ns,run3_ns,run4_ns,median_ns,allocations,heap_bytes')
foreach ($key in ($stats.Keys | Sort-Object)) {
    $s = $stats[$key]
    $times = @($s | ForEach-Object { $_.median_ns_per_iter })
    $values = @($times) + @(
        (Get-MiddlePairMean $times)
        (Get-MiddlePairMean $s.allocs_per_iter)
        (Get-MiddlePairMean $s.heap_bytes_per_iter)
    )
    $formatted = $values | ForEach-Object { Format-Measurement $_ }
    $lines += $key.Replace('/', ',') + ',' + ($formatted -join ',')
}
[IO.File]::WriteAllLines("$dest/summary.csv", [string[]]$lines, $utf8)
Write-Host "Results in $dest/summary.csv and $raw"
