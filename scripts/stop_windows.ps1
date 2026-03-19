$ErrorActionPreference = "Stop"

$containerName = "pm-mvp-container"

Write-Host "Stopping and removing container..."
try {
	docker rm -f $containerName | Out-Null
} catch {
	Write-Host "Container not found."
}

Write-Host "Container stopped."
