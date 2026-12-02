# Runs the site tests on Windows. Example:
#   powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\run.ps1 compare --open
if (-not (Test-Path (Join-Path $PSScriptRoot 'node_modules\@playwright\test'))) {
    Write-Host "The tests are not installed yet. Run: $PSScriptRoot\bootstrap.ps1"
    exit 2
}
node (Join-Path $PSScriptRoot 'cli.js') @args
exit $LASTEXITCODE
