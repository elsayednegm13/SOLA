<#
.SYNOPSIS
  Cleanly stops local Sola API/Admin dev servers and optionally stops local Docker containers.
#>
[CmdletBinding()]
param(
  [switch]$StopDocker
)

$ErrorActionPreference = 'Continue'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$PidDir = Join-Path $RepoRoot '.local-pids'

function Stop-ProcessTree([int]$ProcessId) {
  try {
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId" -ErrorAction SilentlyContinue
    foreach ($child in $children) {
      Stop-ProcessTree -ProcessId $child.ProcessId
    }
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
  } catch {
    # Ignore already exited processes
  }
}

function Stop-PortListener([int]$Port) {
  $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    if ($c.OwningProcess -gt 0) {
      Write-Host "  Stopping process $($c.OwningProcess) listening on port $Port..." -ForegroundColor Gray
      Stop-ProcessTree -ProcessId $c.OwningProcess
    }
  }
}

Write-Host '==> Stopping Sola local development servers...' -ForegroundColor Cyan

if (Test-Path -LiteralPath $PidDir) {
  foreach ($pidFile in @('api.pid', 'admin.pid')) {
    $full = Join-Path $PidDir $pidFile
    if (Test-Path -LiteralPath $full) {
      $raw = (Get-Content -LiteralPath $full -ErrorAction SilentlyContinue | Select-Object -First 1)
      $pidVal = 0
      if ([int]::TryParse($raw, [ref]$pidVal) -and $pidVal -gt 0) {
        Write-Host "  Stopping tracked process ($pidFile -> PID $pidVal)..." -ForegroundColor Gray
        Stop-ProcessTree -ProcessId $pidVal
      }
      Remove-Item -LiteralPath $full -Force -ErrorAction SilentlyContinue
    }
  }
}

# Fallback port cleanup for :8000 (API) and :3000 (Admin)
Stop-PortListener -Port 8000
Stop-PortListener -Port 3000

Write-Host '  [OK] Local API (:8000) and Admin (:3000) stopped.' -ForegroundColor Green

if ($StopDocker) {
  Write-Host '==> Stopping local Docker Compose infrastructure...' -ForegroundColor Cyan
  docker compose -f (Join-Path $RepoRoot 'infra\docker-compose.yml') down
  if ($LASTEXITCODE -eq 0) {
    Write-Host '  [OK] Docker containers stopped cleanly (volumes preserved).' -ForegroundColor Green
  }
}
