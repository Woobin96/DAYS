# DAYS 0.2.4 only. Never installs, signs locally, edits an existing checkout or submits to a store.
[CmdletBinding(DefaultParameterSetName='Build')]
param(
    [Parameter(Mandatory,ParameterSetName='Build')][switch]$Build,
    [Parameter(ParameterSetName='Build')][string]$InstalledApk,
    [Parameter(Mandatory,ParameterSetName='Inspect')][string]$InspectApk
)
$ErrorActionPreference = 'Stop'
$revision = 'f7cc7aa750b667eaa62042b3c418105e0e2af29f'
$sdk = $env:ANDROID_HOME
if (!$sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (!$sdk -and $env:LOCALAPPDATA) { $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
if (!$sdk) { throw 'Set ANDROID_HOME to the Android SDK.' }
$tools = Join-Path $sdk 'build-tools/37.0.0'
$signer = Join-Path $tools 'apksigner'
$aapt = Join-Path $tools 'aapt'
if ($env:OS -eq 'Windows_NT') { $signer += '.bat'; $aapt += '.exe' }
foreach ($tool in @($signer,$aapt)) {
    if (!(Test-Path -LiteralPath $tool -PathType Leaf)) { throw "Missing Android SDK tool $tool" }
}

function Read-DaysPackage([string]$Path) {
    $file = Get-Item -LiteralPath $Path
    $badging = @(& $aapt dump badging $file.FullName)
    if ($LASTEXITCODE -ne 0 -or !$badging -or $badging[0] -notmatch "^package: name='com\.woobin96\.days' versionCode='(\d+)' versionName='([^']+)'") {
        throw 'Invalid APK or wrong package.'
    }
    $code = [int]$Matches[1]
    $version = $Matches[2]
    $cert = & $signer verify --print-certs $file.FullName
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    $hashes = @($cert | Where-Object { $_ -match 'certificate SHA-256 digest: [0-9a-fA-F]{64}$' })
    if ($hashes.Count -ne 1) { throw 'Expected one signer. Manual review required.' }
    [pscustomobject]@{Path=$file.FullName; Bytes=$file.Length; Package='com.woobin96.days'
        Version=$version; Code=$code; CertificateSHA256=($hashes[0] -split ': ')[-1]}
}

if ($InspectApk) { Read-DaysPackage $InspectApk; return }
if (!$Build) { throw 'Choose -Build or -InspectApk.' }
if ($InstalledApk) {
    $previous = Read-DaysPackage $InstalledApk
    if ($previous.Code -ge 15) { throw 'Installed versionCode is already 15 or higher.' }
}
$output = Join-Path (Get-Location).Path '0.2.4_days.apk'
if (Test-Path -LiteralPath $output) { throw 'Output already exists. Use an empty folder.' }
$work = Join-Path ([IO.Path]::GetTempPath()) ('days-' + [guid]::NewGuid().ToString('N'))
git.exe clone --single-branch --branch fix/days-full-qa --no-checkout https://github.com/Woobin96/DAYS.git $work
if ($LASTEXITCODE -ne 0) { throw 'Clone failed.' }

function Invoke-DaysEasJson([string[]]$CommandArgs) {
    $lines = & npx.cmd --yes eas-cli @CommandArgs --non-interactive --json
    if ($LASTEXITCODE -ne 0 -or !$lines) { throw 'EAS command failed. Check the existing login and build logs.' }
    $data = ($lines -join [Environment]::NewLine).Trim()
    if (!$data.StartsWith('[')) { throw 'Unexpected EAS response.' }
    foreach ($entry in (ConvertFrom-Json -InputObject $data)) { $entry }
}

Push-Location -LiteralPath $work
try {
    git.exe checkout --detach $revision
    if ($LASTEXITCODE -ne 0) { throw 'QA source unavailable.' }
    npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    $reuse = $null
    $lastFirstId = $null
    $offset = 0
    do {
        $page = @(Invoke-DaysEasJson @('build:list','--platform','android','--limit','50','--offset',"$offset"))
        if ($page.Count -gt 0 -and (!$page[0].id -or $lastFirstId -eq $page[0].id)) {
            throw 'Invalid EAS history page.'
        }
        if ($page.Count -gt 0) { $lastFirstId = $page[0].id }
        foreach ($row in $page) {
            if ($row.status -in @('CANCELED','ERRORED')) { continue }
            if ($row.status -ne 'FINISHED' -or "$($row.appBuildVersion)" -notmatch '^\d+$') {
                throw 'Pending build or missing EAS versionCode. Check EAS history first.'
            }
            if ([int]$row.appBuildVersion -lt 15) { continue }
            if ($row.gitCommitHash -ne $revision -or $row.buildProfile -ne 'preview' -or [int]$row.appBuildVersion -ne 15) {
                throw 'Version conflict in EAS history. Review versionCode before proceeding.'
            }
            if (!$reuse) { $reuse = $row }
        }
        $offset += $page.Count
    } while ($page.Count -eq 50)
    if (!$reuse) {
        $created = @(Invoke-DaysEasJson @('build','--platform','android','--profile','preview','--freeze-credentials','--wait'))
        if ($created.Count -ne 1) { throw 'Expected one EAS build.' }
        $reuse = $created[0]
    }
    if ($reuse.status -ne 'FINISHED' -or $reuse.platform -ne 'ANDROID') { throw 'Android build not finished.' }
    $url = $reuse.artifacts.applicationArchiveUrl
    if (!$url) { $url = $reuse.artifacts.buildUrl }
    if ($url -notmatch '^https://') { throw 'No HTTPS download URL. Review the existing EAS build.' }
    $candidate = Join-Path $work 'candidate.apk'
    try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $candidate -TimeoutSec 600 }
    catch { throw 'Download failed. Check the existing build on EAS.' }
    $result = Read-DaysPackage $candidate
    if ($result.Version -ne '0.2.4' -or $result.Code -ne 15) { throw 'Unexpected APK version.' }
    if ($InstalledApk -and $previous.CertificateSHA256 -ne $result.CertificateSHA256) {
        throw 'Installed certificate differs. Do not install or uninstall.'
    }
    [IO.File]::Copy($candidate,$output,$false)
    Read-DaysPackage $output
    if (!$InstalledApk) { Write-Warning 'Installed certificate NOT compared. Do not install before comparison.' }
} finally {
    Pop-Location
}
