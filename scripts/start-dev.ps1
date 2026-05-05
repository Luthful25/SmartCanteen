$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

& "$root\scripts\start-local-mysql.ps1"

Write-Output "Starting Express app with npm start..."
& npm.cmd start
