# Fetch dictionary catalog and core dictionaries from RealKai42/qwerty-learner
$ErrorActionPreference = "Stop"

$rootDir = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $rootDir "data"
$dictsDir = Join-Path $dataDir "dicts"

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
New-Item -ItemType Directory -Force -Path $dictsDir | Out-Null

$rawBase = "https://raw.githubusercontent.com/RealKai42/qwerty-learner/master"
$tsUrl = "$rawBase/src/resources/dictionary.ts"

Write-Host "[1/3] Downloading dictionary catalog from GitHub..."
$tsContent = Invoke-RestMethod -Uri $tsUrl -TimeoutSec 30

# Parse DictionaryResource objects from dictionary.ts
# Each entry looks like:
# {
#   id: 'cet4',
#   name: 'CET-4',
#   description: '大学英语四级词库',
#   category: '中国考试',
#   tags: ['大学英语'],
#   url: '/dicts/CET4_T.json',
#   length: 2607,
#   language: 'en',
#   languageCategory: 'en',
# }
$blockRegex = [regex]'\{[^{}]*?id:\s*[''"]([^''"]+)[''"][^{}]*?url:\s*[''"]([^''"]+)[''"][^{}]*?\}'
$matches = $blockRegex.Matches($tsContent)

$catalog = @()
$seenIds = @{}

function Extract-Prop([string]$block, [string]$prop) {
    $m = [regex]::Match($block, "$prop\s*:\s*['""]([^'""]*)['""]")
    if ($m.Success) { return $m.Groups[1].Value }
    return ""
}

function Extract-Num([string]$block, [string]$prop) {
    $m = [regex]::Match($block, "$prop\s*:\s*(\d+)")
    if ($m.Success) { return [int]$m.Groups[1].Value }
    return 0
}

function Extract-Tags([string]$block) {
    $m = [regex]::Match($block, "tags\s*:\s*\[([^\]]*)\]")
    if (-not $m.Success) { return @() }
    $tagMatches = [regex]::Matches($m.Groups[1].Value, "['""]([^'""]+)['""]")
    $tags = @()
    foreach ($tm in $tagMatches) { $tags += $tm.Groups[1].Value }
    return $tags
}

foreach ($m in $matches) {
    $block = $m.Value
    $id = Extract-Prop $block "id"
    $url = Extract-Prop $block "url"
    if ([string]::IsNullOrWhiteSpace($id) -or [string]::IsNullOrWhiteSpace($url)) { continue }
    if ($seenIds.ContainsKey($id)) { continue }
    $seenIds[$id] = $true

    $name = Extract-Prop $block "name"
    $desc = Extract-Prop $block "description"
    $cat = Extract-Prop $block "category"
    $lang = Extract-Prop $block "language"
    $langCat = Extract-Prop $block "languageCategory"
    $len = Extract-Num $block "length"
    $tags = Extract-Tags $block

    $fileName = [System.IO.Path]::GetFileName($url)
    $catalog += [PSCustomObject]@{
        id               = $id
        name             = $name
        description      = $desc
        category         = if ($cat) { $cat } else { "其他" }
        tags             = $tags
        file             = $fileName
        url              = $url
        length           = $len
        language         = if ($lang) { $lang } else { "en" }
        languageCategory = if ($langCat) { $langCat } else { "en" }
        local            = $false
    }
}

Write-Host "Parsed $($catalog.Count) dictionaries from dictionary.ts"

# Pre-download core dictionaries locally so they work 100% offline out-of-the-box
$coreIds = @("cet4", "cet6", "kaoyan", "ielts", "toefl", "gre", "gaokao3500", "zhongkao")
Write-Host "[2/3] Downloading core dictionaries locally..."

foreach ($item in $catalog) {
    if ($coreIds -contains $item.id) {
        $destPath = Join-Path $dictsDir $item.file
        $dictUrl = "$rawBase/public$($item.url)"
        try {
            Write-Host "  -> Downloading $($item.name) ($($item.file))..."
            Invoke-WebRequest -Uri $dictUrl -OutFile $destPath -TimeoutSec 30
            $item.local = $true
        } catch {
            Write-Warning "Failed to download $($item.id) from $dictUrl : $_"
        }
    }
}

Write-Host "[3/3] Writing data/catalog.json..."
$catalogPath = Join-Path $dataDir "catalog.json"
$json = $catalog | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($catalogPath, $json, [System.Text.UTF8Encoding]::new($false))

$localCount = ($catalog | Where-Object { $_.local }).Count
Write-Host "Done! Total catalog entries: $($catalog.Count), Pre-downloaded locally: $localCount"
