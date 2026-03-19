$ErrorActionPreference = "Stop"

$root = (Resolve-Path "$PSScriptRoot\..").Path
Set-Location $root

$containerName = "pm-mvp-container"
$imageName = "pm-mvp"

function Assert-LastExitCode {
	param([string]$Step)
	if ($LASTEXITCODE -ne 0) {
		throw "$Step failed with exit code $LASTEXITCODE"
	}
}

$envFile = Join-Path $root ".env"
if (-not (Test-Path $envFile)) {
	Write-Host "Error: .env file not found at $envFile"
	Write-Host "Copy .env.example to .env and fill in values."
	exit 1
}

Write-Host "Stopping existing container (if present)..."
try {
	docker rm -f $containerName | Out-Null
} catch {
	Write-Host "No existing container to remove."
}

Write-Host "Building Docker image..."
docker build -t $imageName -f "$root\Dockerfile" "$root"
Assert-LastExitCode "Docker build"

$dataDir = Join-Path $root "backend\data"
if (-not (Test-Path $dataDir)) {
	New-Item -ItemType Directory -Path $dataDir | Out-Null
}

Write-Host "Starting container..."
docker run --name $containerName -d -p 8000:8000 --env-file "$root\.env" -v "${dataDir}:/app/backend/data" $imageName | Out-Null
Assert-LastExitCode "Docker run"

Write-Host "Server is running at http://localhost:8000"
