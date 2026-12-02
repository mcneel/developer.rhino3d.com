# Installs what the site tests need on Windows. You can run it again at any time.
# Run from PowerShell:  powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\bootstrap.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$NodeMin = 20
function Get-NodeMajor {
    try { return [int](node -p "process.versions.node.split('.')[0]") } catch { return 0 }
}

if ((Get-NodeMajor) -lt $NodeMin) {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host "> Installing Node.js LTS with winget"
        winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
        # Make the new node.exe visible in this window.
        $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    }
    if ((Get-NodeMajor) -lt $NodeMin) {
        Write-Host "Node.js $NodeMin or newer is missing. Install the LTS version from https://nodejs.org, open a new PowerShell window, then run this script again."
        exit 1
    }
}
Write-Host "> Node.js $(node --version)"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Host "git is missing. Install Git for Windows: winget install Git.Git"; exit 1 }
git lfs version *> $null
if ($LASTEXITCODE -ne 0) { Write-Host 'WARNING: git-lfs is missing. Images in the "before" checkout will be broken. Run: git lfs install' }
if (-not (Get-Command tar -ErrorAction SilentlyContinue)) { Write-Host "tar.exe is missing (Windows 10 1803 or newer has it). It is necessary to unpack Hugo."; exit 1 }

Write-Host "> Installing test packages (npm ci)"
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "> Installing browsers (Chromium, Firefox, WebKit)"
npx playwright install chromium firefox webkit
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Ready. Run:  powershell -ExecutionPolicy Bypass -File $PSScriptRoot\run.ps1 compare"
