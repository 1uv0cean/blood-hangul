# Large-list native benchmark. The default is a small smoke run; the million-row run is explicit:
#   ./scripts/scale.ps1 -Blood $blood                          # smoke, 20,000 rows
#   ./scripts/scale.ps1 -Blood $blood -Rows 1000000 -Reps 5 -Rounds 2 -Baseline
# -Baseline also runs the APIs shared with v0.2.0 on the same corpus, alternating the order.
param(
    [string]$Blood = 'blood',
    [ValidateRange(100, 2000000)][int]$Rows = 20000,
    [ValidateRange(1, 101)][int]$Reps = 3,
    [ValidateRange(1, 20)][int]$Rounds = 1,
    [switch]$Baseline,
    [string]$Source
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $Source) { $Source = $root }
$compiler = (Get-Command $Blood -CommandType Application | Select-Object -First 1).Source
$baseCommit = 'e39cf2b0758c72b44767aa356de3c05cd1eb67a0' # v0.2.0
$version = & $compiler --version
if ($LASTEXITCODE -or $version -notmatch '^blood 0\.0\.25\b') { throw 'Use Blood 0.0.25.' }
$utf8 = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = $utf8
# A new directory on every run (no -Force: an existing one is an error). Nothing is deleted.
$cache = Join-Path $root '.cache'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
$dest = Join-Path $cache ('scale-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $dest | Out-Null

# SHA-256 of "name hash" lines over the files that were actually compiled.
function Get-TreeHash([string]$dir, [string[]]$files) {
    $text = ($files | ForEach-Object { "$_ $((Get-FileHash -LiteralPath (Join-Path $dir $_) -Algorithm SHA256).Hash)" }) -join "`n"
    $sha = [Security.Cryptography.SHA256]::Create()
    try { [BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($text))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

function Build-Harness([string]$label, [string]$library) {
    $dir = Join-Path $dest $label
    New-Item -ItemType Directory -Path "$dir/src", "$dir/bench" -Force | Out-Null
    Copy-Item -LiteralPath "$library/package.blood" -Destination $dir
    Get-ChildItem -LiteralPath "$library/src" -Filter *.blood | Where-Object Name -NotLike '*_tests.blood' |
        ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination "$dir/src" }
    $smart = [bool](Select-String -Path "$dir/src/*.blood" -Pattern 'pub struct SmartQuery' -Quiet)
    Get-ChildItem -LiteralPath "$root/bench/large" -Filter *.blood |
        Where-Object { $smart -or $_.Name -ne 'smart.blood' } |
        ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination "$dir/bench" }
    if (-not $smart) {
        [IO.File]::WriteAllText("$dir/bench/smart_none.blood", "namespace hangul_scale`n`npriv fn smart_phases(rows: Vec<str>, reps: u64) -> u64 needs { std.sys.Stdio } fails { std.sys.IoError } { 0 }`n", $utf8)
    }
    [IO.File]::WriteAllText("$dir/workspace.blood", 'Workspace { members: [".", "bench"], toolchain: "0.0.25" }', $utf8)
    Push-Location $dir
    try {
        & $compiler --db "$dir/db" build hangul_scale.main --release --opt 3 -o "$dir/scale.exe" | Out-Host
        if ($LASTEXITCODE) { throw "Build failed for $label." }
    } finally { Pop-Location }
    $compiled = @('package.blood') + @(Get-ChildItem -LiteralPath "$dir/src" -Filter *.blood | Sort-Object Name | ForEach-Object { "src/$($_.Name)" })
    $harness = @(Get-ChildItem -LiteralPath "$dir/bench" -Filter *.blood | Sort-Object Name | ForEach-Object { "bench/$($_.Name)" })
    @{ label = $label; exe = "$dir/scale.exe"; smart = $smart
        library_sha256 = Get-TreeHash $dir $compiled; harness_sha256 = Get-TreeHash $dir $harness }
}

$harnesses = @(Build-Harness 'current' $Source)
if (-not $harnesses[0].smart) { Write-Warning 'SmartQuery is not in this source tree: SmartQuery phases are skipped.' }
if ($Baseline) {
    $zip = Join-Path $dest 'v0.2.0.zip'
    git -C $root archive --format=zip "--output=$zip" $baseCommit -- src package.blood
    if ($LASTEXITCODE) { throw "Fetch commit $baseCommit first." }
    Expand-Archive -LiteralPath $zip -DestinationPath "$dest/v0.2.0-source"
    $harnesses += Build-Harness 'v0.2.0' "$dest/v0.2.0-source"
}

$records = @()
foreach ($round in 1..$Rounds) {
    $order = @($harnesses)
    if ($round % 2 -eq 0) { [array]::Reverse($order) }
    foreach ($h in $order) {
        Write-Host "Round $round of $Rounds, $($h.label), $Rows rows"
        $out = & $h.exe $Rows $Reps
        if ($LASTEXITCODE) { throw "Run failed for $($h.label)." }
        [IO.File]::WriteAllLines("$dest/raw-$($h.label)-$round.jsonl", [string[]]$out, $utf8)
        # Keep the full decimal value even for checksums above signed 64-bit range.
        $run = @($out | ForEach-Object { ($_ -replace '"checksum":(\d+)', '"checksum":"$1"') | ConvertFrom-Json })
        # Fail closed on missing or truncated output: every expected record once, verify last.
        $expected = 2 + 4 * 4 + 4 + 1 + $(if ($h.smart) { 1 + 10 * 5 } else { 0 })
        $keys = @($run | ForEach-Object { "$($_.phase)|$($_.query)" } | Sort-Object -Unique -CaseSensitive)
        if ($run.Count -ne $expected -or $keys.Count -ne $expected) { throw "$($h.label): expected $expected records, got $($run.Count). Raw output in $dest" }
        if ($run[-1].phase -ne 'verify' -or $run[-1].count -ne 0) { throw "$($h.label): cross-check missing or failed. Raw output in $dest" }
        if ($run[0].phase -ne 'generate' -or $run[0].count -ne $Rows) { throw "$($h.label): wrong corpus size. Raw output in $dest" }
        foreach ($r in $run) {
            $samples = if ($r.phase -in 'verify', 'smart_live_total_hits') { 0 } elseif ($r.phase -eq 'generate') { 1 } else { $Reps }
            if (@($r.samples_ns).Count -ne $samples) { throw "$($h.label): $($r.phase) has the wrong sample count." }
            $r | Add-Member -NotePropertyName version -NotePropertyValue $h.label
            $r | Add-Member -NotePropertyName round -NotePropertyValue $round
            $records += $r
        }
    }
}

# Every version and round must see the same corpus and return the same results.
$records | Group-Object phase, query | ForEach-Object {
    if (@($_.Group | ForEach-Object { "$($_.count)/$($_.checksum)" } | Sort-Object -Unique).Count -ne 1) {
        throw "Results differ between runs for $($_.Name). Raw records in $dest"
    }
}

$culture = [Globalization.CultureInfo]::InvariantCulture
$lines = @('version,round,phase,query,count,iters,min_ns,median_ns,allocs,heap_bytes,rss_bytes,peak_rss_bytes')
foreach ($r in $records | Where-Object { $_.samples_ns.Count }) {
    $t = @($r.samples_ns | ForEach-Object { $_ / $r.iters } | Sort-Object)
    $median = ($t[[math]::Floor(($t.Count - 1) / 2)] + $t[[math]::Floor($t.Count / 2)]) / 2
    $lines += ($r.version, $r.round, $r.phase, ('"' + $r.query + '"'), $r.count, $r.iters,
        $t[0].ToString($culture), $median.ToString($culture), $r.allocs, $r.heap_bytes, $r.rss_bytes, $r.peak_rss_bytes) -join ','
}
[IO.File]::WriteAllLines("$dest/results.csv", [string[]]$lines, $utf8)

# Versions only: results.json holds no local paths.
$clang = if ($env:BLOOD_CC) { $env:BLOOD_CC } else { 'clang' }
$clangVersion = "$(& $clang --version | Select-Object -First 1)"
$sources = @($harnesses | ForEach-Object { [ordered]@{ version = $_.label; library_sha256 = $_.library_sha256; harness_sha256 = $_.harness_sha256 } })
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$os = Get-CimInstance Win32_OperatingSystem
$environment = [ordered]@{
    date = (Get-Date).ToString('o'); cpu = $cpu.Name.Trim(); logical_processors = $cpu.NumberOfLogicalProcessors
    memory_bytes = [uint64]$os.TotalVisibleMemorySize * 1024; os = "$($os.Caption) $($os.Version)"
    blood = "$version"; clang = $clangVersion; blood_cpu = $env:BLOOD_CPU; sources = $sources
    commit = "$(git -C $Source rev-parse HEAD)"; dirty = [bool](git -C $Source status --porcelain -- src package.blood bench/large scripts/scale.ps1)
    rows = $Rows; reps = $Reps; rounds = $Rounds; smart_query = $harnesses[0].smart
    command = "./scripts/scale.ps1 -Rows $Rows -Reps $Reps -Rounds $Rounds" + $(if ($Baseline) { ' -Baseline' })
}
[IO.File]::WriteAllText("$dest/results.json", ([ordered]@{ environment = $environment; records = $records } | ConvertTo-Json -Depth 5), $utf8)
$lines | ConvertFrom-Csv | Select-Object version, round, phase, query, count, median_ns, allocs | Format-Table -AutoSize | Out-Host
Write-Host "Results in $dest (results.csv, results.json, raw-*.jsonl)"
