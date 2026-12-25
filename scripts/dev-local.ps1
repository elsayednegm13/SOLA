<#
.SYNOPSIS
  Starts the full Sola local development environment on Windows:
  Docker Infra (PostgreSQL 16, Redis 7, MinIO + Buckets) + Prisma Migrate/Seed + API (:8000) + Admin (:3000).
#>
[CmdletBinding()]
param(
  [switch]$SkipSeed
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$PidDir = Join-Path $RepoRoot '.local-pids'

function Write-Step([string]$Message) {
  Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Wait-HttpOk([string]$Url, [int]$TimeoutSeconds = 90) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
      if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) {
        return $true
      }
    } catch {
      Start-Sleep -Seconds 2
    }
  }
  return $false
}

function Wait-ContainerHealthy([string]$ContainerName, [int]$TimeoutSeconds = 90) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    $status = (docker inspect --format '{{.State.Health.Status}}' $ContainerName 2>$null)
    if ($status -eq 'healthy') {
      return $true
    }
    Start-Sleep -Seconds 2
  }
  return $false
}

Set-Location $RepoRoot

Write-Step '1/6 Checking Docker Desktop engine...'
docker info > $null 2>&1
if ($LASTEXITCODE -ne 0) {
  throw 'Docker Desktop is not running. Please start Docker Desktop first and re-run scripts\dev-local.ps1.'
}

Write-Step '2/6 Starting local Docker infrastructure (PostgreSQL, Redis, MinIO)...'
docker compose -f (Join-Path $RepoRoot 'infra\docker-compose.yml') up -d
if ($LASTEXITCODE -ne 0) {
  throw 'Failed to start Docker Compose services.'
}

foreach ($container in @('sola-postgres', 'sola-redis', 'sola-minio')) {
  Write-Host "  Waiting for $container to report healthy..." -ForegroundColor Gray
  if (-not (Wait-ContainerHealthy -ContainerName $container -TimeoutSeconds 90)) {
    throw "Container $container did not become healthy within 90 seconds."
  }
  Write-Host "  [OK] $container is healthy" -ForegroundColor Green
}

Write-Step '3/6 Building shared contracts (@sola/shared) and generating Prisma client...'
npm run build:shared
if ($LASTEXITCODE -ne 0) { throw 'Failed to build @sola/shared.' }

npm run prisma:generate -w @sola/api
if ($LASTEXITCODE -ne 0) { throw 'Failed to generate Prisma client.' }

Write-Step '4/6 Applying database migrations and idempotent seed...'
Push-Location (Join-Path $RepoRoot 'apps\api')
try {
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'Prisma migrate deploy failed.' }
} finally {
  Pop-Location
}

if (-not $SkipSeed) {
  npm run prisma:seed -w @sola/api
  if ($LASTEXITCODE -ne 0) { throw 'Prisma seed failed.' }
}

if (-not (Test-Path -LiteralPath $PidDir)) {
  New-Item -ItemType Directory -Path $PidDir -Force | Out-Null
}

Write-Step '5/6 Launching Sola API (:8000) and Admin Console (:3000)...'

$apiAlreadyUp = Wait-HttpOk -Url 'http://localhost:8000/api/v1/health' -TimeoutSeconds 3
if ($apiAlreadyUp) {
  Write-Host '  [INFO] Sola API is already listening on http://localhost:8000' -ForegroundColor Yellow
} else {
  $apiProc = Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoExit',
    '-Command',
    "Set-Location '$RepoRoot'; `$Host.UI.RawUI.WindowTitle = 'Sola API (:8000)'; npm run dev:api"
  ) -PassThru
  Set-Content -LiteralPath (Join-Path $PidDir 'api.pid') -Value $apiProc.Id
  Write-Host "  Started Sola API window (PID $($apiProc.Id)). Waiting for /api/v1/health..." -ForegroundColor Gray
  if (-not (Wait-HttpOk -Url 'http://localhost:8000/api/v1/health' -TimeoutSeconds 90)) {
    throw 'Sola API did not become healthy at http://localhost:8000/api/v1/health within 90s.'
  }
  Write-Host '  [OK] Sola API is UP (200 OK)' -ForegroundColor Green
}

$adminAlreadyUp = Wait-HttpOk -Url 'http://localhost:3000/login' -TimeoutSeconds 3
if ($adminAlreadyUp) {
  Write-Host '  [INFO] Sola Admin Console is already listening on http://localhost:3000' -ForegroundColor Yellow
} else {
  $adminProc = Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoExit',
    '-Command',
    "Set-Location '$RepoRoot'; `$Host.UI.RawUI.WindowTitle = 'Sola Admin (:3000)'; npm run dev:admin"
  ) -PassThru
  Set-Content -LiteralPath (Join-Path $PidDir 'admin.pid') -Value $adminProc.Id
  Write-Host "  Started Sola Admin window (PID $($adminProc.Id)). Waiting for /login..." -ForegroundColor Gray
  if (-not (Wait-HttpOk -Url 'http://localhost:3000/login' -TimeoutSeconds 90)) {
    throw 'Sola Admin Console did not respond at http://localhost:3000/login within 90s.'
  }
  Write-Host '  [OK] Sola Admin Console is UP (200 OK)' -ForegroundColor Green
}

Write-Step '6/6 Sola Local Stack is Ready!'

$table = @(
  [PSCustomObject]@{ Service = 'Backend REST API'; Url = 'http://localhost:8000/api/v1/health'; Notes = 'NestJS + Socket.IO (/ws)' },
  [PSCustomObject]@{ Service = 'Swagger API Docs'; Url = 'http://localhost:8000/api/docs'; Notes = 'Interactive OpenAPI explorer' },
  [PSCustomObject]@{ Service = 'Admin Console (RTL)'; Url = 'http://localhost:3000/login'; Notes = 'superadmin@sola.local / SolaAdminDev!2026' },
  [PSCustomObject]@{ Service = 'MinIO S3 Console'; Url = 'http://localhost:9001'; Notes = 'sola_minio_admin / sola_minio_dev_pw_123' },
  [PSCustomObject]@{ Service = 'PostgreSQL 16'; Url = 'localhost:5434 (sola_db)'; Notes = 'Docker container sola-postgres' },
  [PSCustomObject]@{ Service = 'Redis 7'; Url = 'localhost:6379'; Notes = 'Docker container sola-redis' }
)

$table | Format-Table -AutoSize

Write-Host 'To launch the Mobile App (Expo Web on :8081, Android Emulator, or Expo Go):' -ForegroundColor Yellow
Write-Host '  npm run dev:mobile' -ForegroundColor White
Write-Host '  (Then press "w" for Web browser, "a" for Android, or scan QR with Expo Go)' -ForegroundColor Gray
Write-Host ''
Write-Host 'To stop local servers cleanly:' -ForegroundColor Yellow
Write-Host '  .\scripts\stop-local.ps1              # Stop API & Admin servers' -ForegroundColor White
Write-Host '  .\scripts\stop-local.ps1 -StopDocker  # Also stop PostgreSQL, Redis & MinIO' -ForegroundColor White
