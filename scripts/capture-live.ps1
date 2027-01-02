$ErrorActionPreference = "Stop"

$url = "https://api.upbit.com/v1/ticker?markets=KRW-BTC"

$root = Split-Path -Parent $PSScriptRoot
$dailyPath = Join-Path $root "data/daily-records.json"

# API response time
$timer = [System.Diagnostics.Stopwatch]::StartNew()

$response = Invoke-WebRequest `
    -Uri $url `
    -UseBasicParsing `
    -TimeoutSec 15

$timer.Stop()

# Parse original response
$raw = $response.Content
$payload = ConvertFrom-Json -InputObject $raw
$ticker = @($payload)[0]

# Validate required fields
if (
    $ticker.market -ne "KRW-BTC" -or
    $null -eq $ticker.trade_price -or
    $ticker.trade_price -le 0 -or
    $null -eq $ticker.trade_timestamp
) {
    throw "Invalid API response."
}

# KST date and timestamps
$kstOffset = [TimeSpan]::FromHours(9)

$retrievedAt = [DateTimeOffset]::UtcNow.ToOffset($kstOffset)

$sourceTime = [DateTimeOffset]::FromUnixTimeMilliseconds(
    [long]$ticker.trade_timestamp
).ToOffset($kstOffset)

$dateKey = $retrievedAt.ToString("yyyy-MM-dd")

$rawPath = Join-Path $root "data/raw/$dateKey.json"

# Normalized daily record
$record = [PSCustomObject]@{
    date             = $dateKey
    market           = "KRW-BTC"
    value            = [decimal]$ticker.trade_price
    unit             = "KRW"
    source           = "Upbit Public API"
    source_url       = $url
    source_timestamp = [long]$ticker.trade_timestamp
    source_time      = $sourceTime.ToString("o")
    retrieved_at     = $retrievedAt.ToString("o")
    timezone         = "Asia/Seoul"
    response_ms      = $timer.ElapsedMilliseconds
    raw_file         = "data/raw/$dateKey.json"
    data_type        = "real"
}

# Load existing records
$records = @()

if (Test-Path $dailyPath) {
    $existing = Get-Content $dailyPath -Raw

    if (-not [string]::IsNullOrWhiteSpace($existing)) {
        $parsedRecords = ConvertFrom-Json -InputObject $existing
        foreach ($item in $parsedRecords) {
            # PowerShell can resolve .date and .value through a nested array.
            if ($item -is [array] -or $null -eq $item.date -or $item.date -isnot [string] -or $null -eq $item.value) {
                throw "Invalid existing daily record."
            }
            $records += $item
        }
    }
}

# Preserve exactly two different real dates
$existingDates = @($records | ForEach-Object { $_.date })

if ($records.Count -ge 2 -and $dateKey -notin $existingDates) {
    throw "Two daily records are already preserved."
}

# Update same date without duplication
$records = @($records | Where-Object { $_.date -ne $dateKey })

$records += $record

$records = @($records | Sort-Object date)

# Save original and normalized JSON
$utf8 = New-Object System.Text.UTF8Encoding($false)

[System.IO.File]::WriteAllText(
    $rawPath, $raw, $utf8
)

$json = ConvertTo-Json -InputObject $records -Depth 8

[System.IO.File]::WriteAllText(
    $dailyPath, $json, $utf8
)

# Display result
Write-Host "DATA CAPTURE SUCCESS" -ForegroundColor Green
Write-Host "Saved date: $dateKey"
Write-Host "Price: $($record.value) KRW"
Write-Host "Response time: $($record.response_ms) ms"
Write-Host "Daily records: $($records.Count)"
