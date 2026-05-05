$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$mysqlExe = Join-Path $root ".mysql-local\mysql-9.6.0-winx64\bin\mysqld.exe"
$mysqlAdmin = Join-Path $root ".mysql-local\mysql-9.6.0-winx64\bin\mysqladmin.exe"
$ini = Join-Path $root ".mysql-local\my.ini"
$runDir = Join-Path $root ".mysql-local\run"

if (!(Test-Path $mysqlExe)) {
  throw "MySQL binary not found at $mysqlExe"
}

if (!(Test-Path $runDir)) {
  New-Item -ItemType Directory -Path $runDir | Out-Null
}

$stdout = Join-Path $runDir "mysqld.out.log"
$stderr = Join-Path $runDir "mysqld.err.log"

$proc = Start-Process -FilePath $mysqlExe -ArgumentList @("--defaults-file=$ini", "--console") -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru -WindowStyle Hidden

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try {
    & $mysqlAdmin -h 127.0.0.1 -P 3306 -u root ping | Out-Null
    if ($LASTEXITCODE -eq 0) {
      $ready = $true
      break
    }
  } catch {}
}

if (-not $ready) {
  Write-Output "MySQL did not become ready. Check log: $stderr"
  exit 1
}

Write-Output "MySQL started (PID: $($proc.Id)) on 127.0.0.1:3306"
